import { describe, expect, it } from "vitest";
import { parseNasdaq } from "../api/verify.js";

// Resposta real da Nasdaq para o SPY no pré de 01/12/2026
const PRE = {
  marketStatus: "Pre-Market",
  primaryData: {
    lastSalePrice: "$736.545",
    netChange: "+3.625",
    lastTradeTimestamp: "Dec 1, 2026 7:01 AM ET",
  },
  secondaryData: { lastSalePrice: "$731.66", netChange: "+3.34", lastTradeTimestamp: "Closed at Nov 30, 2026 4:00 PM ET" }, // prettier-ignore
};

describe("Nasdaq fora do pregão: fechamento oficial, não o último negócio das 16:00", () => {
  it("pré-mercado: preço = pré − variação (732,92, igual ao Yahoo); fechamento anterior 728,32", () => {
    expect(parseNasdaq(PRE)).toMatchObject({ price: 732.92, prevClose: 728.32, open: false });
  });
  it("sem negócio no pré (primaryData = fechamento): usa o secundário como antes", () => {
    const d = { ...PRE, primaryData: { ...PRE.secondaryData } };
    expect(parseNasdaq(d)).toMatchObject({ price: 731.66, prevClose: 728.32 });
  });
});
