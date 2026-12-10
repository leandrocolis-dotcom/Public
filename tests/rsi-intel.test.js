import { describe, expect, it } from "vitest";
import { rsi, rsiFrame } from "../assets/rsi-calc.js";
import { atrSeries, gapCtx, priceContext, volState, vwapCtx } from "../assets/rsi-context.js";
import { divergences, formingDivergence } from "../assets/rsi-divergence.js";
import { failureSwings } from "../assets/rsi-failure.js";
import { mtfRead } from "../assets/rsi-mtf.js";
import { priceRsi } from "../assets/rsi-price.js";
import { SCENARIOS, activeScenarios } from "../assets/rsi-scenarios.js";
import { rsiRead, tfRegimeInfo } from "../assets/rsi-scores.js";
import { candidateState, stepState } from "../assets/rsi-state.js";
import {
  RSI_ALERTS,
  entryAlert,
  rsiAdvice,
  rsiTodo,
  rsiTransitions,
} from "../assets/rsi-alerts.js";

const G = -18000;
const DAY0 = Math.floor(Date.UTC(2026, 11, 7) / 86400);
/** Barras de 5 min do regular (78 por pregão), preço de f(i); corta em `len` barras. */
function bars(f, days = 5, len = null) {
  const b = { t: [], o: [], h: [], l: [], c: [], v: [], g: G };
  let i = 0;
  for (let d = 0; d < days; d++)
    for (let k = 0; k < 78; k++) {
      const c = f(i);
      const p = i ? f(i - 1) : c;
      i++;
      b.t.push((DAY0 + d) * 86400 + (570 + 5 * k) * 60 - G);
      b.o.push(p);
      b.c.push(c);
      b.h.push(Math.max(c, p) * 1.0008);
      b.l.push(Math.min(c, p) * 0.9992);
      b.v.push(1000);
    }
  if (len) for (const k of ["t", "o", "h", "l", "c", "v"]) b[k] = b[k].slice(0, len);
  return b;
}
const frames = (b) => {
  const now = b.t.at(-1) + 300;
  return { m5: rsiFrame(b, "m5", now), m15: rsiFrame(b, "m15", now), m60: rsiFrame(b, "m60", now) };
};
/** Frame sintético direto de uma série de preços (para testar analisadores isolados). */
function frameOf(c, { h = null, l = null, v = null } = {}) {
  const t = c.map((_, i) => DAY0 * 86400 + (570 + 5 * i) * 60);
  const r = rsi(c, 14);
  return { ok: true, stale: false, g: 0, value: r.at(-1), last: t.at(-1), closed: { t, o: c, h: h ?? c.map((x) => x * 1.0008), l: l ?? c.map((x) => x * 0.9992), c, v: v ?? c.map(() => 1000), r } }; // prettier-ignore
}

// 4 pregões de alta suave + último pregão: alta forte (40 barras) e depois preço LATERAL (oscila ±0,02%)
const UP = 4 * 78;
const normPx = (i) => {
  if (i < UP) return 100 * Math.exp(i * 0.0006 + 0.002 * Math.sin(i / 4));
  const k = i - UP;
  const top = 100 * Math.exp(UP * 0.0006) * Math.exp(40 * 0.0025);
  if (k < 40) return 100 * Math.exp(UP * 0.0006) * Math.exp(k * 0.0025 - (k % 3 === 2 ? 0.003 : 0));
  return top * (1 + (k % 2 ? 0.0006 : -0.0006));
};
// mesmo começo, mas o preço CAI depois do topo
const dropPx = (i) => {
  const k = i - UP;
  if (k < 40) return normPx(i);
  const top = normPx(UP + 39);
  return top * Math.exp(-(k - 39) * 0.003);
};

