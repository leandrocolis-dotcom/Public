// Motor Intraday V1 — M2 Tendência (seção 3; precedência da seção 5, passos 2 e 3). Fixtures com os números da spec
// (horário = fechamento do candle, tick 0,01). T37, T48 e T49 são do motor (ix-engine), não deste módulo.
import { describe, expect, it } from "vitest";
import { createCycle } from "../assets/ix-cycle.js";
import { nyHM } from "../assets/ix-clock.js";
import { FLAG, IX_CFG } from "../assets/ix-params.js";
import { M2_PUSH_KINDS, createM2 } from "../assets/ix-m2.js";
import { M, SES, T, addMin, bar, fiveBars } from "./ix-helpers.js";

const r4 = (x) => +x.toFixed(4);

/** Candles neutros de from a to (inclusive): o = c = px, h = px + w, l = px − w (sem lixo de ponto flutuante). */
function neutral(from, to, px, w = 0.05) {
  const out = [];
  for (let hm = from; ; hm = addMin(hm, 1)) {
    out.push(bar(hm, px, r4(px + w), r4(px - w), px));
    if (hm === to) break;
  }
  return out;
}

/**
 * Os 5 candles de 1 min de um 5 min { o, h, l, c } que NÃO disparam regra de 1 min (rompimento, pressão) quando o
 * está dentro da faixa do bloco anterior: o 1º faz a máxima, o 3º a mínima, fechamentos o, o, o, c, c.
 * skip = índices (0..4) a omitir.
 */
function quiet5(closeHM, { o, h, l, c }, skip = []) {
  const lo = Math.min(o, c);
  const hi = Math.max(o, c);
  const ks = [
    bar(addMin(closeHM, -4), o, h, lo, o),
    bar(addMin(closeHM, -3), o, hi, lo, o),
    bar(addMin(closeHM, -2), o, hi, l, o),
    bar(addMin(closeHM, -1), o, hi, lo, c),
    bar(closeHM, c, c, c, c),
  ];
  return ks.filter((_, i) => !skip.includes(i));
}

/** Espelho de preço em torno de ax (alta ↔ baixa): o' = 2ax − o, h' = 2ax − l, l' = 2ax − h, c' = 2ax − c. */
const mirror = (bars, ax) =>
  bars.map((b) => ({
    ...b,
    o: r4(2 * ax - b.o),
    h: r4(2 * ax - b.l),
    l: r4(2 * ax - b.h),
    c: r4(2 * ax - b.c),
  }));

/** Passa os candles pelo ciclo e por cada instância de M2, na ordem da seção 5 (passo 2 → passo 3). */
function run(bars, { halts = [], inst = { E5: {} } } = {}) {
  const cyc = createCycle(SES, { halts });
  const ms = Object.fromEntries(
    Object.entries(inst).map(([k, o]) => [k, createM2({ id: k, ...o })]),
  );
  const ev = Object.fromEntries(Object.keys(ms).map((k) => [k, []]));
  const snaps = Object.fromEntries(Object.keys(ms).map((k) => [k, {}]));
  let ctx = null;
  for (const b of bars) {
    const r = cyc.next(b);
    if (!r.ok) throw new Error(`candle recusado: ${r.why}`);
    ctx = r.ctx;
    for (const [k, m] of Object.entries(ms)) {
      const { events, invalidated } = m.step5(ctx);
      ev[k].push(...events, ...m.step1(ctx, { invalidatedNow: invalidated }));
      snaps[k][nyHM(ctx.t)] = m.snapshot();
    }
  }
  return { ms, ev, snaps, ctx, E5: ev.E5 };
}

const at = (evs, hm) => evs.filter((e) => e.t === T(hm));
const of = (evs, kind) => evs.filter((e) => e.kind === kind);
const hms = (evs) => evs.map((e) => `${nyHM(e.t)} ${e.kind}${e.dir ? ` ${e.dir}` : ""}`);
const noWin = (evs) => evs.filter((e) => e.kind !== "janela_incompleta");

// ---------------------------------------------------------------- fixtures

// T30: lateral 30,00–30,40 de 10:00 a 10:20; máxima 30,40 no candle de 10:05; máximas 10:16–10:20 ≤ 30,25; menor
// mínima 10:16–10:20 = 30,08 (10:18). Até 10:21.
const T30_BASE = [
  ...neutral("09:31", "10:04", 30.2),
  bar("10:05", 30.2, 30.4, 30.15, 30.2),
  ...neutral("10:06", "10:09", 30.2),
  bar("10:10", 30.2, 30.22, 30.0, 30.2),
  ...neutral("10:11", "10:17", 30.2),
  bar("10:18", 30.2, 30.22, 30.08, 30.18),
  ...neutral("10:19", "10:20", 30.2),
  bar("10:21", 30.2, 30.32, 30.18, 30.3),
];

