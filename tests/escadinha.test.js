import { describe, expect, it } from "vitest";
import { ESC_CFG, escAlerts, escOnRule, escPushAlerts, escRead, escSesKey, escSyms, escTrack } from "../assets/escadinha.js"; // prettier-ignore
import { placeNew } from "../assets/data-grid.js";
import { ifrPass, normIfrF } from "../assets/ifr-filter.js";

// pregão de terça 15/12/2026: 9h30 NY = 14:30 UTC
const T0 = Date.UTC(2026, 11, 15, 14, 30) / 1000;
/** Série de 5 min: `n` barras a partir de T0, preço por função do índice. */
const ser = (n, px) => {
  const t = [];
  const c = [];
  for (let i = 0; i < n; i++) {
    t.push(T0 + i * 300);
    c.push(px(i));
  }
  return { t, c };
};

describe("escadinha", () => {
  it("regra: ≥ 7 janelas e 5 min a 1 h para cima", () => {
    const up = { m1: 1, m5: 1, m15: 1, m30: 1, h1: 1, h2: 1, h3: 1 };
    expect(escOnRule({ stars: 7, up })).toBe(true);
    expect(escOnRule({ stars: 7, up: { ...up, m30: false } })).toBe(false);
    expect(escOnRule({ stars: 6, up })).toBe(false);
    expect(ESC_CFG.offMax).toBe(4);
  });

  it("liga quando a subida começa e avisa uma vez, na barra em que ligou", () => {
    // 60 barras caindo e depois 20 subindo em degraus
    const s = ser(80, (i) => (i < 60 ? 100 - i * 0.1 : 94 + (i - 60) * 0.3));
    const tr = escTrack(s, T0 + 80 * 300 + 30);
    const born = tr.filter((x) => x.born);
    expect(born.length).toBe(1);
    expect(tr.at(-1).on).toBe(true);
    // aviso só nasce nas 2 últimas barras: depois disso, nada
    expect(escAlerts("SOXL", s, T0 + 80 * 300 + 30)).toEqual([]);
    const at = born[0].end + 30;
    const a = escAlerts("SOXL", s, at, 25.1);
    expect(a.length).toBe(1);
    expect(a[0].key).toBe(`esc|SOXL|${escSesKey(born[0].end)}`);
    expect(a[0].key).toMatch(/2026-12-15\|open$/);
    expect(a[0].body).toMatch(/não foi aprovada como sinal de compra/);
    expect(a[0].body).toMatch(/US\$ 25\.10/);
  });

  it("série só caindo: nunca liga", () => {
    const s = ser(80, (i) => 100 - i * 0.1);
    expect(escTrack(s, T0 + 80 * 300).some((x) => x.on)).toBe(false);
    expect(escRead(s, T0 + 80 * 300).on).toBe(false);
  });

  it("histerese: recuo leve mantém; queda forte desliga", () => {
    const rise = (i) => 90 + i * 0.3;
    const s1 = ser(70, (i) => (i < 68 ? rise(i) : rise(67) - 0.05 * (i - 67)));
    expect(escTrack(s1, T0 + 70 * 300).at(-1).on).toBe(true);
    const s2 = ser(76, (i) => (i < 64 ? rise(i) : rise(63) - 1.5 * (i - 63)));
    expect(escTrack(s2, T0 + 76 * 300).at(-1).on).toBe(false);
  });

  it("leitura da tabela: desatualizada (> 20 min) não liga; preço ao vivo entra nas estrelas", () => {
    const s = ser(80, (i) => 90 + i * 0.3);
    expect(escRead(s, T0 + 80 * 300 + 10).on).toBe(true);
    expect(escRead(s, T0 + 80 * 300 + 3600).on).toBe(false);
    const r = escRead(s, T0 + 80 * 300 + 10, { px: 50, at: (T0 + 80 * 300 + 5) * 1000 });
    expect(r.live).toBe(0);
  });

  it("ativos: carteira + listas, sem B3/índice; desligado = nada", () => {
    const lists = [{ syms: ["soxl", "PETR4.SA", "^VIX"] }, { syms: ["TQQQ", "SOXL"] }];
    expect(escSyms({}, ["NVDA"], lists)).toEqual(["NVDA", "SOXL", "TQQQ"]);
    expect(escSyms({ escAlert: false }, ["NVDA"], lists)).toEqual([]);
  });

  it("push: não repete o já enviado e usa a tag do app", () => {
    const s = ser(80, (i) => (i < 60 ? 100 - i * 0.1 : 94 + (i - 60) * 0.3));
    const end = escTrack(s, T0 + 80 * 300).find((x) => x.born).end;
    const args = { prefs: {}, held: ["SOXL"], series: { SOXL: s }, quotes: { SOXL: { p: 25 } }, nowS: end + 20, regular: true }; // prettier-ignore
    const a = escPushAlerts(args);
    expect(a.length).toBe(1);
    expect(a[0].tag).toBe("esc-SOXL");
    expect(escPushAlerts({ ...args, sent: new Set([a[0].key]) })).toEqual([]);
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

describe("selo coerente (QA 15/12)", () => {
  it("ligada: estrelas da barra fechada; preço de agora caindo vai para `live`", () => {
    const s = ser(80, (i) => 90 + i * 0.3);
    const r = escRead(s, T0 + 80 * 300 + 10, { px: 50, at: T0 + 80 * 300 + 5 });
    expect(r.on).toBe(true);
    expect(r.stars).toBeGreaterThanOrEqual(7);
    expect(r.live).toBe(0);
  });
});
