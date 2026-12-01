import { describe, expect, it } from "vitest";
import {
  dayList,
  dayStatus,
  equityOf,
  longRun,
  pnlCfg,
  realizedBetween,
  updateDay,
} from "../assets/pnl.js";

// avaliação mínima: linhas com qty, avg, price e dayPL (dayPL = qty × (preço − fechamento anterior ou PM))
const row = (sym, qty, avg, price, prev = avg) => ({
  sym,
  qty,
  avg,
  price,
  dayPL: qty * (price - prev),
});
const val = (rows) => ({ total: rows.reduce((a, r) => a + r.qty * r.price, 0), rows });
const cfg = { targetPct: 0.01, lossPct: 0.005 };

describe("P&L do dia pelo preço médio (day trade)", () => {
  it("aberto = quantidade × (preço − PM); base = posições + caixa", () => {
    const eq = equityOf(val([row("SOXL", 100, 40, 41)]), 6000);
    expect(eq.now).toBe(10100);
    expect(eq.open).toBeCloseTo(100);
    expect(eq.pos.SOXL).toEqual([100, 40, 41, 40]);
    expect(equityOf(null, 10)).toBeNull();
  });
  it("realizado na venda: quantidade que saiu × (preço − PM), comprado e vendido", () => {
    expect(realizedBetween({ A: [100, 40, 41] }, { A: [40, 40, 42] })).toBeCloseTo(60 * 2);
    expect(realizedBetween({ A: [100, 40, 41] }, {})).toBeCloseTo(100);
    expect(realizedBetween({ S: [-50, 20, 19] }, {})).toBeCloseTo(50); // vendido a 20, recomprou a 19
    expect(realizedBetween({ A: [10, 5, 6] }, { A: [20, 5.5, 6] })).toBe(0); // só comprou mais
  });
  it("giro no dia: compra, venda parcial e zeragem somam realizado + aberto", () => {
    let r = updateDay(null, equityOf(val([]), 10000), cfg, 1); // começa só com caixa
    expect(r.start).toBe(10000);
    r = updateDay(r, equityOf(val([row("SOXL", 100, 40, 40)]), 6000), cfg, 2); // comprou 100 a 40
    r = updateDay(r, equityOf(val([row("SOXL", 50, 40, 41)]), 8050), cfg, 3); // vendeu 50 a 41
    expect(dayStatus(r).realized).toBeCloseTo(50);
    expect(dayStatus(r).open).toBeCloseTo(50);
    r = updateDay(r, equityOf(val([]), 10100), cfg, 4); // zerou a 41
    const st = dayStatus(r);
    expect(st.pnl).toBeCloseTo(100);
    expect(st.state).toBe("meta");
    expect(r.hitAt).toBe(3);
  });
  it("posição de ontem não conta o lucro antigo: só o que andou desde o fechamento anterior", () => {
    // comprada a 30, fechou ontem a 40, agora 41
    let r = updateDay(null, equityOf(val([row("QQQ", 10, 30, 41, 40)]), 0), cfg, 1);
    expect(r.carry).toBeCloseTo(100);
    expect(dayStatus(r).pnl).toBeCloseTo(10);
    r = updateDay(r, equityOf(val([]), 420, { QQQ: 42 }), cfg, 2); // vendeu tudo a 42 (cotação ao vivo)
    expect(dayStatus(r).pnl).toBeCloseTo(20); // 10 × (42 − 40)
  });
  it("realizado informado vence o automático; limite de perda", () => {
    let r = updateDay(null, equityOf(val([row("A", 100, 10, 9.4)]), 9000), cfg, 5);
    expect(r.lossAt).toBe(5);
    expect(dayStatus(r).state).toBe("perda");
    expect(dayStatus({ ...r, realMan: 200 }).realized).toBe(200);
  });
  it("configuração inválida volta ao padrão", () => {
    expect(pnlCfg({ targetPct: "x", lossPct: -1 })).toEqual({ targetPct: 0.005, lossPct: 0.005 });
  });
  it("placar de longo prazo compõe os dias e conta metas", () => {
    const d = (start, pnl, extra) => ({ start, open: pnl, carry: 0, realAuto: 0, targetPct: 0.01, lossPct: 0.01, ...extra }); // prettier-ignore
    const store = { cfg: {}, "2026-12-01": d(100, 1, { hitAt: 1 }), "2026-12-02": d(101, -1.01, { lossAt: 2 }), "2026-12-03": d(99.99, 1, { hitAt: 3 }) }; // prettier-ignore
    const L = longRun(dayList(store));
    expect(L.days).toBe(3);
    expect(L.hitRate).toBeCloseTo(2 / 3);
    expect(L.growth).toBeCloseTo(1.01 * 0.99 * (100.99 / 99.99) - 1);
    expect(L.streak).toBe(1);
    expect(L.mdd).toBeLessThan(0);
    expect(L.months[0]).toMatchObject({ month: "2026-12", days: 3, hits: 2, losses: 1 });
  });
});