// T31: escada 11:05/11:10/11:15.
const T31_ROWS = [
  ["11:05", { o: 40.1, h: 40.2, l: 40.0, c: 40.15 }],
  ["11:10", { o: 40.15, h: 40.3, l: 40.08, c: 40.25 }],
  ["11:15", { o: 40.25, h: 40.4, l: 40.15, c: 40.35 }],
];
const T31_BARS = (skip15 = []) => [
  ...neutral("09:31", "11:00", 40.1),
  ...quiet5(...T31_ROWS[0]),
  ...quiet5(...T31_ROWS[1]),
  ...quiet5(...T31_ROWS[2], skip15),
];

// T33: pivô.
const T33_ROWS = [
  ["10:00", { o: 60.3, h: 60.4, l: 60.2, c: 60.3 }],
  ["10:05", { o: 60.3, h: 60.5, l: 60.0, c: 60.4 }],
  ["10:10", { o: 60.4, h: 60.8, l: 60.4, c: 60.6 }],
  ["10:15", { o: 60.6, h: 60.6, l: 60.3, c: 60.5 }],
  ["10:20", { o: 60.5, h: 60.95, l: 60.45, c: 60.9 }],
];
const T33_BARS = (skip = {}) => [
  ...neutral("09:31", "09:55", 60.3),
  ...T33_ROWS.flatMap(([hm, c]) => quiet5(hm, c, skip[hm] ?? [])),
];

// T36: alta confirmada por escada 13:50/13:55/14:00 (protegido 50,20); depois candles de 1 min explícitos.
const T36_BARS = [
  ...neutral("09:31", "13:45", 50.5),
  ...quiet5("13:50", { o: 50.5, h: 50.6, l: 50.2, c: 50.5 }),
  ...quiet5("13:55", { o: 50.5, h: 50.7, l: 50.3, c: 50.6 }),
  ...quiet5("14:00", { o: 50.6, h: 50.8, l: 50.4, c: 50.75 }),
  bar("14:01", 50.75, 50.78, 50.62, 50.7),
  bar("14:02", 50.7, 50.75, 50.62, 50.68),
  bar("14:03", 50.68, 50.72, 50.6, 50.66),
  bar("14:04", 50.66, 50.7, 50.61, 50.65),
  bar("14:05", 50.65, 50.7, 50.62, 50.66),
  bar("14:06", 50.66, 50.7, 50.58, 50.62),
  bar("14:07", 50.62, 50.68, 50.56, 50.6),
  bar("14:08", 50.6, 50.66, 50.55, 50.6),
  bar("14:09", 50.6, 50.66, 50.57, 50.62),
  bar("14:10", 50.62, 50.68, 50.58, 50.64),
  bar("14:11", 50.64, 50.66, 50.58, 50.6),
  bar("14:12", 50.6, 50.61, 50.48, 50.5), // close < 50,55 = menor mínima 14:07–14:11
  bar("14:13", 50.5, 50.52, 50.4, 50.45),
  bar("14:14", 50.45, 50.5, 50.35, 50.42),
  bar("14:15", 50.42, 50.48, 50.38, 50.46), // 5 min 14:15: low 50,35, close 50,46 > 50,20
  bar("14:16", 50.46, 50.52, 50.44, 50.5),
  bar("14:17", 50.5, 50.55, 50.47, 50.53),
  bar("14:18", 50.53, 50.62, 50.52, 50.6), // close > 50,55 = maior máxima 14:13–14:17
];

// T40: EMERGENTE às 10:21 sem confirmação; neutro acima da base até 10:52.
const T40_BARS = (opts = {}) =>
  [
    ...T30_BASE,
    ...neutral("10:22", "10:50", 30.22, 0.03),
    opts.b1051 ?? bar("10:51", 30.22, 30.25, 30.19, 30.22),
    ...neutral("10:52", "10:52", 30.22, 0.03),
  ].filter((b) => !(opts.skip ?? []).includes(nyHM(b.t)));

// T42: EMERGENTE 10:21 (max_emergente 30,32, base 30,08); FALHOU 10:23 por pavio (sem baixa emergente).
const T42_BARS = ({ b1029 = null } = {}) => [
  ...T30_BASE,
  bar("10:22", 30.3, 30.31, 30.05, 30.15),
  bar("10:23", 30.15, 30.16, 30.06, 30.07),
  ...[24, 25, 26, 27, 28].map((m) => bar(`10:${m}`, 30.12, 30.18, 30.06, 30.12)),
  b1029 ?? bar("10:29", 30.12, 30.18, 30.06, 30.12),
  bar("10:30", 30.12, 30.26, 30.11, 30.25), // rompe 30,18, mas 30,25 ≤ max_emergente 30,32 e só 7 min
  bar("10:31", 30.2, 30.24, 30.15, 30.2),
  bar("10:32", 30.2, 30.24, 30.15, 30.2),
  bar("10:33", 30.2, 30.29, 30.19, 30.28), // rompe 30,26; 10 min depois do FALHOU
];

