import { describe, expect, it } from "vitest";
import { dayList, dayStatus, equityOf, longRun, pnlCfg, updateDay } from "../assets/pnl.js";

const val = (total, dayPL) => ({ total, dayPL });

describe("P&L com meta diária", () => {
  it("patrimônio = posições + caixa; abertura = posições no fechamento anterior + caixa", () => {
    expect(equityOf(val(9000, 100), 1000)).toMatchObject({ now: 10000, open: 9900, cash: 1000 });
    expect(equityOf(null, 10)).toBeNull();
  });
  it("abertura fica congelada na 1ª leitura e a meta dispara uma vez", () => {
    const cfg = { targetPct: 0.01, lossPct: 0.005 };
    let r = updateDay(null, { now: 10000, open: 10000 }, cfg, 1);
    expect(r.start).toBe(10000);
    r = updateDay(r, { now: 10120, open: 10050 }, cfg, 2); // lucro realizado mudou a "abertura" calculada: ignora
    expect(r.start).toBe(10000);
    expect(r.hitAt).toBe(2);
    r = updateDay(r, { now: 10050, open: 0 }, cfg, 3);
    expect(r.hitAt).toBe(2);
    const st = dayStatus(r);
    expect(st.state).toBe("meta");
    expect(st.giveBack).toBeCloseTo(50);
  });
  it("limite de perda e aporte não contam como resultado", () => {
    const cfg = { targetPct: 0.01, lossPct: 0.005 };
    let r = updateDay({ start: 10000, flow: 500 }, { now: 10450, open: 0 }, cfg, 5);
    expect(dayStatus(r).pnl).toBeCloseTo(-50);
    expect(r.lossAt).toBe(5);
    expect(dayStatus(r).state).toBe("perda");
  });
  it("configuração inválida volta ao padrão", () => {
    expect(pnlCfg({ targetPct: "x", lossPct: -1 })).toEqual({ targetPct: 0.005, lossPct: 0.005 });
  });
  it("placar de longo prazo compõe os dias e conta metas", () => {
    const store = {
      cfg: {},
      "2026-12-01": { start: 100, last: 101, flow: 0, targetPct: 0.01, lossPct: 0.01, hitAt: 1 },
      "2026-12-02": { start: 101, last: 99.99, flow: 0, targetPct: 0.01, lossPct: 0.01, lossAt: 2 },
      "2026-12-03": {
        start: 99.99,
        last: 100.99,
        flow: 0,
        targetPct: 0.01,
        lossPct: 0.01,
        hitAt: 3,
      },
    };
    const L = longRun(dayList(store));
    expect(L.days).toBe(3);
    expect(L.hitRate).toBeCloseTo(2 / 3);
    expect(L.growth).toBeCloseTo(1.01 * (99.99 / 101) * (100.99 / 99.99) - 1);
    expect(L.streak).toBe(1);
    expect(L.mdd).toBeLessThan(0);
    expect(L.months[0]).toMatchObject({ month: "2026-12", days: 3, hits: 2, losses: 1 });
  });
});