describe("camada preço + IFR: normalização não é deterioração", () => {
  const b = bars(normPx, 5, UP + 52);
  const fr = frames(b);
  const read = rsiRead(fr);
  it("IFR cai com preço lateral = normalização", () => {
    expect(read.ok).toBe(true);
    expect(read.pr.px).toBe(0);
    expect(read.pr.normalization).toBe(true);
    expect(read.hist5.at(-1)).toBeLessThan(Math.max(...read.hist5));
  });
  it("não soma desaceleração, saída do extremo nem queda do IFR na exaustão/correção", () => {
    const ek = read.exh.items.map((i) => i.k);
    expect(ek).not.toContain("decel");
    expect(ek).not.toContain("leftExtreme");
    expect(ek).not.toContain("tfLoss");
    expect(read.corr.items.map((i) => i.k)).not.toContain("decay");
    expect(read.phase ?? "").not.toMatch(/^deterioração/);
  });
  it("estado candidato não é deterioração, correção nem reversão", () => {
    const c = candidateState(read);
    expect(["DETERIORACAO", "CORRECAO", "REVERSAO"]).not.toContain(c.st);
  });
  it("máquina de estados ao longo da lateral nunca entra em deterioração", () => {
    let sm = null;
    const seen = [];
    for (let n = UP + 30; n <= UP + 52; n++) {
      const r = rsiRead(frames(bars(normPx, 5, n)));
      const o = stepState(sm, r, n * 1000);
      sm = o.next;
      seen.push(sm.st);
    }
    expect(seen).not.toContain("DETERIORACAO");
    expect(seen).not.toContain("REVERSAO");
  });
  it("o cenário 5 (normalização) aparece e o texto traz os números", () => {
    const sc = activeScenarios(read);
    const n = sc.find(
      (s) => s.id === "flatRsiDn" || s.id === "leaveObNoFall" || s.id === "momNoProgressDn",
    );
    expect(n).toBeTruthy();
    expect(n.cls).toBe("normalização");
    expect(n.text).toMatch(/\d/);
  });
  it("preço caindo depois do topo = deterioração (contraste)", () => {
    const r = rsiRead(frames(bars(dropPx, 5, UP + 50)));
    expect(r.pr.code).toBe("confirmDn");
    expect(["DETERIORACAO", "CORRECAO", "REVERSAO"]).toContain(candidateState(r).st);
  });
});

describe("matriz preço × IFR", () => {
  const ctx = (c) => priceContext(frameOf(c));
  it("preço ↑ IFR ↑ confirma; preço ↓ IFR ↓ deteriora", () => {
    const up = Array.from({ length: 40 }, (_, i) => 100 + i * 0.2 + (i % 3 === 0 ? -0.1 : 0));
    expect(priceRsi(frameOf(up), ctx(up)).px).toBe(1);
    const dn = up.map((x) => 200 - x);
    const p = priceRsi(frameOf(dn), ctx(dn));
    expect(p.px).toBe(-1);
  });
  it("IFR extremo com preço acelerando = estendido saudável; perdendo aceleração = atenção", () => {
    const acc = Array.from({ length: 40 }, (_, i) => 100 * Math.exp(i * i * 0.00003 + (i % 4 === 0 ? -0.0004 : 0))); // prettier-ignore
    const p = priceRsi(frameOf(acc), ctx(acc));
    expect(p.extreme).toBe(1);
    expect(p.healthy).toBe(true);
    const dec = [...acc.slice(0, 37), acc[36] * 1.0006, acc[36] * 1.0009, acc[36] * 1.001];
    const q = priceRsi(frameOf(dec), ctx(dec));
    expect(q.healthy).toBe(false);
    expect(q.exhWarn).toBe(true);
  });
});

describe("divergências", () => {
  const c = [1, 2, 3, 9, 4, 3, 2, 2, 2, 3, 4, 10, 5, 4, 3];
  const r = [50, 55, 60, 80, 60, 55, 50, 50, 50, 55, 60, 70, 55, 50, 48];
  const s = { t: c.map((_, i) => i), h: c, l: c, c, r };
  it("confirmada só com 2 barras depois do pivô; antes = em formação (não conta)", () => {
    const cut = { t: s.t.slice(0, 12), h: c.slice(0, 12), l: c.slice(0, 12), c: c.slice(0, 12), r: r.slice(0, 12) }; // prettier-ignore
    expect(divergences(cut)).toHaveLength(0);
    expect(formingDivergence(cut)?.type).toBe("bear");
    expect(formingDivergence(cut)?.confirmed).toBe(false);
    expect(divergences(s)[0].confirmed).toBe(true);
  });
  it("diferença de preço insignificante para o ATR é ignorada", () => {
    expect(divergences(s, "m5", undefined, 0.5)).toHaveLength(1);
    expect(divergences(s, "m5", undefined, 5)).toHaveLength(0);
  });
  it("invalidada quando o IFR passa do 1º topo", () => {
    const r2 = [...r.slice(0, 14), 85];
    expect(divergences({ ...s, r: r2 }).filter((d) => d.type === "bear")).toHaveLength(0);
  });
});

