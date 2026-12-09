import { describe, expect, it } from "vitest";
import {
  commission,
  costShare,
  exitCost,
  netResult,
  orderCost,
  roundTrip,
} from "../assets/broker-costs.js";

describe("broker-costs (tabela BTG)", () => {
  it("faixas de corretagem por valor da ordem", () => {
    expect(commission(500)).toBe(2.5);
    expect(commission(1000)).toBe(2.5);
    expect(commission(1000.01)).toBe(5);
    expect(commission(2000)).toBe(5);
    expect(commission(2000.01)).toBe(7.5);
    expect(commission(250000)).toBe(7.5);
    expect(commission(0)).toBe(0);
  });

  it("taxas regulatórias só na venda", () => {
    const buy = orderCost("buy", 100, 50);
    const sell = orderCost("sell", 100, 50);
    expect(buy.total).toBe(7.5);
    expect(sell.regFees).toBeCloseTo(5000 * 0.0000278 + 100 * 0.000166, 6);
    expect(orderCost("sell", 100, 50, { reg: false }).total).toBe(7.5);
  });

  it("spread e slippage por lado", () => {
    const c = orderCost("buy", 100, 100, { spread: 0.0004, slip: 0.0001 });
    expect(c.market).toBeCloseTo(10000 * 0.0003, 6);
  });

  it("equilíbrio de ida e volta long e short", () => {
    const l = roundTrip("long", 100, 50, { reg: false });
    expect(l.total).toBe(15);
    expect(l.breakeven).toBeCloseTo(50.15, 6);
    expect(l.movePct).toBeCloseTo(0.003, 6);
    const s = roundTrip("short", 100, 50, { reg: false, borrow: 5 });
    expect(s.breakeven).toBeCloseTo(49.8, 6);
  });

  it("resultado líquido e custo de saída", () => {
    const r = netResult("long", 10, 90, 110, { reg: false });
    expect(r.gross).toBe(200);
    expect(r.cost).toBe(7.5);
    expect(r.net).toBe(192.5);
    expect(exitCost(-10, 50, { reg: false }).total).toBe(2.5);
    expect(costShare(1000)).toBeCloseTo(0.0025, 6);
  });
});

import { fixedCost, fixedShare, minLot } from "../assets/broker-costs.js";

describe("lote mínimo tarifado", () => {
  it("custo tarifado não inclui spread/slippage", () => {
    expect(fixedCost("buy", 100, 50)).toBe(7.5);
    expect(fixedCost("sell", 100, 50)).toBeCloseTo(7.5 + 5000 * 0.0000278 + 100 * 0.000166, 6);
    expect(fixedShare("buy", 100, 50)).toBeCloseTo(0.0015, 6);
  });

  it("reproduz a tabela de referência (venda a US$ 50)", () => {
    expect(minLot("sell", 50, 0.0005).value).toBe(16000);
    expect(minLot("sell", 50, 0.001).value).toBe(7750);
    expect(minLot("sell", 50, 0.0015).value).toBe(5150);
    expect(minLot("sell", 50, 0.0025).value).toBe(3050);
  });

  it("por lado e por preço (c_max 0,10%)", () => {
    expect(minLot("buy", 50, 0.001).value).toBe(7500);
    expect(minLot("sell", 10, 0.001).value).toBe(7850);
    expect(minLot("sell", 100, 0.001).value).toBe(7800);
  });

  it("aceita passo fracionado e devolve null quando impossível", () => {
    const f = minLot("buy", 50, 0.001, { step: 0.01 });
    expect(f.value).toBeCloseTo(7500, 6);
    expect(minLot("buy", 50, 0)).toBeNull();
    expect(minLot("buy", 50, 0.000001, { maxQty: 100 })).toBeNull();
  });

  it("lote é o MENOR que passa (resultado monotônico)", () => {
    const { qty } = minLot("sell", 50, 0.001);
    expect(fixedShare("sell", qty, 50)).toBeLessThanOrEqual(0.001);
    expect(fixedShare("sell", qty - 1, 50)).toBeGreaterThan(0.001);
  });
});
