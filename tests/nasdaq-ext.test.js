// Pré/pós pela Nasdaq quando o Yahoo não tem negócio estendido (HIBL no pós, 01/12/2026).
import { describe, expect, it } from "vitest";
import { nasdaqExt, nyStamp, parseNasdaq } from "../api/verify.js";

describe("pré/pós da Nasdaq", () => {
  it("converte o horário de NY (inverno e verão)", () => {
    expect(new Date(nyStamp("Dec 1, 2026 4:14 PM ET") * 1000).toISOString()).toBe("2026-12-01T21:14:00.000Z"); // prettier-ignore
    expect(new Date(nyStamp("Jul 1, 2026 9:05 AM ET") * 1000).toISOString()).toBe("2026-07-01T13:05:00.000Z"); // prettier-ignore
    expect(nyStamp("Closed at Dec 1")).toBeNull();
  });
  it("lê o pós e o pré; ignora o fechamento e o pregão", () => {
    const post = { marketStatus: "After-Hours", primaryData: { lastSalePrice: "$67.20", lastTradeTimestamp: "Dec 1, 2026 4:14 PM ET" } }; // prettier-ignore
    expect(nasdaqExt(post)).toEqual({ k: "post", p: 67.2, t: nyStamp("Dec 1, 2026 4:14 PM ET") });
    const pre = { marketStatus: "Pre-Market", primaryData: { lastSalePrice: "$10.00", lastTradeTimestamp: "Dec 2, 2026 8:01 AM ET" } }; // prettier-ignore
    expect(nasdaqExt(pre).k).toBe("pre");
    const closed = { marketStatus: "After-Hours", primaryData: { lastSalePrice: "$67.43", lastTradeTimestamp: "Closed at Dec 1, 2026 4:00 PM ET" } }; // prettier-ignore
    expect(nasdaqExt(closed)).toBeNull();
    const open = { marketStatus: "Market Open", primaryData: { lastSalePrice: "$67.43", lastTradeTimestamp: "Dec 1, 2026 2:00 PM ET" } }; // prettier-ignore
    expect(nasdaqExt(open)).toBeNull();
  });
  it("parseNasdaq devolve o estendido junto", () => {
    const data = {
      marketStatus: "After-Hours",
      primaryData: {
        lastSalePrice: "$67.20",
        netChange: "-0.23",
        lastTradeTimestamp: "Dec 1, 2026 4:14 PM ET",
      },
      secondaryData: {
        lastSalePrice: "$67.43",
        netChange: "+7.83",
        lastTradeTimestamp: "Closed at Dec 1, 2026 4:00 PM ET",
      },
    };
    expect(parseNasdaq(data).ext).toEqual({
      k: "post",
      p: 67.2,
      t: nyStamp("Dec 1, 2026 4:14 PM ET"),
    });
  });
});
