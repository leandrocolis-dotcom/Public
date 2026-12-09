import { describe, expect, it } from "vitest";
import {
  ALLOC_DEFAULTS,
  advance,
  atrOf,
  commandWindow,
  evalPosition,
  fDd,
  freshAsset,
  momentOf,
  params,
  pivotLow,
  portfolioVol,
  reconcile,
  regimeOf,
  resolveExternal,
  runAlloc,
  savedByMerging,
  sessionQty,
  stageOrder,
  stopScenarios,
  userAction,
} from "../assets/alloc-engine.js";

const P = params();
const NOW = Date.parse("2026-12-09T15:00:00Z");

/** Barras diárias sintéticas: sobe de 40 a 50 e termina em `last`. */
function daily(n = 80, last = 50, range = 1) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = i === n - 1 ? last : 40 + (10 * i) / (n - 2);
    const d = new Date(Date.UTC(2026, 6, 1) + i * 864e5).toISOString().slice(0, 10);
    out.push({ date: d, o: c, h: c + range / 2, l: c - range / 2, c });
  }
  return out;
}
const flat = (n, x) => Array.from({ length: n }, () => x);

function pos(over = {}) {
  const d = over.daily ?? daily();
  const price = over.price ?? d.at(-1).c;
  const qty = over.qty ?? 800;
  return {
    sym: "TQQQ",
    qty,
    price,
    value: qty * price,
    daily: d,
    h60: over.h60 ?? flat(30, price),
    bench: over.bench ?? { sym: "QQQ", closes: Array.from({ length: 220 }, (_, i) => 400 + i) },
    inverse: false,
    st: over.st ?? freshAsset(qty, price, NOW - 864e5 * 60, "2026-07-01"),
  };
}

describe("contas básicas", () => {
  it("ATR com true range", () => {
    expect(atrOf(daily(30, 50, 2), 20)).toBeGreaterThan(1.9);
    expect(atrOf(daily(10), 20)).toBeNull();
  });
  it("pivô de fundo confirmado", () => {
    expect(pivotLow([5, 4, 3, 2, 3, 4, 5, 6], 3)).toBe(2);
    expect(pivotLow([1, 2, 3, 4, 5, 6, 7], 3)).toBeNull();
  });
  it("fator de queda da carteira", () => {
    expect([fDd(0.03), fDd(0.08), fDd(0.12), fDd(0.2)]).toEqual([1, 0.7, 0.4, 0.2]);
  });
  it("regime com histerese da MM200", () => {
    const up = Array.from({ length: 230 }, (_, i) => 100 + i);
    expect(regimeOf(up).f).toBe(1);
    const m = up.slice(-200).reduce((a, b) => a + b, 0) / 200;
    const near = [...up.slice(0, -1), m * 1.005]; // acima, mas dentro da histerese
    expect(regimeOf(near, { above: false }).above).toBe(false);
    expect(regimeOf(near, { above: true }).above).toBe(true);
  });
  it("volatilidade da carteira e contribuições somam σ", () => {
    const mk = (k) => ({ dates: Array.from({ length: 70 }, (_, i) => `d${String(i).padStart(3, "0")}`), close: Array.from({ length: 70 }, (_, i) => 100 * (1 + k * Math.sin(i))) }); // prettier-ignore
    const v = portfolioVol({ A: 0.5, B: 0.5 }, { A: mk(0.02), B: mk(0.01) });
    expect(v.sigma).toBeGreaterThan(0);
    expect(v.rc.A + v.rc.B).toBeCloseTo(v.sigma, 6);
  });
});