// T45: alta por escada (T31, protegido 40,00); 5 min de 11:20 fecha 39,95.
const T45_BARS = (skip20 = []) => [
  ...T31_BARS(),
  ...[
    bar("11:16", 40.35, 40.34, 40.25, 40.3),
    bar("11:17", 40.3, 40.34, 40.25, 40.3),
    bar("11:18", 40.3, 40.34, 40.25, 40.3),
    bar("11:19", 40.3, 40.34, 40.25, 40.3),
    bar("11:20", 40.3, 40.31, 39.9, 39.95),
  ].filter((_, i) => !skip20.includes(i)),
];

// ---------------------------------------------------------------- testes

describe("T30 lateralização: Emergente-5 × Donchian-20", () => {
  const bars = [
    ...T30_BASE,
    bar("10:22", 30.3, 30.31, 30.15, 30.2),
    bar("10:23", 30.2, 30.21, 30.03, 30.05),
  ];
  const r = run(bars, {
    inst: { E5: {}, D20: { trigger: { kind: "donchian", n: 20 }, shadow: true } },
  });
  it("10:21 close 30,30 → EMERGENTE (E5), base 30,08; nada antes", () => {
    expect(hms(noWin(r.E5)).filter((x) => x < "10:21")).toEqual([]);
    const e = of(at(r.E5, "10:21"), "EMERGENTE");
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ mod: "M2", var: "E5", dir: "alta", base_emergente: 30.08 });
    expect(e[0].max_emergente).toBe(30.32);
    expect(e[0].shadow).toBeUndefined();
  });
  it("Donchian-20 sem evento (precisa > 30,40)", () => {
    expect(r.ev.D20).toEqual([]);
  });
  it("10:23 close 30,05 → FALHOU (sem push)", () => {
    const f = of(at(r.E5, "10:23"), "FALHOU");
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({
      dir: "alta",
      base_emergente: 30.08,
      transicao: "EMERGENTE→SEM_TENDENCIA",
    });
    expect(M2_PUSH_KINDS).not.toContain("FALHOU");
  });
  it("[NE 1] EMERGENTE de baixa no mesmo fechamento do FALHOU de alta: emitido, com caso_nao_especificado", () => {
    const e = of(at(r.E5, "10:23"), "EMERGENTE");
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ dir: "baixa", base_emergente: 30.32 });
    expect(e[0].flags).toContain(FLAG.NE);
    expect(e[0].ne).toMatch(/direção oposta/);
  });
});

describe("T31/T32 escada", () => {
  it("T31: CONFIRMADA (ESCADA) às 11:15, protegido 40,00, sem EMERGENTE prévio", () => {
    const { E5, snaps } = run(T31_BARS());
    expect(hms(noWin(E5))).toEqual(["11:15 CONFIRMADA alta"]);
    expect(of(E5, "CONFIRMADA")[0]).toMatchObject({
      motivo: "ESCADA",
      protegido_depois: 40.0,
      nivel_escada: 40.0,
      nivel_pivo: null,
      transicao: "SEM_TENDENCIA→CONFIRMADA",
    });
    expect(snaps.E5["11:15"]).toMatchObject({ state: "CONFIRMADA", dir: "alta", protegido: 40.0, motivo: "ESCADA", tConf: T("11:15") }); // prettier-ignore
  });
  it("T32: 11:20 sobe o protegido para 40,08; 11:25 (close 40,32 < 40,40) não sobe", () => {
    const { E5, snaps } = run([
      ...T31_BARS(),
      ...quiet5("11:20", { o: 40.35, h: 40.48, l: 40.22, c: 40.45 }),
      ...quiet5("11:25", { o: 40.45, h: 40.55, l: 40.3, c: 40.32 }),
    ]);
    const up = of(E5, "PROTEGIDO_SOBE");
    expect(hms(up)).toEqual(["11:20 PROTEGIDO_SOBE alta"]);
    expect(up[0]).toMatchObject({ protegido_antes: 40.0, protegido_depois: 40.08, motivo_subida: "ESCADA" }); // prettier-ignore
    expect(snaps.E5["11:25"].protegido).toBe(40.08);
    expect(M2_PUSH_KINDS).not.toContain("PROTEGIDO_SOBE");
  });
});

