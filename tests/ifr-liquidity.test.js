import { describe, expect, it } from "vitest";
import {
  dayCurve,
  liqDay,
  liqPass,
  liqRank,
  liqRead,
  liqTip,
  normalVol,
  pastCurves,
  usdTxt,
} from "../assets/ifr-liquidity.js";
import { ifrActive, ifrPass, normIfrF, setRng } from "../assets/ifr-filter.js";
import { sessionInfo } from "../assets/sessions.js";

const G = -5 * 3600;
const at = (d, h, m = 0) => Date.parse(`${d}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00-05:00`); // prettier-ignore
const DAY = "2026-12-30";
/** Histórico diário: 25 pregões até `last`, 78 mil ações/dia (meio pregão = 40 mil). */
function histOf(last = "2026-12-29", vol = 78_000) {
  const dates = [];
  for (let d = Date.parse(last); dates.length < 25; d -= 86400_000) {
    const iso = new Date(d).toISOString().slice(0, 10);
    if (sessionInfo(iso).open) dates.unshift(iso);
  }
  return { dates, vol: dates.map((d) => (sessionInfo(d).early ? 40_000 : vol)), close: dates.map(() => 100) }; // prettier-ignore
}
/** Barras de 5 min com 1.000 ações cada nos dias dados; `edit(dia, k, v)` altera o volume. */
function barsOf(days, edit = (_, __, v) => v) {
  const s = { t: [], v: [], s: [], g: G };
  for (const d of days)
    for (let k = 0; k < 78; k++) {
      s.t.push(at(d, 9, 30) / 1000 + k * 300);
      s.v.push(edit(d, k, 1000));
      s.s.push("reg");
    }
  return s;
}
const DAYS = ["2026-12-23", "2026-12-28", "2026-12-29", DAY];
const quote = (o = {}) => ({ p: 100, dh: 101, dl: 99, v: 39_000, t: at(DAY, 12, 44) / 1000, ...o });
const read = (o = {}) => liqRead({ sym: "AAA", q: quote(), hist: histOf(), s5: barsOf(DAYS), at: at(DAY, 12, 45), ...o }); // prettier-ignore

