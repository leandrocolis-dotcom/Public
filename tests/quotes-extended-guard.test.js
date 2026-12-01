import { describe, expect, it } from "vitest";
import { extendedHours } from "../api/quotes.js";

// UAE no pré de 01/12/2026: negócio isolado a 18,50 com fechamento 22,64 (−18%) às 4h de NY
const base = {
  regularMarketPrice: 22.64,
  regularMarketTime: 1796072400,
  preMarketTime: 1796115601,
};

describe("pré/pós implausível em ETF sem alavancagem", () => {
  it("ETF comum −18% no pré: descartado", () => {
    expect(extendedHours({ ...base, symbol: "UAE", quoteType: "ETF", longName: "iShares MSCI UAE ETF", preMarketPrice: 18.5043 })).toEqual({}); // prettier-ignore
  });
  it("ETF comum +2% no pré: mantido", () => {
    expect(extendedHours({ ...base, symbol: "UAE", quoteType: "ETF", longName: "iShares MSCI UAE ETF", preMarketPrice: 23.1 }).xp).toBe(23.1); // prettier-ignore
  });
  it("alavancado ou ação com −18%: mantido (pode ser real)", () => {
    expect(extendedHours({ ...base, symbol: "SOXL", quoteType: "ETF", longName: "Direxion Daily Semiconductor Bull 3X", preMarketPrice: 18.5 }).xp).toBe(18.5); // prettier-ignore
    expect(extendedHours({ ...base, symbol: "XYZ", quoteType: "EQUITY", longName: "XYZ Corp", preMarketPrice: 18.5 }).xp).toBe(18.5); // prettier-ignore
  });
});