describe("failure swings de Wilder", () => {
  const bull = [50, 45, 40, 35, 28, 25, 27, 32, 38, 45, 48, 44, 40, 37, 36, 38, 42, 47, 50, 52];
  const s = (r) => ({ t: r.map((_, i) => i), r });
  it("alta: < 30 → topo → recuo acima de 30 → rompe o topo = confirmado", () => {
    const f = failureSwings(s(bull)).bull;
    expect(f.state).toBe("confirmado");
    expect(f.levels.b).toBe(48);
  });
  it("sem romper o topo = em formação", () => {
    expect(failureSwings(s(bull.slice(0, 18))).bull.state).toBe("em formação");
  });
  it("volta abaixo de 30 = invalidado", () => {
    expect(failureSwings(s([...bull.slice(0, 17), 28, 35])).bull.state).toBe("invalidado");
  });
  it("baixa espelhada em 70", () => {
    const f = failureSwings(s(bull.map((x) => 100 - x))).bear;
    expect(f.state).toBe("confirmado");
  });
});

describe("regime adaptativo e range shift", () => {
  it("faixa de baixa (≤ 60) que passa a alta (> 68, recuos ≥ 45) = bullish range shift", () => {
    const bear = [40, 45, 52, 48, 38, 35, 42, 55, 50, 44, 36, 33, 41, 50, 57, 49, 42, 38, 45, 52];
    const bullR = [55, 62, 68, 72, 66, 60, 58, 64, 70, 73, 67, 61, 59, 63, 69, 74, 68, 62, 60, 66];
    const info = tfRegimeInfo({ ok: true, closed: { r: [...bear, ...bullR] } });
    expect(info.shift).toBe("bull");
    expect(info.kind).toBe("alta");
  });
  it("oscilação em torno de 50 = lateral", () => {
    const lat = Array.from({ length: 40 }, (_, i) => 50 + (i % 2 ? 4 : -4));
    expect(tfRegimeInfo({ ok: true, closed: { r: lat } }).kind).toBe("lateral");
  });
});

describe("multitempo", () => {
  const fr = (a, b, c) => ({
    m5: { ok: true, stale: false, value: a },
    m15: { ok: true, stale: false, value: b },
    m60: c == null ? null : { ok: true, stale: false, value: c },
  });
  it("correção curta em tendência maior de alta (38/58/67)", () => {
    expect(mtfRead(fr(38, 58, 67)).kind).toBe("correção curta em alta maior");
  });
  it("repique em tendência maior de baixa (72/43/36)", () => {
    expect(mtfRead(fr(72, 43, 36)).kind).toBe("repique em baixa maior");
  });
  it("pressão curta com tendência superior preservada (29/31/58)", () => {
    expect(mtfRead(fr(29, 31, 58)).kind).toBe("pressão curta, tendência superior preservada");
  });
  it("tudo acima de 65 = alinhado", () => {
    expect(mtfRead(fr(70, 68, 66)).kind).toBe("alinhado comprador");
  });
  it("60 min ausente: diz indisponível, não inventa", () => {
    const m = mtfRead(fr(50, 55, null));
    expect(m.v.m60).toBeUndefined();
    expect(m.text).toMatch(/60m sem dados/);
  });
});

describe("VWAP, volatilidade e gap", () => {
  it("recupera a VWAP e cenário 21 × 20", () => {
    const c = [100, 99.5, 99, 98.8, 98.9, 99.2, 99.6, 100.4];
    const s = { t: c.map((_, i) => DAY0 * 86400 + 34200 + i * 300), h: c, l: c, c, v: c.map(() => 100) }; // prettier-ignore
    const vw = vwapCtx(s, 0.3);
    expect(vw.reclaimed).toBe(true);
    const base = { ok: true, side: 1, hist5: [40, 42, 45, 48, 52, 55], ctx: { vwap: vw } };
    const on = (r5, hist) => activeScenarios({ ...base, hist5: hist ?? base.hist5, values: { m5: { v: r5 } } }).map((x) => x.id); // prettier-ignore
    expect(on(55)).toContain("rsiUpVwapUp");
    expect(on(45, [40, 41, 42, 43, 44, 45])).toContain("vwapNoRsi");
  });
  it("ATR: expansão e contração", () => {
    expect(volState([...Array(60).fill(1), 1.6]).kind).toBe("expansão");
    expect(volState([...Array(60).fill(1), 0.6]).kind).toBe("contração");
    const a = atrSeries([2, 3, 4], [1, 2, 3], [1.5, 2.5, 3.5], 2);
    expect(a[2]).toBeGreaterThan(0);
  });
  it("gap de alta com continuidade e com reversão; sem abertura = indisponível", () => {
    const t = [0, 300, 86400, 86700, 87000, 87300];
    const mk = (c) => ({ t, o: [10, 10, 10.5, 10.6, 10.6, 10.6], h: c, l: c, c });
    const r = [40, 45, 60, 65, 70, 75];
    expect(gapCtx(mk([10, 10, 10.6, 10.7, 10.8, 10.9]), 0.05, 0, r).outcome).toBe("continuidade");
    expect(gapCtx(mk([10, 10, 10.4, 10.2, 10.1, 9.95]), 0.05, 0, r).outcome).toBe("reversão");
    expect(gapCtx({ t, h: t, l: t, c: t }, 0.05).ok).toBe(false);
  });
});