describe("estágios como metas acumuladas", () => {
  const st = { ...freshAsset(100, 50, NOW, "2026-07-01") };
  it("20 / 50 / 100 sobre a referência, descontando o já reduzido", () => {
    expect(stageOrder(1, st, 100, P)).toBe(20);
    expect(stageOrder(2, { ...st, reduced: 20 }, 80, P)).toBe(30);
    expect(stageOrder(2, st, 100, P)).toBe(50); // pulou S1
    expect(stageOrder(3, { ...st, reduced: 50 }, 50, P)).toBe(50);
    expect(stageOrder(1, { ...st, reduced: 20 }, 80, P)).toBe(0); // não duplica
  });
  it("nunca vende mais que a posição", () => {
    expect(stageOrder(2, st, 30, P)).toBe(30);
  });
  it("posição pequena = estágio único", () => {
    expect(stageOrder(1, st, 100, P, { single: true })).toBe(0);
    expect(stageOrder(2, st, 100, P, { single: true })).toBe(100);
  });
  it("fora do pregão, só quantidade inteira", () => {
    expect(sessionQty(120.4, false)).toBe(120);
    expect(sessionQty(120.4, true)).toBe(120.4);
  });
  it("juntar S1+S2 de US$ 1.000 + 1.500 não economiza nada (tabela BTG)", () => {
    expect(savedByMerging(20, 30, 50)).toBeCloseTo(0, 6);
    expect(savedByMerging(160, 240, 50)).toBeCloseTo(7.5, 6);
  });
});

describe("avaliação da posição", () => {
  it("níveis em ordem: catástrofe < S3 < S1 < máxima, e só sobem", () => {
    const p = pos();
    const ev = evalPosition(p, P, { now: NOW });
    expect(ev.lv.cat).toBeLessThan(ev.lv.s3);
    expect(ev.lv.s3).toBeLessThan(ev.lv.s1);
    expect(ev.lv.s1).toBeLessThan(ev.peak);
    const st2 = advance(p.st, ev, NOW);
    const wide = pos({ daily: daily(80, 50, 6), st: st2 }); // ATR maior não afrouxa
    const ev2 = evalPosition(wide, P, { now: NOW });
    expect(ev2.lv.s3).toBeGreaterThanOrEqual(ev.lv.s3);
  });
  it("sem histórico: sem níveis, sem ação", () => {
    expect(evalPosition(pos({ daily: daily(10) }), P, { now: NOW }).noData).toBe(true);
  });
  it("S2 por média de 50 dias", () => {
    const d = daily(80, 44);
    const ev = evalPosition(pos({ daily: d, price: 44 }), P, { now: NOW });
    expect(ev.stage).toBeGreaterThanOrEqual(2);
  });
  it("S3 quando o índice de referência perde a MM200", () => {
    const bench = { sym: "QQQ", closes: [...Array.from({ length: 219 }, () => 500), 400] };
    expect(evalPosition(pos({ bench }), P, { now: NOW }).stage).toBe(3);
  });
  it("emergência abaixo de S3 por 15 min", () => {
    const p = pos();
    const ev = evalPosition(p, P, { now: NOW });
    const st = { ...p.st, lv: ev.lv, belowS3Since: NOW - 16 * 60_000 };
    expect(evalPosition({ ...p, st }, P, { now: NOW }).emergency).toBe(true);
  });
});

