import { describe, expect, it } from "vitest";
import {
  checkCustody,
  custodyHealth,
  ibkrPosition,
  ibkrSnapshot,
  offshoreCustodies,
  weekdayHours,
} from "../assets/custody.js";
import { custodyButtons, custodyCard } from "../assets/custody-view.js";

// respostas reais do MCP da IBKR em 06/12/2026 (conta só com caixa), sem número de conta
const RAW = {
  summary: { currency: "USD", net_liquidation: 3.64, buying_power: 3.64, total_cash_value: 3.64, initial_margin: 0, maintenance_margin: 0, leverage: "0.0" }, // prettier-ignore
  balances: { balances: [{ currency: "BASE", cash_balance: 3.64, net_liquidation_value: 3.64, exchange_rate: 1 }, { currency: "USD", cash_balance: 3.64, exchange_rate: 1 }] }, // prettier-ignore
  positions: { positions: [] },
  perf: { portfolio_measure: "TWR", accounts: { account: { start: "20261201", end: "20261206", last_successful_update: "2026-12-06 22:07:54" } } }, // prettier-ignore
};
const AS_OF = "2026-12-06T22:10:00Z";

describe("ibkrSnapshot", () => {
  it("lê a conta só com caixa", () => {
    const s = ibkrSnapshot(RAW, AS_OF);
    expect(s).toMatchObject({ broker: "IBKR", netLiq: 3.64, cashUsd: 3.64, investedUsd: 0, positions: [], missing: [] }); // prettier-ignore
    expect(s.cash).toEqual([{ ccy: "USD", amount: 3.64, fx: 1 }]);
    expect(s.perf.measure).toBe("TWR");
    expect(checkCustody(s)).toBeNull();
  });
  it("marca o que faltou", () => {
    const s = ibkrSnapshot({ summary: RAW.summary }, AS_OF);
    expect(s.missing).toEqual(["balances", "positions"]);
  });
  it("posição com nomes de campo alternativos", () => {
    const p = ibkrPosition({ ticker: "spy", quantity: "2", mktPrice: 600, avgCost: 550 });
    expect(p).toMatchObject({
      sym: "SPY",
      qty: 2,
      price: 600,
      value: 1200,
      avg: 550,
      cost: 1100,
      pl: 100,
    });
  });
});

describe("checkCustody", () => {
  const base = {
    asOf: AS_OF,
    netLiq: 1203.64,
    cashUsd: 3.64,
    positions: [{ sym: "SPY", qty: 2, value: 1200 }],
  };
  it("aceita foto coerente", () => expect(checkCustody(base)).toBeNull());
  it("recusa soma que não bate", () =>
    expect(checkCustody({ ...base, netLiq: 2000 })).toMatch(/não bate/));
  it("recusa ticker repetido", () =>
    expect(checkCustody({ ...base, netLiq: 2403.64, positions: [base.positions[0], base.positions[0]] })).toBe("ticker repetido")); // prettier-ignore
  it("recusa sem posições", () =>
    expect(checkCustody({ ...base, positions: null })).toMatch(/posições/));
});

describe("saúde", () => {
  it("horas úteis pulam o fim de semana", () => {
    const fri = Date.parse("2026-12-04T20:00:00Z");
    const mon = Date.parse("2026-12-07T04:00:00Z");
    expect(weekdayHours(fri, mon)).toBeCloseTo(8, 5); // 4 h de sexta + 4 h de segunda
  });
  it("níveis", () => {
    const now = Date.parse("2026-12-08T15:00:00Z");
    expect(custodyHealth({ lastOkAt: "2026-12-08T12:00:00Z" }, now).level).toBe("ok");
    expect(custodyHealth({ lastOkAt: "2026-12-08T03:00:00Z" }, now).level).toBe("late");
    expect(custodyHealth({ lastOkAt: "2026-12-01T03:00:00Z" }, now).level).toBe("down");
    expect(custodyHealth({}, now).level).toBe("down");
    const f = custodyHealth({ lastOkAt: "2026-12-08T12:00:00Z", failCount: 3, status: "error", statusDetail: "timeout" }, now); // prettier-ignore
    expect(f).toMatchObject({ level: "failing", fails: 3, error: "timeout" });
  });
});

describe("offshoreCustodies", () => {
  const btg = { asOf: AS_OF, cashUsd: 100, positions: [{ sym: "SPY", qty: 1, price: 600, value: 600 }, { sym: "QQQ", qty: 1, price: 500, value: 500 }] }; // prettier-ignore
  const ibkr = (snap) => ({ broker: "IBKR", asOf: AS_OF, lastOkAt: AS_OF, snap });
  it("soma as custódias e quebra a exposição", () => {
    const o = offshoreCustodies({
      btg,
      rows: [ibkr({ cashUsd: 3.64, positions: [{ sym: "SPY", qty: 2, price: 600, value: 1200 }] })],
      live: { SPY: { price: 610 } },
    });
    expect(o.multi).toBe(true);
    expect(o.custodies.map((c) => c.key)).toEqual(["BTG", "IBKR"]);
    expect(o.total).toBeCloseTo(600 + 500 + 100 + 1220 + 3.64, 6); // IBKR reprecificada ao vivo
    expect(o.exposure[0]).toMatchObject({ sym: "SPY", value: 1820, by: { BTG: 600, IBKR: 1220 } });
  });
  it("custódia vazia não aparece", () => {
    const o = offshoreCustodies({ btg, rows: [ibkr({ cashUsd: 0, positions: [] })] });
    expect(o.custodies.map((c) => c.key)).toEqual(["BTG"]);
    expect(o.hidden.map((c) => c.key)).toEqual(["IBKR"]);
    expect(o.multi).toBe(false);
  });
  it("só caixa conta como custódia com saldo", () => {
    const o = offshoreCustodies({ rows: [ibkr({ cashUsd: 3.64, positions: [] })] });
    expect(o.custodies).toHaveLength(1);
    expect(o.total).toBeCloseTo(3.64, 6);
  });
});

describe("tela", () => {
  it("botão mostra o relógio enquanto lê", () => {
    expect(custodyButtons(["IBKR"], {})).toContain("Atualizar IBKR");
    expect(custodyButtons(["IBKR"], { IBKR: { busy: true, startedAt: 1000 } }, 66000)).toContain(
      "1:05",
    );
  });
  it("cartão some sem custódia extra e mostra a saúde", () => {
    expect(custodyCard({ rows: [] })).toBe("");
    const html = custodyCard({ rows: [{ broker: "IBKR", asOf: AS_OF, lastOkAt: AS_OF, snap: { cashUsd: 3.64, positions: [] } }], now: Date.parse(AS_OF) }); // prettier-ignore
    expect(html).toContain("Interactive Brokers");
    expect(html).toContain("em dia");
  });
});