describe("T33/T34/T35 pivô e empate", () => {
  it("T33: CONFIRMADA (PIVO) às 10:20, protegido 60,30, sem escada", () => {
    const { E5 } = run(T33_BARS());
    const c = of(E5, "CONFIRMADA");
    expect(hms(c)).toEqual(["10:20 CONFIRMADA alta"]);
    expect(c[0]).toMatchObject({
      motivo: "PIVO",
      protegido_depois: 60.3,
      nivel_pivo: 60.3,
      nivel_escada: null,
      pivo1: 60.0,
      extremo_entre: 60.8,
    });
  });
  it("T34: mínimas 50,20/50,00/50,00/50,10 → um único pivô, no 2º candle (estado da sessão)", () => {
    const lows = [50.2, 50.0, 50.0, 50.1];
    const bars = [
      ...neutral("09:31", "09:55", 50.3),
      ...lows.flatMap((l, i) => fiveBars(addMin("10:00", 5 * i), { o: l + 0.2, h: l + 0.3, l, c: l + 0.2 })), // prettier-ignore
      ...neutral("10:16", "10:20", 50.3),
    ];
    const { ctx } = run(bars);
    expect(ctx.struct.lowPiv.map((p) => [nyHM(p.t), p.level])).toEqual([["10:05", 50.0]]);
  });
  it("T35: pivô e escada no mesmo fechamento → uma CONFIRMADA, protegido = pivô, nível da escada gravado", () => {
    const rows = [
      ["10:00", { o: 50.4, h: 50.5, l: 50.3, c: 50.4 }],
      ["10:05", { o: 50.4, h: 50.45, l: 50.0, c: 50.3 }],
      ["10:10", { o: 50.3, h: 50.7, l: 50.2, c: 50.5 }],
      ["10:15", { o: 50.5, h: 50.6, l: 50.1, c: 50.4 }],
      ["10:20", { o: 50.4, h: 50.62, l: 50.15, c: 50.55 }],
      ["10:25", { o: 50.55, h: 50.66, l: 50.25, c: 50.6 }],
      ["10:30", { o: 50.6, h: 50.8, l: 50.35, c: 50.75 }],
    ];
    const { E5, snaps } = run([
      ...neutral("09:31", "09:55", 50.4),
      ...rows.flatMap(([hm, c]) => quiet5(hm, c)),
    ]);
    const c = of(E5, "CONFIRMADA");
    expect(hms(c)).toEqual(["10:30 CONFIRMADA alta"]);
    expect(c[0]).toMatchObject({ motivo: "ambos", protegido_depois: 50.1, nivel_pivo: 50.1, nivel_escada: 50.15 }); // prettier-ignore
    expect(snaps.E5["10:30"]).toMatchObject({ protegido: 50.1, pivotLevel: 50.1, escadaLevel: 50.15, motivo: "ambos" }); // prettier-ignore
  });
});

describe("T36/T38 pressão no 1 min", () => {
  const r = run(T36_BARS);
  it("alta confirmada às 14:00 com protegido 50,20", () => {
    expect(r.snaps.E5["14:00"]).toMatchObject({
      state: "CONFIRMADA",
      dir: "alta",
      protegido: 50.2,
    });
  });
  it("T36: 14:12 SOB_PRESSAO (sem push); 14:15 alta intacta; 14:18 SAIU_PRESSAO", () => {
    const main = noWin(r.E5).filter((e) => !e.shadow);
    expect(hms(main)).toEqual([
      "14:00 CONFIRMADA alta",
      "14:12 SOB_PRESSAO alta",
      "14:15 caso_nao_especificado alta", // [NE 7] 14:05/14:10/14:15 formam escada de baixa: não aplicada
      "14:18 SAIU_PRESSAO alta",
    ]);
    expect(of(main, "caso_nao_especificado")[0]).toMatchObject({ dir_oposta: "baixa", motivo_oposto: "ESCADA" }); // prettier-ignore
    expect(of(main, "SOB_PRESSAO")[0]).toMatchObject({ nivel_pressao: 50.55, protegido_depois: 50.2 }); // prettier-ignore
    expect(M2_PUSH_KINDS).not.toContain("SOB_PRESSAO");
    expect(r.snaps.E5["14:15"]).toMatchObject({ state: "CONFIRMADA", pressure: true, protegido: 50.2 }); // prettier-ignore
    expect(r.snaps.E5["14:18"].pressure).toBe(false);
  });
  it("T36: variante de 3 min só no log (sombra, var E5-P3)", () => {
    const p3 = r.E5.filter((e) => e.var === "E5-P3");
    expect(hms(p3)).toEqual(["14:12 SOB_PRESSAO alta", "14:17 SAIU_PRESSAO alta"]);
    expect(p3.every((e) => e.shadow === true)).toBe(true);
  });
  it("T38: rompimento de baixa no 1 min com alta confirmada → SOB_PRESSAO, nunca baixa emergente", () => {
    expect(of(r.E5, "EMERGENTE")).toEqual([]);
    expect(r.snaps.E5["14:12"]).toMatchObject({ state: "CONFIRMADA", dir: "alta" });
  });
});

