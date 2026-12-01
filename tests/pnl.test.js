import { describe, expect, it } from "vitest";
import {
  PNL_V,
  dayList,
  dayStatus,
  equityOf,
  longRun,
  pnlCfg,
  prevPhoto,
  updateDay,
} from "../assets/pnl.js";

const cfg = { targetPct: 0.01, lossPct: 0.005 };
const eqOf = (total, cash, dayPL = 0) => equityOf({ total, dayPL }, cash);
const daily = [
  { day: "2026-11-27", summary: { offshore: { totalUsd: 9800 } } },
  { day: "2026-11-30", summary: { offshore: { totalUsd: 10000 } } },
  { day: "2026-12-01", summary: { offshore: { totalUsd: 10500 } } }, // foto de hoje à noite: não serve de base
];

describe("P&L do dia = patrimônio agora − foto do BTG do dia anterior", () => {
  it("patrimônio = posições a preço ao vivo + caixa", () => {
    expect(eqOf(8000, 2000)).toMatchObject({ now: 10000, cash: 2000, invested: 8000 });
    expect(equityOf(null, 10)).toBeNull();
  });
  it("base = última foto ANTES de hoje", () => {
    expect(prevPhoto(daily, "2026-12-01")).toEqual({ usd: 10000, day: "2026-11-30" });
    expect(prevPhoto([], "2026-12-01")).toBeNull();
  });
  it("valoriza e desvaloriza com os ativos; meta e limite pelo mesmo número", () => {
    const ph = prevPhoto(daily, "2026-12-01");
    let r = updateDay(null, eqOf(7950, 2000), cfg, 1, ph); // −50 = −0,5%
    expect(r.start).toBe(10000);
    expect(dayStatus(r).pnl).toBeCloseTo(-50);
    expect(r.lossAt).toBe(1);
    r = updateDay(null, eqOf(7980, 2000), cfg, 1, ph); // −20: não bate o limite
    expect(r.lossAt).toBeUndefined();
    r = updateDay(r, eqOf(8100, 2000), cfg, 2, ph); // +100 = +1%
    expect(dayStatus(r).state).toBe("meta");
    expect(r.hitAt).toBe(2);
    expect(r.lo).toBeCloseTo(-20);
  });
  it("aporte não conta como lucro; base digitada vence a foto", () => {
    const ph = prevPhoto(daily, "2026-12-01");
    const r = updateDay({ v: PNL_V, flow: 500 }, eqOf(8500, 2000), cfg, 1, ph);
    expect(dayStatus(r).pnl).toBeCloseTo(0);
    const m = updateDay({ v: PNL_V, baseMan: 9000 }, eqOf(7000, 2000), cfg, 1, ph);
    expect(m.start).toBe(9000);
    expect(dayStatus(m).baseFrom).toBe("digitada");
  });
  it("sem foto usa a 1ª leitura; foto que chega depois refaz o dia", () => {
    let r = updateDay(null, eqOf(8000, 1000), cfg, 1, null); // base provisória 9000
    r = updateDay(r, eqOf(7900, 1000), cfg, 2, null); // −100 sobre 9000: limite
    expect(r.lossAt).toBe(2);
    r = updateDay(r, eqOf(7900, 1000), cfg, 3, { usd: 8900, day: "2026-11-30" }); // foto: base 8900, P&L 0
    expect(r.lossAt).toBeUndefined();
    expect(dayStatus(r).pnl).toBeCloseTo(0);
  });
  it("registro da regra antiga é recalculado, mantendo a meta escolhida", () => {
    const old = { start: 1, last: 2, lossAt: 9, targetPct: 0.02, lossPct: 0.01, carry: 500 };
    const r = updateDay(old, eqOf(8000, 2000), cfg, 1, { usd: 10000, day: "2026-11-30" });
    expect(r.lossAt).toBeUndefined();
    expect(r.targetPct).toBe(0.02);
    expect(r.carry).toBeUndefined();
  });
  it("configuração inválida volta ao padrão", () => {
    expect(pnlCfg({ targetPct: "x", lossPct: -1 })).toEqual({ targetPct: 0.005, lossPct: 0.005, lossOn: true }); // prettier-ignore
  });
  it("limite de perda desligado: não marca, não vira PARE e não conta no placar", () => {
    const ph = { usd: 10000, day: "2026-11-30" };
    const r = updateDay(null, eqOf(7000, 2000), { ...cfg, lossOn: false }, 1, ph); // −10%
    expect(r.lossAt).toBeUndefined();
    expect(dayStatus(r).state).toBe("operando");
    expect(dayStatus(r).lossOn).toBe(false);
    const on = updateDay(r, eqOf(7000, 2000), cfg, 2, ph); // religou: volta a valer
    expect(on.lossAt).toBe(2);
    expect(longRun(dayList({ "2026-12-01": { ...on, lossOn: false } })).lossRate).toBe(0);
  });
  it("placar de longo prazo compõe os dias e conta metas", () => {
    const d = (start, last, extra) => ({
      start,
      last,
      flow: 0,
      targetPct: 0.01,
      lossPct: 0.01,
      ...extra,
    });
    const store = { cfg: {}, "2026-12-01": d(100, 101, { hitAt: 1 }), "2026-12-02": d(101, 99.99, { lossAt: 2 }), "2026-12-03": d(99.99, 100.99, { hitAt: 3 }) }; // prettier-ignore
    const L = longRun(dayList(store));
    expect(L.days).toBe(3);
    expect(L.hitRate).toBeCloseTo(2 / 3);
    expect(L.growth).toBeCloseTo(1.01 * (99.99 / 101) * (100.99 / 99.99) - 1);
    expect(L.streak).toBe(1);
    expect(L.months[0]).toMatchObject({ month: "2026-12", days: 3, hits: 2, losses: 1 });
  });
});
