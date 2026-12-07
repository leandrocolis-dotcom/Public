import { describe, expect, it } from "vitest";
import { foldKey, nextFold } from "../assets/card-fold.js";

describe("quadros recolhíveis da Carteira", () => {
  it("chave ignora números (preço muda, a chave não)", () => {
    expect(foldKey("portfolio", "Contas BTG US$ 12,345.67", 0)).toBe(
      foldKey("portfolio", "Contas BTG US$ 9.1", 3),
    );
    expect(foldKey("pnl", "", 2)).toBe("pnl:q2");
  });
  it("mesmo botão de novo volta ao normal; outro botão troca", () => {
    expect(nextFold(undefined, "min")).toBe("min");
    expect(nextFold("min", "min")).toBeUndefined();
    expect(nextFold("sum", "min")).toBe("min");
  });
});