describe("T39 protegido nunca desce", () => {
  it("novo fundo confirmado mais baixo (60,25) que não invalida → protegido segue 60,30", () => {
    const { E5, snaps } = run([
      ...T33_BARS(),
      ...quiet5("10:25", { o: 60.9, h: 61.0, l: 60.5, c: 60.95 }),
      ...quiet5("10:30", { o: 60.95, h: 60.96, l: 60.25, c: 60.4 }),
      ...quiet5("10:35", { o: 60.4, h: 60.7, l: 60.35, c: 60.6 }),
    ]);
    expect(snaps.E5["10:35"]).toMatchObject({ state: "CONFIRMADA", protegido: 60.3 });
    expect(of(E5, "PROTEGIDO_SOBE")).toEqual([]);
    expect(of(E5, "INVALIDADA")).toEqual([]);
  });
});

describe("T40/T41 expiração e mesmo fechamento", () => {
  it("T40: EMERGENTE 10:21 sem confirmação → EXPIRADA às 10:51 (30 min de relógio)", () => {
    const { E5, snaps } = run(T40_BARS());
    expect(hms(noWin(E5))).toEqual(["10:21 EMERGENTE alta", "10:51 EXPIRADA alta"]);
    expect(of(E5, "EXPIRADA")[0].flags).not.toContain(FLAG.NE);
    expect(snaps.E5["10:51"]).toMatchObject({ state: "SEM_TENDENCIA", lock: { alta: { t: T("10:51"), maxEmerg: 30.32 } } }); // prettier-ignore
  });
  it("[NE 4] sem candle às 10:51 → EXPIRADA no primeiro fechamento depois (10:52), com flag", () => {
    const { E5 } = run(T40_BARS({ skip: ["10:51"] }));
    const x = of(E5, "EXPIRADA");
    expect(hms(x)).toEqual(["10:52 EXPIRADA alta"]);
    expect(x[0]).toMatchObject({ t_limite: T("10:51") });
    expect(x[0].flags).toContain(FLAG.NE);
  });
  it("T41: EXPIRADA e novo rompimento no mesmo fechamento → nenhum EMERGENTE nesse fechamento", () => {
    const { E5 } = run(T40_BARS({ b1051: bar("10:51", 30.22, 30.3, 30.21, 30.28) }));
    expect(hms(noWin(at(E5, "10:51")))).toEqual(["10:51 EXPIRADA alta"]);
  });
});

describe("T42 trava de rearme", () => {
  it("após FALHOU, rompimento ≤ max_emergente antes de 10 min → sem EMERGENTE; aos 10 min → permitido", () => {
    const { E5 } = run(T42_BARS());
    expect(hms(noWin(E5))).toEqual([
      "10:21 EMERGENTE alta",
      "10:23 FALHOU alta",
      "10:33 EMERGENTE alta",
    ]);
    expect(of(E5, "EMERGENTE")[1].flags).not.toContain(FLAG.NE);
  });
  it("rompimento com close > max_emergente anterior antes de 10 min → permitido (NE: definição de max_emergente)", () => {
    const { E5 } = run(T42_BARS({ b1029: bar("10:29", 30.12, 30.36, 30.11, 30.35) }));
    const e = of(E5, "EMERGENTE");
    expect(hms(e)).toEqual(["10:21 EMERGENTE alta", "10:29 EMERGENTE alta"]);
    expect(e[1].flags).toContain(FLAG.NE);
  });
  it("sem trava (rearmLock false, teste contra 'sem trava') → EMERGENTE já às 10:30", () => {
    const cfg = { ...IX_CFG, m2: { ...IX_CFG.m2, rearmLock: false } };
    const { E5 } = run(T42_BARS(), { inst: { E5: { cfg } } });
    expect(hms(of(E5, "EMERGENTE"))).toEqual(["10:21 EMERGENTE alta", "10:30 EMERGENTE alta"]);
  });
  it("[NE 5] trava espelhada na baixa: close < min_emergente anterior ou 10 min", () => {
    const { E5 } = run(mirror(T42_BARS(), 30.2));
    const e = noWin(E5);
    expect(hms(e)).toEqual([
      "10:21 EMERGENTE baixa",
      "10:23 FALHOU baixa",
      "10:33 EMERGENTE baixa",
    ]);
    expect(e[0].base_emergente).toBe(30.32);
    expect(e[2].flags).toContain(FLAG.NE);
  });
});