describe("Liquidez de hoje", () => {
  it("giro = volume oficial × preço médio; metade do pregão com metade do volume = 1x o normal", () => {
    const l = read();
    expect(l).toMatchObject({ usd: 3_900_000, x: 1, today: true, day: DAY, key: "lo" });
    expect(read({ q: quote({ v: 19_500 }) }).x).toBe(0.5);
  });
  it("barra falsa de hoje (acumulado do dia numa barra) não muda nada: 30/12/2026, NVDA 379 mi × 112 mi", () => {
    const fake = barsOf(DAYS, (d, k, v) => (d === DAY && k % 20 === 5 ? 90_000 : v));
    expect(read({ s5: fake })).toEqual(read());
  });
  it("barra falsa em dia passado é tirada pela conferência com o volume diário; dia que não confere sai", () => {
    const fake = barsOf(DAYS, (d, k, v) => (d === "2026-12-29" && k === 40 ? 41_000 : v));
    expect(read({ s5: fake }).x).toBe(1);
    expect(dayCurve([570, 575, 580, 585, 590], [1, 1, 1, 1, 1], 100)).toBeNull();
    // barra grande de verdade (soma confere) fica
    const c = dayCurve([570, 575, 580, 585, 590], [1, 1, 50, 1, 1], 54);
    expect(c.at(-1)).toBeCloseTo(1, 6);
    expect(c[15] - c[10]).toBeCloseTo(50 / 54, 6);
  });
  it("acumulado gravado no meio do dia sai mesmo quando a soma do dia não passa do oficial (AIG, 28/12/2026)", () => {
    // oficial 120 mil; barras normais somam 78 mil (o resto é leilão); a falsa das 12h45 = acumulado de 39 mil
    const hist = histOf("2026-12-29", 120_000);
    const clean = barsOf(DAYS);
    const fake = barsOf(DAYS, (d, k, v) => (d !== DAY && k === 39 ? 39_500 : v));
    const o = { hist, at: at(DAY, 13), q: quote({ v: 42_000, t: at(DAY, 13) / 1000 }) };
    expect(read({ ...o, s5: clean }).x).toBe(1);
    expect(read({ ...o, s5: fake }).x).toBe(1);
  });
  it("abertura: preço já é de hoje e o volume ainda é o da véspera = sem leitura", () => {
    const t = at(DAY, 9, 30) / 1000 + 4;
    const o = { at: t * 1000, q: quote({ v: 78_100, t, st: t }) };
    expect(read(o)).toBeNull();
    expect(read({ ...o, q: quote({ v: 160_000, t, st: t }) })).toBeNull(); // dobro da véspera em 1 min não existe
    expect(read({ ...o, hist: null })).toBeNull(); // sem histórico não dá para conferir: espera 10 min
    expect(read({ ...o, q: quote({ v: 900, t, st: t }) })).toMatchObject({ today: true, x: null });
    expect(
      read({ at: at(DAY, 15), q: quote({ v: 78_100, t: at(DAY, 15) / 1000 }) }).x,
    ).toBeGreaterThan(1); // à tarde é volume de verdade
  });
  it("sem histórico e sem curva, o nível usa o ritmo por tempo de pregão", () => {
    const l = read({ hist: null, s5: null, at: at(DAY, 11), q: quote({ v: 3e6, t: at(DAY, 11) / 1000 }) }); // prettier-ignore
    expect(l.usd).toBe(3e8);
    expect(l.key).toBe("vh"); // 300 mi em 90 min = 1,3 bi no dia
  });
  it("meio pregão (24/12) e o próprio dia ficam fora do normal e da curva", () => {
    expect(normalVol(histOf(), DAY)).toBe(78_000);
    const s5 = barsOf(["2026-12-24", ...DAYS]);
    expect(pastCurves(s5, histOf(), DAY)).toHaveLength(3);
    const h = histOf(DAY);
    h.vol[h.vol.length - 1] = 9e9;
    expect(normalVol(h, DAY)).toBe(78_000);
  });
  it("primeiros 15 min e histórico curto: mostra o giro, sem comparação", () => {
    expect(read({ at: at(DAY, 9, 40), q: quote({ t: at(DAY, 9, 40) / 1000 }) })).toMatchObject({ x: null, today: true }); // prettier-ignore
    const l = read({ hist: null });
    expect(l.x).toBeNull();
    expect(l.usd).toBe(3_900_000);
    expect(liqTip(l)).toMatch(/Sem comparação/);
  });
  it("cotação ainda de ontem depois da abertura = sem leitura (nunca volume da véspera como de hoje)", () => {
    expect(read({ at: at(DAY, 9, 31), q: quote({ t: at("2026-12-29", 16) / 1000 }) })).toBeNull();
    expect(read({ q: quote({ v: null }) })).toBeNull();
    expect(read({ q: null })).toBeNull();
    expect(read({ at: undefined })).toBeNull();
  });
  it("pós = pregão de hoje inteiro; pré, noite e fim de semana = último pregão com a data", () => {
    expect(read({ at: at(DAY, 17), q: quote({ v: 78_000, t: at(DAY, 16) / 1000 }) })).toMatchObject({ x: 1, today: true, min: 960 }); // prettier-ignore
    // no pré a cotação pode trazer outro volume: vale o diário oficial da véspera
    const pre = read({ at: at(DAY, 7), q: quote({ v: 5, t: at("2026-12-29", 16) / 1000 }) });
    expect(pre).toMatchObject({ day: "2026-12-29", today: false, usd: 7_800_000, x: 1 });
    expect(liqTip(pre, 2)).toMatch(/^2º mais líquido desta lista\. Giro de US\$ 7[.,]8 mi no último pregão \(29\/12\)/); // prettier-ignore
    expect(liqDay(at("2027-01-02", 12)).day).toBe("2026-12-31"); // sábado depois do feriado
    expect(liqDay(at("2027-01-01", 12))).toMatchObject({ day: "2026-12-31", today: false });
  });
  it("modo fora do pregão: usa o preço e a hora do último regular (regP/regT)", () => {
    const q = quote({ p: 200, t: at(DAY, 18) / 1000, regP: 100, regT: at(DAY, 16) / 1000 });
    expect(read({ at: at(DAY, 18), q }).usd).toBe(3_900_000);
  });
  it("nível pelo ritmo do dia: cedo não rebaixa o ativo muito líquido", () => {
    const hist = histOf("2026-12-29", 78e6);
    const s5 = barsOf(DAYS, () => 1e6);
    const q = quote({ v: 5e6, t: at(DAY, 9, 55) / 1000 });
    const l = read({ hist, s5, q, at: at(DAY, 9, 55) });
    expect(l.usd).toBe(5e8);
    expect(l.key).toBe("vh"); // 500 mi em 25 min = 7,8 bi no dia
  });
  it("só ações e ETFs dos EUA", () => {
    for (const sym of ["^GSPC", "ES=F", "BTC-USD", "PETR4.SA"]) expect(read({ sym })).toBeNull();
    expect(read({ sym: "BRK-B" })).not.toBeNull();
  });
  it("posição pelo giro, só no pregão mais recente", () => {
    const l = (usd, day = DAY) => ({ usd, day });
    const rows = [{ sym: "A", liq: l(1) }, { sym: "B", liq: l(9) }, { sym: "C", liq: null }, { sym: "D", liq: l(99, "2026-12-29") }]; // prettier-ignore
    expect([...liqRank(rows)]).toEqual([["B", 1], ["A", 2]]); // prettier-ignore
  });
  it("filtros: tamanhos somam, volume acima do normal vale junto, faixa em US$ milhões", () => {
    const r = (key, x, pos = 1, usd = 5e6) => ({ sym: "A", liq: { key, x, usd }, liqPos: pos });
    expect(liqPass(r("hi", 0.8), ["vh", "hi"])).toBe(true);
    expect(liqPass(r("hi", 0.8), ["hi", "hot"])).toBe(false);
    expect(liqPass(r("lo", 1.2), ["hot"])).toBe(true);
    expect(liqPass(r("hi", 1, 11), ["top"])).toBe(false);
    expect(liqPass({ sym: "A", liq: null }, ["lo"])).toBe(false);
    const f = setRng(normIfrF({ liq: ["hi"] }), "liq", 0, "4");
    expect(ifrActive(f)).toBe(2);
    expect(ifrPass(r("hi", 1), f)).toBe(true);
    expect(ifrPass(r("hi", 1, 1, 3e6), f)).toBe(false);
    expect(ifrPass({ sym: "A", liq: null }, setRng(normIfrF({}), "liq", 0, "4"))).toBe(false);
    expect(normIfrF({}).liq).toEqual([]);
  });
  it("texto do giro", () => {
    const t = (x) => usdTxt(x).replace(",", ".");
    expect([14.94e9, 999.7e6, 320.4e6, 9.96e6, 4.21e6, 850_000].map(t)).toEqual(["14.9 bi", "1.0 bi", "320 mi", "10 mi", "4.2 mi", "850 mil"]); // prettier-ignore
  });
});
