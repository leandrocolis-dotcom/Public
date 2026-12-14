import { describe, expect, it } from "vitest";
import { foldKey, nextFold, tickerOf } from "../assets/card-fold.js";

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

describe("tickerOf (quadro recolhido mostra o ativo)", () => {
  const card = (els) => ({ querySelectorAll: () => els });
  it("quadro de um ativo: devolve o ticker", () => {
    expect(tickerOf(card([{ dataset: { sym: "SOXL" }, textContent: "SOXL" }, { dataset: { asym: "SOXL" } }]))).toBe("SOXL"); // prettier-ignore
  });
  it("vários ativos ou nenhum: null (tabela não ganha o nome do 1º)", () => {
    expect(tickerOf(card([{ dataset: { sym: "SOXL" } }, { dataset: { sym: "NVDA" } }]))).toBeNull();
    expect(tickerOf(card([]))).toBeNull();
  });
});