describe("T43 sombras com estado próprio", () => {
  const bars = [
    ...neutral("09:31", "10:44", 20.0),
    bar("10:45", 20.0, 20.2, 19.99, 20.0),
    ...neutral("10:46", "10:59", 20.0),
    bar("11:00", 20.0, 20.12, 19.95, 20.1),
    ...neutral("11:01", "11:31", 20.0),
    bar("11:32", 20.0, 20.11, 19.93, 20.1),
    bar("11:33", 20.1, 20.1, 19.92, 19.94),
    ...neutral("11:34", "11:40", 20.0),
    bar("11:41", 20.0, 20.09, 19.99, 20.08),
  ];
  const r = run(bars, {
    inst: { E5: {}, D20: { trigger: { kind: "donchian", n: 20 }, shadow: true } },
  });
  it("Emergente-5 travado (EXPIRADA 11:30) não impede EMERGENTE do Donchian-20 às 11:32", () => {
    expect(hms(noWin(r.E5))).toEqual([
      "11:00 EMERGENTE alta",
      "11:30 EXPIRADA alta",
      "11:41 EMERGENTE alta",
    ]);
    const d = of(r.ev.D20, "EMERGENTE");
    expect(hms(d)).toEqual(["11:32 EMERGENTE alta"]);
    expect(d[0]).toMatchObject({ var: "D20", shadow: true, base_emergente: 19.95, janela_n: 20, gatilho: "donchian" }); // prettier-ignore
  });
  it("e vice-versa: Donchian-20 travado (FALHOU 11:33) não impede o Emergente-5 às 11:41", () => {
    expect(hms(noWin(r.ev.D20))).toEqual(["11:32 EMERGENTE alta", "11:33 FALHOU alta"]);
    expect(r.snaps.D20["11:41"].lock.alta).toMatchObject({ t: T("11:33") });
    expect(r.ev.D20.every((e) => e.shadow === true)).toBe(true);
  });
});

describe("T44/T45/T55 5 min incompleto e invalidação", () => {
  it("T44: 5 min de 11:15 incompleto → sem escada/CONFIRMADA; janela_incompleta registrada", () => {
    const { E5, ctx } = run(T31_BARS([1]));
    expect(of(E5, "CONFIRMADA")).toEqual([]);
    const w = at(E5, "11:15").filter((e) => e.kind === "janela_incompleta" && e.regra === "PIVO+ESCADA"); // prettier-ignore
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ motivo_janela: "5min_incompleto", presentes: 4, t5: T("11:15") });
    expect(w[0].flags).toContain(FLAG.WIN);
    expect(ctx.struct.lowPiv.map((p) => p.level)).toEqual([40.0]);
  });
  it("T45: 5 min completo fecha < protegido sem pivôs → INVALIDADA (sem SOB_PRESSAO/baixa no mesmo fechamento)", () => {
    const { E5, snaps } = run(T45_BARS());
    expect(hms(noWin(E5))).toEqual(["11:15 CONFIRMADA alta", "11:20 INVALIDADA alta"]);
    expect(of(E5, "INVALIDADA")[0]).toMatchObject({ protegido_antes: 40.0, protegido_depois: null, close5: 39.95, pendente: false }); // prettier-ignore
    expect(snaps.E5["11:20"]).toMatchObject({ state: "SEM_TENDENCIA", dir: null, protegido: null });
  });
  it("T45: 5 min incompleto fecha < protegido → invalidacao_pendente, sem transição", () => {
    const { E5, snaps } = run(T45_BARS([0]));
    const p = of(E5, "invalidacao_pendente");
    expect(hms(p)).toEqual(["11:20 invalidacao_pendente alta"]);
    expect(p[0].flags).toContain(FLAG.PEND);
    expect(of(E5, "INVALIDADA")).toEqual([]);
    expect(snaps.E5["11:20"]).toMatchObject({ state: "CONFIRMADA", pending: { t: T("11:20"), close: 39.95 } }); // prettier-ignore
  });
  it("T55: próximo 5 min completo fecha > protegido → pendente_descartada; CONFIRMADA mantida", () => {
    const { E5, snaps } = run([
      ...T45_BARS([0]),
      ...quiet5("11:25", { o: 39.95, h: 40.3, l: 39.92, c: 40.2 }),
    ]);
    const d = of(E5, "pendente_descartada");
    expect(hms(d)).toEqual(["11:25 pendente_descartada alta"]);
    expect(d[0].flags).toContain(FLAG.DISC);
    expect(snaps.E5["11:25"]).toMatchObject({
      state: "CONFIRMADA",
      pending: null,
      protegido: 40.0,
    });
  });
  it("resolução: próximo 5 min completo fecha < protegido → INVALIDADA", () => {
    const { E5 } = run([
      ...T45_BARS([0]),
      ...quiet5("11:25", { o: 39.95, h: 40.3, l: 39.92, c: 39.98 }),
    ]);
    const x = of(E5, "INVALIDADA");
    expect(hms(x)).toEqual(["11:25 INVALIDADA alta"]);
    expect(x[0]).toMatchObject({ pendente: true, pendente_t: T("11:20") });
  });
  it("[NE 6] após INVALIDADA, EMERGENTE já no fechamento seguinte (sem trava), com flag", () => {
    const { E5 } = run([...T45_BARS(), bar("11:21", 39.95, 39.96, 39.85, 39.88)]);
    const e = of(E5, "EMERGENTE");
    expect(hms(e)).toEqual(["11:21 EMERGENTE baixa"]);
    expect(e[0].flags).toContain(FLAG.NE);
    expect(e[0].ne).toMatch(/INVALIDADA/);
  });
  it("[NE 3] pendência aberta no fechamento regular → pendente_descartada (NE) e ENCERRADA", () => {
    const { ms, ctx } = run(T45_BARS([0]));
    const out = ms.E5.finish(ctx);
    expect(out.map((e) => e.kind)).toEqual(["pendente_descartada", "ENCERRADA"]);
    expect(out[0].flags).toEqual(expect.arrayContaining([FLAG.DISC, FLAG.NE]));
    expect(ms.E5.snapshot()).toMatchObject({
      state: "SEM_TENDENCIA",
      pending: null,
      protegido: null,
    });
  });
});

