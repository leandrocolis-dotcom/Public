import { describe, expect, it } from "vitest";
import { headerLabels } from "../assets/table-stack.js";

describe("headerLabels", () => {
  it("abre colspan e a última linha do cabeçalho manda", () => {
    const rows = [
      [
        { text: "Ativo", span: 1 },
        { text: "Retorno", span: 2 },
      ],
      [
        { text: "", span: 1 },
        { text: "1 mês", span: 1 },
        { text: "1 ano", span: 1 },
      ],
    ];
    expect(headerLabels(rows)).toEqual(["Ativo", "1 mês", "1 ano"]);
  });
  it("cabeçalho simples", () => {
    expect(headerLabels([[{ text: "A" }, { text: "B", span: 1 }]])).toEqual(["A", "B"]);
  });
});
