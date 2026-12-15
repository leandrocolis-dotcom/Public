import { describe, it, expect } from "vitest";
import { reconcile } from "../assets/cloud.js";
describe("reconcile: BTG sem posições", () => {
  it("puxa a carteira do BTG com o exterior todo em caixa", () => {
    expect(
      reconcile(null, { holdings: [], source: "BTG", updatedAt: "2026-12-15T20:00:00Z" }),
    ).toBe("pull");
  });
  it("carteira vazia de outra fonte segue vazia", () => {
    expect(reconcile(null, { holdings: [], source: "Investing" })).toBe("none");
  });
});