describe("T46/T58 paralisação e pivô incompleto", () => {
  it("T46: paralisação entre C2 e C3 → sem escada; retoma com 3 candles consecutivos depois", () => {
    const bars = [
      ...T31_BARS([0]),
      ...quiet5("11:20", { o: 40.35, h: 40.45, l: 40.2, c: 40.4 }),
      ...quiet5("11:25", { o: 40.4, h: 40.5, l: 40.25, c: 40.45 }),
      ...quiet5("11:30", { o: 40.45, h: 40.6, l: 40.3, c: 40.55 }),
    ];
    const { E5 } = run(bars, { halts: [[M("11:11"), M("11:11")]] });
    const c = of(E5, "CONFIRMADA");
    expect(hms(c)).toEqual(["11:30 CONFIRMADA alta"]);
    expect(c[0]).toMatchObject({ motivo: "ESCADA", protegido_depois: 40.2 });
    const w = at(E5, "11:15").find((e) => e.regra === "PIVO+ESCADA");
    expect(w.flags).toEqual(expect.arrayContaining([FLAG.WIN, FLAG.HALT]));
  });
  it("T58: candle t do pivô incompleto → pivô não formado, sem CONFIRMADA às 10:20", () => {
    const { E5, ctx } = run(T33_BARS({ "10:15": [1] }));
    expect(of(E5, "CONFIRMADA")).toEqual([]);
    expect(ctx.struct.lowPiv.map((p) => p.level)).toEqual([60.0]);
  });
  it("T58: paralisação no candle t+1 → pivô não formado", () => {
    const { E5, ctx } = run(T33_BARS({ "10:20": [0] }), { halts: [[M("10:16"), M("10:16")]] });
    expect(of(E5, "CONFIRMADA")).toEqual([]);
    expect(ctx.struct.lowPiv.map((p) => p.level)).toEqual([60.0]);
  });
});

describe("T47/T57 limites da sessão", () => {
  it("T47: rompimento às 15:46 (últimos 15 min) → sem EMERGENTE", () => {
    const { E5 } = run([...neutral("09:31", "15:45", 10), bar("15:46", 10, 10.12, 9.99, 10.1)]);
    expect(noWin(E5)).toEqual([]);
  });
  it("T47: rompimento às 15:45 → EMERGENTE; estados encerram no fechamento regular", () => {
    const { E5, ms, ctx } = run([
      ...neutral("09:31", "15:44", 10),
      bar("15:45", 10, 10.12, 9.99, 10.1),
      ...neutral("15:46", "16:00", 10.08, 0.03),
    ]);
    expect(hms(noWin(E5))).toEqual(["15:45 EMERGENTE alta"]);
    const out = ms.E5.finish(ctx);
    expect(out.map((e) => [e.kind, e.transicao])).toEqual([["ENCERRADA", "EMERGENTE→SEM_TENDENCIA"]]); // prettier-ignore
    expect(ms.E5.snapshot()).toMatchObject({ state: "SEM_TENDENCIA", dir: null, base: null, lock: { alta: null, baixa: null } }); // prettier-ignore
  });
  it("T57: rompimento no minuto 5 → sem EMERGENTE e sem janela_incompleta (não elegível)", () => {
    const { E5 } = run([...neutral("09:31", "09:34", 10), bar("09:35", 10, 10.12, 9.99, 10.1)]);
    expect(E5).toEqual([]);
  });
  it("T57: rompimento no minuto 6 → elegível", () => {
    const { E5 } = run([...neutral("09:31", "09:35", 10), bar("09:36", 10, 10.12, 9.99, 10.1)]);
    expect(hms(E5)).toEqual(["09:36 EMERGENTE alta"]);
    expect(E5[0].min).toBe(6);
  });
  it("janela de 1 min com dado faltante → janela_incompleta com a regra EMERGENTE", () => {
    const bars = neutral("09:31", "09:45", 10).filter((b) => b.t !== T("09:38"));
    const { E5 } = run(bars);
    const w = E5.filter((e) => e.regra === "EMERGENTE");
    expect(hms(w).map((x) => x.slice(0, 5))).toEqual(["09:39", "09:40", "09:41", "09:42", "09:43"]);
    expect(w[0]).toMatchObject({ motivo_janela: "dado_faltante", faltantes: [M("09:38")] });
  });
});