describe("tabela de cenários", () => {
  it("40 cenários com condição, texto, confirmação, invalidação e impacto", () => {
    expect(SCENARIOS).toHaveLength(40);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(40);
    for (const s of SCENARIOS) {
      expect(typeof s.when).toBe("function");
      expect(typeof s.text).toBe("function");
      expect(s.conf && s.inval && s.impact?.exh && s.impact?.corr).toBeTruthy();
    }
  });
  it("sem dados não inventa cenário", () => {
    expect(activeScenarios({ ok: false })).toEqual([]);
    expect(activeScenarios({ ok: true, values: {} })).toEqual([]);
  });
});

describe("máquina de estados", () => {
  const rd = (bar, extra = {}) => ({ ok: true, stale: false, bar, side: 1, values: { m5: { v: 60 }, m15: { v: 60 }, m60: { v: 62 } }, exh: { score: 0, items: [] }, corr: { score: 0, key: "-" }, ...extra }); // prettier-ignore
  const exh = (bar) => rd(bar, { exh: { score: 75, items: [] } });
  it("só muda com 2 barras fechadas seguidas; a mesma barra não conta duas vezes", () => {
    let o = stepState(null, exh(300), 1);
    expect(o.change).toBeNull();
    o = stepState(o.next, exh(300), 2); // mesma barra
    expect(o.change).toBeNull();
    o = stepState(o.next, exh(600), 3);
    expect(o.change.to).toBe("EXAUSTAO");
  });
  it("candidato que some antes de confirmar não troca (invalidação)", () => {
    let o = stepState(null, exh(300), 1);
    o = stepState(o.next, rd(600), 2);
    o = stepState(o.next, exh(900), 3);
    expect(o.next.st).toBe("NORMAL");
  });
  it("recuperação só depois de estado ruim; dados desatualizados não mexem", () => {
    const f = (bar) => rd(bar, { corr: { score: 30, key: "F", stage: "correção com possível retomada" } }); // prettier-ignore
    expect(candidateState(f(1)).st).not.toBe("RECUPERACAO");
    expect(candidateState(f(1), { bad: true }).st).toBe("RECUPERACAO");
    const s0 = stepState(null, exh(300), 1).next;
    expect(stepState(s0, { ...exh(600), stale: true }, 2).next).toEqual(s0);
  });
});

