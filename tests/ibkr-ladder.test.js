import { describe, expect, it } from "vitest";
import {
  armedHit,
  planLadder,
  PRESETS,
  queueRow,
  rungQty,
  tick,
  toInstruction,
  triggerPrice,
} from "../assets/ibkr-ladder.js";

// posição sintética: 100 ações, médio 50, agora 60 (lucro de US$ 1.000)
const pos = { sym: "XYZ", qty: 100, avg: 50, price: 60 };

describe("triggerPrice", () => {
  it("cada tipo de gatilho", () => {
    expect(triggerPrice({ trig: "pct_avg", v: -20 }, pos)).toBe(40);
    expect(triggerPrice({ trig: "pct_now", v: -10 }, pos)).toBe(54);
    expect(triggerPrice({ trig: "usd_avg", v: 10 }, pos)).toBe(60);
    expect(triggerPrice({ trig: "usd_now", v: 5 }, pos)).toBe(65);
    expect(triggerPrice({ trig: "price", v: 70.123 }, pos)).toBe(70.12);
    // lucro total de US$ 500 em 100 ações = médio + 5
    expect(triggerPrice({ trig: "pnl_usd", v: 500 }, pos)).toBe(55);
  });
  it("sem dado não inventa preço", () => {
    expect(triggerPrice({ trig: "pct_avg", v: -20 }, { ...pos, avg: null })).toBeNull();
    expect(triggerPrice({ trig: "pct_now", v: -200 }, pos)).toBeNull();
    expect(triggerPrice({ trig: "pnl_usd", v: 500 }, { ...pos, qty: 0 })).toBeNull();
  });
  it("passo de preço abaixo de US$ 1", () => {
    expect(tick(0.123456)).toBe(0.1235);
    expect(tick(12.345)).toBe(12.35);
  });
});

describe("rungQty", () => {
  it("% da posição, ações e US$", () => {
    expect(rungQty({ size: "pct", s: 33 }, pos)).toBe(33);
    expect(rungQty({ size: "qty", s: 7.9 }, pos)).toBe(7);
    expect(rungQty({ size: "usd", s: 1000 }, pos, 54)).toBe(18);
  });
});

describe("planLadder", () => {
  it("venda abaixo do preço = vigiada; acima = limitada já", () => {
    const p = planLadder(pos, [
      { side: "SELL", trig: "pct_avg", v: -20, size: "pct", s: 50, off: 1 },
      { side: "SELL", trig: "usd_now", v: 10, size: "pct", s: 25 },
    ]);
    const stop = p.orders.find((o) => o.trigger === 40);
    const take = p.orders.find((o) => o.trigger === 70);
    expect(stop.kind).toBe("armed");
    expect(stop.limit).toBe(39.6); // 1% de folga abaixo
    expect(stop.qty).toBe(50);
    expect(stop.pl).toBe(-500);
    expect(take.kind).toBe("limit");
    expect(take.limit).toBe(70);
    expect(take.tif).toBe("GTC");
    expect(p.plSum).toBe(500 - 500); // +500 no take, −500 no stop
  });
  it("compra abaixo = limitada; acima = rompimento vigiado, a mercado se pedido", () => {
    const p = planLadder(pos, [
      { side: "BUY", trig: "pct_now", v: -10, size: "usd", s: 1000 },
      { side: "BUY", trig: "price", v: 66, size: "qty", s: 10, type: "MARKET" },
    ]);
    const dip = p.orders.find((o) => o.trigger === 54);
    const brk = p.orders.find((o) => o.trigger === 66);
    expect(dip).toMatchObject({ kind: "limit", orderType: "LIMIT", qty: 18 });
    expect(brk).toMatchObject({ kind: "armed", orderType: "MARKET", limit: null, tif: "DAY" });
    expect(p.buyQty).toBe(28);
  });
  it("vendas somadas nunca passam da posição", () => {
    const p = planLadder(pos, [
      { side: "SELL", trig: "pct_now", v: -5, size: "pct", s: 80 },
      { side: "SELL", trig: "pct_now", v: -10, size: "pct", s: 80 },
    ]);
    expect(p.sellQty).toBe(100);
    const far = p.orders.find((o) => o.trigger === 54);
    expect(far.qty).toBe(20);
    expect(far.warn[0]).toMatch(/Cortada/);
  });
  it("sem ações avisa que venda abre posição vendida", () => {
    const p = planLadder({ sym: "XYZ", qty: 0, avg: null, price: 10 }, [
      { side: "SELL", trig: "price", v: 12, size: "qty", s: 5 },
    ]);
    expect(p.warn.join(" ")).toMatch(/vendida/);
    expect(p.orders[0].qty).toBe(0);
    expect(p.orders[0].ok).toBe(false);
  });
  it("todos os modelos prontos geram ordens válidas na posição de exemplo", () => {
    for (const pr of PRESETS) {
      const p = planLadder(pos, pr.rungs);
      expect(
        p.orders.every((o) => o.ok),
        pr.id,
      ).toBe(true);
    }
  });
});

describe("vigia, fila e instrução", () => {
  it("armedHit nos dois lados", () => {
    expect(armedHit({ side: "SELL", trigger: 40 }, 39.9)).toBe(true);
    expect(armedHit({ side: "SELL", trigger: 40 }, 41)).toBe(false);
    expect(armedHit({ side: "BUY", trigger: 66 }, 66)).toBe(true);
    expect(armedHit({ side: "BUY", trigger: 66 }, null)).toBe(false);
  });
  it("linha da fila e parâmetros do conector", () => {
    const [o] = planLadder(pos, [
      { side: "SELL", trig: "usd_now", v: 10, size: "qty", s: 5 },
    ]).orders;
    const row = queueRow(o, "b1");
    expect(row).toMatchObject({ status: "queued", kind: "limit", qty: 5, limit_price: 70 });
    expect(toInstruction(row, 123)).toEqual({
      contract_id_ex: "123",
      side: "SELL",
      quantity: 5,
      order_type: "LIMIT",
      limit_price: 70,
      time_in_force: "GTC",
    });
    expect(toInstruction({ ...row, order_type: "MARKET" }, 1).limit_price).toBeUndefined();
  });
});