describe("casos não especificados", () => {
  it("[NE 2] EMERGENTE de alta ativo e escada de baixa → CONFIRMADA de baixa com flag", () => {
    const bars = [
      ...neutral("09:31", "10:00", 30.0),
      bar("10:01", 30.0, 30.05, 29.5, 30.0),
      ...neutral("10:02", "10:05", 30.0),
      bar("10:06", 30.0, 30.2, 29.99, 30.15),
      ...neutral("10:07", "10:10", 30.1),
      ...quiet5("10:15", { o: 30.1, h: 30.15, l: 29.9, c: 29.95 }),
      ...quiet5("10:20", { o: 29.95, h: 30.05, l: 29.8, c: 29.85 }),
    ];
    const { E5, snaps } = run(bars);
    expect(snaps.E5["10:19"]).toMatchObject({ state: "EMERGENTE", dir: "alta", base: 29.5 });
    const c = of(E5, "CONFIRMADA");
    expect(hms(c)).toEqual(["10:20 CONFIRMADA baixa"]);
    expect(c[0]).toMatchObject({ motivo: "ESCADA", protegido_depois: 30.2, transicao: "EMERGENTE→CONFIRMADA" }); // prettier-ignore
    expect(c[0].emergente_encerrado).toMatchObject({ dir: "alta", base: 29.5, t: T("10:06") });
    expect(c[0].flags).toContain(FLAG.NE);
  });
  it("[NE 7] alta confirmada e escada de baixa acima do protegido → ignorada, registrada como caso_nao_especificado", () => {
    const { E5, snaps } = run([
      ...T31_BARS(),
      ...quiet5("11:20", { o: 40.35, h: 40.38, l: 40.25, c: 40.3 }),
      ...quiet5("11:25", { o: 40.3, h: 40.33, l: 40.18, c: 40.2 }),
      ...quiet5("11:30", { o: 40.2, h: 40.28, l: 40.1, c: 40.12 }),
    ]);
    expect(hms(of(E5, "CONFIRMADA"))).toEqual(["11:15 CONFIRMADA alta"]);
    const ne = of(E5, "caso_nao_especificado");
    expect(hms(ne)).toEqual(["11:30 caso_nao_especificado alta"]);
    expect(ne[0]).toMatchObject({ regra: "CONFIRMADA", dir_oposta: "baixa" });
    expect(snaps.E5["11:30"]).toMatchObject({ state: "CONFIRMADA", dir: "alta", protegido: 40.0 });
  });
});

describe("contexto e contrato", () => {
  it("minutos desde o último avanço e rótulo [HIPÓTESE] 'sem avanço há X min' após 45 min", () => {
    const { snaps } = run([...T31_BARS(), ...neutral("11:16", "12:00", 40.35, 0.03)]);
    expect(snaps.E5["11:59"]).toMatchObject({ lastAdvanceT: T("11:15"), minSinceAdvance: 44, semAvanco: null }); // prettier-ignore
    expect(snaps.E5["12:00"]).toMatchObject({ minSinceAdvance: 45, semAvanco: "sem avanço há 45 min" }); // prettier-ignore
  });
  it("instância em sombra marca todo evento com shadow: true", () => {
    const { E5 } = run(T40_BARS(), { inst: { E5: { id: "E5-S45", search: 45, shadow: true } } });
    expect(E5.length).toBeGreaterThan(0);
    expect(E5.every((e) => e.shadow === true && e.var === "E5-S45")).toBe(true);
  });
  it("ATR 1 min e 5 min congelados no evento", () => {
    const { E5 } = run(T33_BARS());
    const c = of(E5, "CONFIRMADA")[0];
    expect(typeof c.atr1m).toBe("number");
    expect(typeof c.atr5m).toBe("number");
  });
  it("step1 exige invalidatedNow explícito", () => {
    const cyc = createCycle(SES);
    const { ctx } = cyc.next(bar("09:31", 10, 10.1, 9.9, 10));
    const m = createM2();
    m.step5(ctx);
    expect(() => m.step1(ctx, {})).toThrow(/invalidatedNow/);
  });
});