describe("avisos", () => {
  const base = { ok: true, stale: false, side: 1, price: 100, values: { m5: { v: 60 }, m15: { v: 60 }, m60: { v: 60 } }, mom: { rsi: 60 }, reg: { score: 40 }, exh: { score: 0, items: [] }, corr: { score: 0, key: "-" } }; // prettier-ignore
  const norm = (bar) => ({ ...base, bar, pr: { code: "normDn", normalization: true, px: 0, rd: -1, dpx: 0.1, from: 81, to: 64 }, values: { m5: { v: 64 }, m15: { v: 60 }, m60: { v: 60 } }, mom: { rsi: 64 } }); // prettier-ignore
  it("18 tipos registrados", () => {
    expect(Object.keys(RSI_ALERTS)).toHaveLength(18);
  });
  it("normalização: texto gerado dos dados, uma vez só (deduplicado)", () => {
    let s = {};
    let all = [];
    for (let k = 1; k <= 4; k++) {
      const o = rsiTransitions("NVDA", norm(k * 300), s, k * 60_000);
      s = o.next;
      all = all.concat(o.alerts);
    }
    const n = all.filter((a) => a.ev === "norm");
    expect(n).toHaveLength(1);
    expect(n[0].title).toBe("NVDA — NORMALIZAÇÃO DE MOMENTUM");
    expect(n[0].why).toMatch(/recuou de 81 para 64, enquanto o preço permaneceu lateralizado/);
    expect(n[0].why).toMatch(/Sem evidência relevante de pressão vendedora/);
    expect(n[0].price).toBe(100);
    expect(n[0].body).toBe("Força voltando ao normal com o preço parado. Nada a fazer: mantenha a posição. Não é sinal de venda. Preço US$ 100.00"); // prettier-ignore
    expect(n[0].advice.tone).toBe("hold");
  });
  it("saída de estado ruim gera encerramento sem notificação", () => {
    let s = {};
    const ex = (bar) => ({ ...base, bar, exh: { score: 80, items: [] } });
    for (const b of [300, 600]) s = rsiTransitions("X", ex(b), s, b * 1000).next;
    expect(s._sm.st).toBe("EXAUSTAO");
    let fim = [];
    for (const b of [900, 1200]) {
      const o = rsiTransitions("X", { ...base, bar: b }, s, b * 1000);
      s = o.next;
      fim = fim.concat(o.alerts.filter((a) => a.ev === "fim"));
    }
    expect(fim).toHaveLength(1);
    expect(fim[0].notify).toBe(false);
  });
  it("cooldown por ativo+evento: reentrada rápida não repete", () => {
    let s = {};
    const ob = (v, bar) => ({ ...base, bar, mom: { rsi: v }, values: { m5: { v } } });
    const T0 = 1e9;
    s = rsiTransitions("A", ob(72, 300), s, T0).next;
    s = rsiTransitions("A", ob(60, 600), s, T0 + 60_000).next;
    const o = rsiTransitions("A", ob(72, 900), s, T0 + 5 * 60_000);
    expect(o.alerts.filter((a) => a.ev === "ob")).toHaveLength(0);
  });
});