describe("política completa", () => {
  const base = (over = {}) => ({
    positions: [pos(over)],
    equity: 50_000,
    cash: 10_000,
    history: {},
    regimeCloses: Array.from({ length: 230 }, (_, i) => 100 + i),
    now: NOW,
    regular: true,
    levers: { TQQQ: 3 },
    params: { Emax: 10 },
    ...over.input,
  });
  it("sem stop informado → colocar stop de catástrofe, quantidade inteira", () => {
    const r = runAlloc(base({ qty: 800.5 }));
    const a = r.actions.find((x) => x.kind === "colocarstop");
    expect(a.qty).toBe(800);
    expect(a.price).toBeLessThan(50);
  });
  it("calmo quando tudo está em ordem", () => {
    const p = pos();
    const ev = evalPosition(p, P, { now: NOW });
    const st = {
      ...p.st,
      stop: { price: Math.round(ev.lv.cat * 100) / 100, qty: 800, state: "ativo" },
    };
    const r = runAlloc(base({ st }));
    expect(r.calm).toBe(true);
  });
  it("stop cruzado bloqueia qualquer venda: só 'conferir no BTG'", () => {
    const p = pos({ daily: daily(80, 44), price: 44 });
    const st = { ...p.st, stop: { price: 45, qty: 800, state: "ativo" } };
    const r = runAlloc(base({ daily: daily(80, 44), price: 44, st }));
    expect(r.actions.map((a) => a.kind)).toEqual(["verificar"]);
  });
  it("venda com stop ativo segue o protocolo cancelar → vender → novo stop", () => {
    const st = {
      ...freshAsset(800, 50, NOW, "2026-07-01"),
      stop: { price: 30, qty: 800, state: "ativo" },
    };
    const r = runAlloc(base({ daily: daily(80, 46), price: 46, st }));
    const a = r.actions.find((x) => x.side === "sell");
    expect(a.steps[0]).toMatch(/Cancele o stop/);
    expect(a.steps.at(-1)).toMatch(/stop novo de 400/);
    expect(a.restopQty).toBe(400);
  });
  it("recomendação em curso não é duplicada", () => {
    const st = { ...freshAsset(800, 50, NOW, "2026-07-01"), pend: { kind: "sell", qty: 400, status: "aprovada" }, stop: { price: 30, qty: 800, state: "ativo" } }; // prettier-ignore
    const r = runAlloc(base({ daily: daily(80, 44), price: 44, st }));
    expect(r.actions.filter((a) => a.side === "sell")).toHaveLength(0);
  });
  it("sem proteção depois de cancelar o stop", () => {
    const st = {
      ...freshAsset(800, 50, NOW, "2026-07-01"),
      stop: { price: 30, qty: 800, state: "cancelado" },
    };
    expect(runAlloc(base({ st })).actions[0].kind).toBe("semprotecao");
  });
  it("exposição acima da banda corta só até a borda", () => {
    const r = runAlloc(base({ input: { params: { Emax: 1 } } }));
    const a = r.actions.find((x) => x.kind === "exposicao");
    expect(a).toBeTruthy();
    const after = r.exp.E - (a.qty * 50 * 3) / 50_000;
    expect(after).toBeLessThanOrEqual(r.exp.Estar + r.exp.band + 1e-9);
    expect(after).toBeGreaterThan(r.exp.Estar + r.exp.band - (50 * 3 * 155) / 50_000); // não passa muito da borda
  });
  it("emergência ignora pausa e lote, fora do pregão só inteiro", () => {
    const p = pos({ qty: 10.6 });
    const ev = evalPosition(p, P, { now: NOW });
    const st = { ...p.st, lv: ev.lv, belowS3Since: NOW - 20 * 60_000, lastActDate: "2026-09-17" };
    const r = runAlloc(base({ qty: 10.6, st, input: { regular: false } }));
    const a = r.actions[0];
    expect(a.kind).toBe("emergencia");
    expect(a.qty).toBe(10);
    expect(a.fracLeft).toBeCloseTo(0.6, 6);
  });
});

describe("reconciliação pela foto (sem fills)", () => {
  const st0 = {
    ...freshAsset(100, 50, NOW, "2026-07-01"),
    pend: { kind: "sell", qty: 20, status: "aprovada" },
  };
  it("redução que bate com a recomendação → reconciliada", () => {
    const s = reconcile(st0, 80, NOW, "2026-12-09");
    expect(s.reduced).toBe(20);
    expect(s.pend.status).toBe("reconciliada");
  });
  it("tolerância de 5%", () => {
    expect(reconcile(st0, 81, NOW, "d").pend.status).toBe("reconciliada");
    expect(reconcile(st0, 70, NOW, "d").ext.delta).toBe(30);
  });
  it("stop disparado à noite é atribuído ao stop", () => {
    const s = reconcile(
      { ...freshAsset(100, 50, NOW, "d"), stop: { price: 40, qty: 100, state: "cruzou" } },
      0,
      NOW,
      "d",
    );
    expect(s.stop.state).toBe("executado");
    expect(s.reduced).toBe(100);
  });
  it("aumento = alteração externa; nova referência só por escolha do usuário", () => {
    const s = reconcile(freshAsset(100, 50, NOW, "d"), 150, NOW, "d");
    expect(s.ext.delta).toBe(-50);
    const r = resolveExternal(s, "ref", 150, 52, NOW, "d");
    expect(r.qref).toBe(150);
    expect(r.reduced).toBe(0);
  });
  it("nunca marca 'executada' confirmada: só aprovada → informada → reconciliada", () => {
    let s = userAction(
      freshAsset(100, 50, NOW, "d"),
      "pend",
      { kind: "sell", qty: 20, title: "x" },
      NOW,
    );
    expect(s.pend.status).toBe("aprovada");
    s = userAction(s, "informed", { fill: 49.9 }, NOW, "d");
    expect(s.pend.status).toBe("informada");
    expect(s.reduced).toBe(0); // só a foto conta
  });
});

