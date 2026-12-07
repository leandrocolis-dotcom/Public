import { describe, expect, it } from "vitest";
import { alignReturns, pearson } from "../assets/correl.js";

describe("correlação de ativo fora da matriz (Watchlist)", () => {
  const dates = Array.from({ length: 40 }, (_, i) => `2026-10-${String(i + 1).padStart(2, "0")}`);
  it("retornos alinhados às datas da matriz; série idêntica dá ρ = 1", () => {
    const close = dates.map((_, i) => 100 * (1 + 0.01 * Math.sin(i)) + i);
    const r = alignReturns({ dates, close }, dates);
    expect(r[0]).toBeNull();
    expect(r[1]).toBeCloseTo(close[1] / close[0] - 1, 10);
    expect(pearson(r, r)).toBeCloseTo(1, 10);
  });
  it("menos de 30 dias em comum = sem correlação", () => {
    expect(alignReturns({ dates: dates.slice(0, 20), close: Array(20).fill(1) }, dates)).toBeNull();
  });
});
