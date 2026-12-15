import { describe, expect, it } from "vitest";
import { ESC_CFG, closed1m, escAlerts, escPushAlerts, escRead, escSesKey, escSyms, escTrack } from "../assets/escadinha.js"; // prettier-ignore
import { alertsOf } from "../scripts/escadinha-study.mjs";
import { placeNew } from "../assets/data-grid.js";
import { ifrPass, normIfrF } from "../assets/ifr-filter.js";

// pregão de terça 15/12/2026: 9h30 NY = 14:30 UTC
const T0 = Date.UTC(2026, 11, 15, 14, 30) / 1000;
/** Série de 1 min: `n` barras a partir de `t0`, preço por função do índice. */
const ser = (n, px, t0 = T0) => {
  const t = [];
  const c = [];
  for (let i = 0; i < n; i++) {
    t.push(t0 + i * 60);
    c.push(px(i));
  }
  return { t, c };
};
const fall = (i) => 100 - i * 0.02; // cai 60 min
const vUp = (i) => (i < 60 ? fall(i) : fall(59) + (i - 59) * 0.05); // depois sobe em degraus
const qUp = ser(200, (i) => 600 + i * 0.05); // QQQ subindo
const qDn = ser(200, (i) => 600 - i * 0.05); // QQQ caindo