describe("relógio do BTG e cenários do stop", () => {
  it("janela de comando 06:00–20:00 de Brasília", () => {
    expect(commandWindow(Date.parse("2026-12-09T08:59:00Z"))).toBe(false); // 05:59 BRT
    expect(commandWindow(Date.parse("2026-12-09T09:00:00Z"))).toBe(true); // 06:00
    expect(commandWindow(Date.parse("2026-12-09T22:59:00Z"))).toBe(true); // 19:59
    expect(commandWindow(Date.parse("2026-12-09T23:00:00Z"))).toBe(false); // 20:00
    expect(momentOf(Date.parse("2026-12-09T22:00:00Z"), false)).toBe("fechar");
    expect(momentOf(Date.parse("2026-12-10T03:00:00Z"), false)).toBe("noite");
  });
  it("cenários nunca chamados de perda máxima: pioram com slippage e gap", () => {
    const s = stopScenarios(100, 40, 50, 5);
    expect(s.atStop).toBeLessThan(0);
    expect(s.slip3).toBeLessThan(s.slip2);
    expect(s.gap).toBeLessThan(s.slip3);
  });
  it("parâmetros padrão registrados", () => {
    expect(ALLOC_DEFAULTS.kcat).toBeGreaterThan(ALLOC_DEFAULTS.k3);
    expect(ALLOC_DEFAULTS.recompose).toBe(false);
  });
});

describe("ETF muito volátil", () => {
  it("níveis nunca negativos: teto de catMax abaixo da máxima, ordem S1 > S3 > stop", () => {
    const d = daily(80, 50, 30); // ATR ~30 num ativo de ~50
    const ev = evalPosition(pos({ daily: d, price: 50 }), P, { now: NOW });
    expect(ev.lv.cat).toBeGreaterThan(0);
    expect(ev.lv.cat).toBeCloseTo(ev.peak * (1 - P.catMax), 6);
    expect(ev.lv.s1).toBeGreaterThan(ev.lv.s3);
    expect(ev.lv.s3).toBeGreaterThan(ev.lv.cat);
  });
});

describe("regra de volta (F4)", () => {
  it("volta só com tendência recomposta, fora da pausa e dentro do que foi reduzido", () => {
    const d = daily(80, 60, 1); // fecha bem acima da MM50
    const base = freshAsset(800, 50, NOW - 864e5 * 60, "2026-07-01");
    const st = { ...base, reduced: 400, lastActDate: "2026-07-05" };
    const p = pos({ daily: d, price: 60, qty: 400, st, h60: Array.from({ length: 30 }, (_, i) => 50 + i) }); // prettier-ignore
    const res = runAlloc({ positions: [p], equity: 400 * 60 + 30000, cash: 30000, history: {}, regimeCloses: Array.from({ length: 260 }, (_, i) => 300 + i), now: NOW, regular: true, levers: { TQQQ: 3 }, params: { recompose: true, Emax: 3 } }); // prettier-ignore
    const buy = res.actions.find((a) => a.kind === "recompor");
    expect(buy).toBeTruthy();
    expect(buy.qty).toBeLessThanOrEqual(400);
    expect(buy.restopQty).toBe(400 + buy.qty);
    expect(buy.stopPrice).toBeLessThan(60);
  });
  it("compra conciliada pela foto recomeça os níveis do preço de agora", () => {
    const st = { ...freshAsset(400, 50, NOW, "2026-07-01"), reduced: 400, lv: { s1: 80, s3: 70, cat: 65 }, pend: { kind: "buy", qty: 100, status: "informada", at: NOW } }; // prettier-ignore
    const s = reconcile(st, 500, NOW, "2026-12-09", 61);
    expect(s.pend.status).toBe("reconciliada");
    expect(s.reduced).toBe(300);
    expect(s.lv).toEqual({});
    expect(s.peak).toBe(61);
  });
});