describe("conselho em linguagem simples", () => {
  const rd = (side, extra = {}) => ({ ok: true, stale: false, side, price: 45.2, values: { m5: { v: side > 0 ? 72 : 28 } }, ...extra }); // prettier-ignore
  const TECH = /ATR|VWAP|IFR|5m|15m|60m|5\/15|regime|diverg|failure|swing/i;
  const EVS = [...Object.keys(RSI_ALERTS), "entry", "fim"];
  it("lado comprador × vendedor dá conselho oposto na retomada e na reversão", () => {
    expect(rsiAdvice("resume", rd(1))).toMatchObject({
      head: "Tendência de alta voltou",
      tone: "buy",
    });
    expect(rsiAdvice("resume", rd(-1))).toMatchObject({
      head: "Tendência de queda voltou",
      tone: "sell",
    });
    expect(rsiAdvice("reversal", rd(1))).toMatchObject({
      head: "Possível fim da alta",
      tone: "sell",
    });
    expect(rsiAdvice("reversal", rd(-1))).toMatchObject({
      head: "Possível fim da queda",
      tone: "wait",
    });
    expect(rsiAdvice("regime", rd(1), 1).tone).toBe("buy");
    expect(rsiAdvice("regime", rd(-1), -1).tone).toBe("sell");
    expect(rsiAdvice("fs", rd(1, { fs: { kind: "bull" } })).tone).toBe("buy");
    expect(rsiAdvice("fs", rd(1, { fs: { kind: "bear" } })).tone).toBe("sell");
    expect(rsiAdvice("divHidden", rd(1, { div: { type: "hbull" } })).tone).toBe("buy");
    expect(rsiAdvice("divHidden", rd(-1, { div: { type: "hbear" } })).tone).toBe("sell");
  });
  it("todo evento tem conselho curto, sem jargão, com tom válido", () => {
    for (const ev of EVS)
      for (const side of [1, -1])
        for (const lvl of [1, 2, 3]) {
          const a = rsiAdvice(ev, rd(side), lvl, ev === "fim" ? "CORRECAO" : 0);
          expect(a.head.length).toBeGreaterThan(5);
          expect(a.todo).toMatch(/\.$/);
          expect(`${a.head}. ${a.todo}`).not.toMatch(TECH);
          expect(["buy", "sell", "hold", "wait"]).toContain(a.tone);
          expect(a.head).not.toBe("Movimento sem leitura clara");
        }
  });
  it("avisos reais: corpo simples com preço, título técnico mantido", () => {
    const base = { ok: true, stale: false, side: 1, price: 45.2, reg: { score: 40 }, exh: { score: 0, items: [] }, corr: { score: 0, key: "-" } }; // prettier-ignore
    const ob = { ...base, bar: 300, mom: { rsi: 72 }, values: { m5: { v: 72 }, m15: { v: 60 }, m60: { v: 55 } } }; // prettier-ignore
    const a = rsiTransitions("SOXL", ob, {}, 1e9).alerts.find((x) => x.ev === "ob");
    expect(a.title).toBe("SOXL — ENTRADA EM SOBRECOMPRA");
    expect(a.body).toBe("Alta esticada. Não compre agora; espere um recuo. Se já tem, suba o stop. Preço US$ 45.20"); // prettier-ignore
    expect(a.body).not.toMatch(TECH);
    expect(a.why).toMatch(/IFR 5m em 72/);
  });
  it("aviso do ponto de entrada ✅", () => {
    const e = entryAlert("TQQQ", rd(1));
    expect(e.title).toBe("TQQQ — PONTO DE ENTRADA ✅");
    expect(e.body).toBe("Bom ponto de entrada: força a favor e sem excesso. Compre com stop abaixo do fundo recente. Preço US$ 45.20"); // prettier-ignore
    expect(entryAlert("X", { ok: true }).body).not.toMatch(/Preço/);
  });
  it("coluna O que fazer: rótulo curto, ✅ vence, lado conta", () => {
    expect(rsiTodo(null, null)).toMatchObject({ label: "Sem leitura", tone: "wait" });
    expect(rsiTodo({ ok: false, reason: "poucas barras" }, null).tip).toMatch(/poucas barras/);
    expect(rsiTodo(rd(1), "REVERSAO", true)).toMatchObject({ label: "Bom ponto de entrada", tone: "buy" }); // prettier-ignore
    expect(rsiTodo(rd(1), "REVERSAO").tone).toBe("sell");
    expect(rsiTodo(rd(-1), "REVERSAO").tone).toBe("wait");
    expect(rsiTodo(rd(1), "RETOMADA").tone).toBe("buy");
    expect(rsiTodo(rd(-1), "RETOMADA").tone).toBe("sell");
    expect(rsiTodo(rd(1), "NORMAL").label).toBe("Não comprar agora");
    expect(rsiTodo(rd(1, { values: { m5: { v: 55 } } }), null)).toMatchObject({ label: "Manter", tone: "hold" }); // prettier-ignore
    expect(rsiTodo({ ...rd(1), stale: true }, "NORMAL").label).toBe("Aguardar");
    const sts = ["NORMAL", "ATENCAO", "DETERIORACAO", "EXAUSTAO", "CORRECAO", "REVERSAO", "NORMALIZACAO", "RECUPERACAO", "RETOMADA", null]; // prettier-ignore
    for (const st of sts)
      for (const side of [1, -1, 0]) {
        const t = rsiTodo(rd(side), st);
        expect(t.label.split(" ").length).toBeLessThanOrEqual(4);
        expect(t.tip).not.toMatch(TECH);
        expect(["buy", "sell", "hold", "wait"]).toContain(t.tone);
      }
  });
});

describe("divergência na tabela da aba IFR", () => {
  it("altista oculta forte = compra em destaque; baixista = contra; em formação não conta", async () => {
    const { divSignal } = await import("../assets/rsi-divergence.js");
    const hb = divSignal({ div: { type: "hbull", cls: "forte", strength: 0.8, multiTf: false } });
    expect(hb).toMatchObject({ dir: 1, hot: true, hidden: true, label: "Altista oculta forte", what: "alta deve continuar" }); // prettier-ignore
    expect(
      divSignal({ div: { type: "bull", cls: "moderada", strength: 0.5, multiTf: true } }).hot,
    ).toBe(true);
    expect(divSignal({ div: { type: "hbull", cls: "fraca", strength: 0.3 } }).hot).toBe(false);
    const bear = divSignal({ div: { type: "bear", cls: "forte", strength: 0.9 } });
    expect(bear.dir).toBe(-1);
    expect(bear.hot).toBe(false);
    expect(bear.score).toBeLessThan(0);
    expect(divSignal({ divForming: { type: "bull" } })).toMatchObject({ dir: 0, forming: true });
    expect(divSignal({})).toBeNull();
  });
});
