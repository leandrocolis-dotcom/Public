import { describe, expect, it } from "vitest";
import { chartExt } from "../api/quotes.js";

// 21/12/2026 (inverno, NY = UTC-5): 4:13 de NY = 09:13 UTC
const ts = (h, m) => Date.UTC(2026, 11, 21, h + 5, m) / 1000;

describe("chartExt: último negócio do pré/pós nas barras de 1 min", () => {
  it("pré: pega o último negócio real (barras vazias ficam fora)", () => {
    const r = { timestamp: [ts(4, 10), ts(4, 13), ts(4, 14)], indicators: { quote: [{ close: [65.5, 65.87, null] }] } }; // prettier-ignore
    expect(chartExt(r)).toEqual({ k: "pre", p: 65.87, t: ts(4, 13) });
  });
  it("pós depois das 16h", () => {
    const r = { timestamp: [ts(15, 59), ts(16, 30)], indicators: { quote: [{ close: [70, 71] }] } };
    expect(chartExt(r)).toMatchObject({ k: "post", p: 71 });
  });
  it("último negócio no pregão ou sem barras: nada", () => {
    expect(
      chartExt({ timestamp: [ts(10, 0)], indicators: { quote: [{ close: [70] }] } }),
    ).toBeNull();
    expect(chartExt(null)).toBeNull();
  });
});