describe("escadinha v2 (1 min)", () => {
  it("liga quando 1, 5, 15 e 30 min sobem; avisa só com o QQQ a favor e só nos 2 últimos minutos", () => {
    const s = ser(140, vUp);
    const tr = escTrack(s, qUp, T0 + 140 * 60);
    const b = tr.births.filter((x) => x.mkt && x.ok);
    expect(b.length).toBe(1);
    // 30 min subindo = preço acima do de 30 min antes: com queda lenta e alta rápida liga ~10 min depois do fundo (59)
    const k = (b[0].end - T0) / 60;
    expect(k).toBeGreaterThan(62);
    expect(k).toBeLessThan(80);
    expect(tr.rows.at(-1).on).toBe(true);
    expect(escAlerts("SOXL", s, qUp, T0 + 140 * 60)).toEqual([]); // nasceu há muito tempo
    const a = escAlerts("SOXL", s, qUp, b[0].end + 20, 25.1);
    expect(a.length).toBe(1);
    expect(a[0].key).toBe(`esc|SOXL|${escSesKey(b[0].end)}|${b[0].end}`);
    expect(a[0].key).toMatch(/2026-12-15\|open\|/);
    expect(a[0].title).toBe("🪜 SOXL subindo em escadinha");
    expect(a[0].body).toMatch(/1 por sessão/);
    expect(a[0].body).toMatch(/QQQ/);
    expect(a[0].body).toMatch(/US\$ 25\.10/);
    // mesmo nascimento com o QQQ caindo: sem aviso
    const s2 = ser(140, vUp);
    expect(escAlerts("SOXL", s2, qDn, b[0].end + 20)).toEqual([]);
    expect(escTrack(s2, qDn, b[0].end + 20).births.at(-1).mkt).toBe(false);
  });

  it("barra em formação não conta (t + 60 > agora ou > hora da busca)", () => {
    const s = ser(10, (i) => 100 + i);
    expect(closed1m(s, T0 + 10 * 60).t.length).toBe(10);
    expect(closed1m(s, T0 + 10 * 60 - 1).t.length).toBe(9);
    expect(closed1m(s, T0 + 10 * 60 + 30, T0 + 9 * 60 + 50).t.length).toBe(9);
    expect(closed1m({ t: [T0, T0 + 61], c: [1, 2] }, T0 + 600).t.length).toBe(1); // fora do minuto redondo
  });

  it("série só caindo: nunca liga", () => {
    const s = ser(140, fall);
    expect(escTrack(s, qUp, T0 + 140 * 60).rows.some((x) => x.on)).toBe(false);
    expect(escRead(null, T0 + 140 * 60, null, s, qUp).on).toBe(false);
  });

  it("histerese: recuo de minutos mantém; 15 e 30 min caindo desliga", () => {
    const top = 120;
    const s1 = ser(top + 4, (i) => (i < top ? vUp(i) : vUp(top - 1) - 0.03 * (i - top + 1)));
    expect(escTrack(s1, qUp, T0 + (top + 4) * 60).rows.at(-1).on).toBe(true);
    const s2 = ser(top + 40, (i) => (i < top ? vUp(i) : vUp(top - 1) - 0.08 * (i - top + 1)));
    expect(escTrack(s2, qUp, T0 + (top + 40) * 60).rows.at(-1).on).toBe(false);
  });

  it("1 aviso por sessão; nascimento com o QQQ contra não gasta o aviso; sem QQQ = desconhecido", () => {
    // ondas de 40 min: sobe 25, cai 15 → liga/desliga várias vezes no mesmo pregão
    const px = (i) => 100 + Math.floor(i / 40) * 0.2 + ((i % 40) < 25 ? (i % 40) * 0.05 : 1.25 - ((i % 40) - 25) * 0.12); // prettier-ignore
    const s = ser(330, px);
    const tr = escTrack(s, qUp, T0 + 330 * 60);
    expect(tr.births.length).toBeGreaterThan(1);
    expect(tr.births.filter((b) => b.mkt && b.ok).length).toBe(ESC_CFG.maxSes);
    // QQQ caindo no 1º nascimento e subindo depois: o aviso vai para o 2º
    const first = tr.births[0].end;
    const qMix = ser(330, (i) => (T0 + i * 60 + 60 <= first ? 600 - i * 0.05 : 600 - (first - T0) / 60 * 0.05 + (i - (first - T0) / 60) * 0.5)); // prettier-ignore
    const tr2 = escTrack(ser(330, px), qMix, T0 + 330 * 60);
    expect(tr2.births[0].mkt).toBe(false);
    expect(tr2.births.find((b) => b.mkt && b.ok)?.end).toBeGreaterThan(first);
    // sem barras do QQQ: mkt desconhecido (null), sem aviso
    const tr3 = escTrack(ser(330, px), null, T0 + 330 * 60);
    expect(tr3.births.every((b) => b.mkt === null)).toBe(true);
  });

  it("leitura da tabela: desatualizada (> 15 min) não liga; estrelas vêm das 5 min + preço de agora", () => {
    const s = ser(140, vUp);
    expect(escRead(null, T0 + 140 * 60 + 10, null, s, qUp).on).toBe(true);
    expect(escRead(null, T0 + 140 * 60 + 3600, null, s, qUp).on).toBe(false);
    const s5 = { t: [...Array(80).keys()].map((i) => T0 - 80 * 300 + i * 300), c: [...Array(80).keys()].map((i) => 90 + i * 0.3) }; // prettier-ignore
    const r = escRead(s5, T0 + 140 * 60 + 10, { px: 50, at: (T0 + 140 * 60 + 5) * 1000 }, s, qUp);
    expect(r.on).toBe(true);
    expect(r.live).toBe(0);
    expect(r.mkt).toBe(true);
    expect(r.sent).toBe(true);
  });

  it("ativos: carteira + listas, sem B3/índice; desligado = nada", () => {
    const lists = [{ syms: ["soxl", "PETR4.SA", "^VIX"] }, { syms: ["TQQQ", "SOXL"] }];
    expect(escSyms({}, ["NVDA"], lists)).toEqual(["NVDA", "SOXL", "TQQQ"]);
    expect(escSyms({ escAlert: false }, ["NVDA"], lists)).toEqual([]);
  });

  it("push: não repete o já enviado e usa a tag do app", () => {
    const s = ser(140, vUp);
    const end = escTrack(s, qUp, T0 + 140 * 60).births.find((x) => x.mkt && x.ok).end;
    const args = { prefs: {}, held: ["SOXL"], series1: { SOXL: s, QQQ: qUp }, quotes: { SOXL: { p: 25 } }, nowS: end + 20, regular: true }; // prettier-ignore
    const a = escPushAlerts(args);
    expect(a.length).toBe(1);
    expect(a[0].tag).toBe("esc-SOXL");
    expect(escPushAlerts({ ...args, sent: new Set([a[0].key]) })).toEqual([]);
    expect(escPushAlerts({ ...args, series1: { SOXL: s } })).toEqual([]); // sem o QQQ: sem aviso
  });

  it("paridade com o estudo (E1F1 de scripts/escadinha-study.mjs)", () => {
    // passeio com tendência por trechos, pregão inteiro, mesma série no app e no estudo
    let x = 100;
    let q = 600;
    const n = 390;
    const b = { t: [], o: [], h: [], l: [], c: [], v: [] };
    const Q = { t: [], c: [] };
    for (let i = 0; i < n; i++) {
      const d = Math.sin(i / 23) * 0.04 + (((i * 7919) % 13) - 6) * 0.01;
      x = Math.max(1, x + d);
      q += Math.cos(i / 31) * 0.08 + (((i * 104729) % 7) - 3) * 0.02;
      b.t.push(T0 + i * 60);
      b.o.push(x);
      b.h.push(x * 1.001);
      b.l.push(x * 0.999);
      b.c.push(x);
      b.v.push(1000);
      Q.t.push(T0 + i * 60);
      Q.c.push(q);
    }
    const study = alertsOf(b, { ...Q, o: Q.c, h: Q.c, l: Q.c, v: Q.c.map(() => 1) }).out.filter((r) => r.rule === "E1F1").map((r) => b.t[r.i] + 60); // prettier-ignore
    const app = escTrack({ t: b.t, c: b.c }, Q, T0 + n * 60).births.filter((r) => r.mkt && r.ok).map((r) => r.end); // prettier-ignore
    expect(study.length).toBeGreaterThan(0);
    expect(app).toEqual(study);
  });
});

describe("tabela do IFR", () => {
  it("filtro Escadinha", () => {
    const f = normIfrF({ esc: ["on"] });
    expect(ifrPass({ sym: "A", esc: { on: true } }, f)).toBe(true);
    expect(ifrPass({ sym: "B", esc: { on: false } }, f)).toBe(false);
    expect(ifrPass({ sym: "C" }, normIfrF({}))).toBe(true);
  });
  it("coluna nova entra ao lado da vizinha do padrão, não no fim", () => {
    const mov = ["todo", "rank", "tr", "esc", "entry", "px"];
    expect(placeNew(mov, ["px", "tr", "todo", "rank", "entry", "esc"], ["px", "tr", "todo", "rank", "entry"])).toEqual(["px", "tr", "esc", "todo", "rank", "entry"]); // prettier-ignore
    expect(placeNew(mov, mov, [])).toEqual(mov);
  });
});
