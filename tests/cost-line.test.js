import { describe, expect, it } from "vitest";
import { costLabel } from "../assets/chart-ta.js";

const fmt = (v) => v.toFixed(2);
describe("linha de custo (preço médio no gráfico)", () => {
  it("mostra o PM e quanto o preço está acima", () => {
    expect(costLabel(100, 106.1, fmt)).toMatch(/^PM 100\.00 · \+6[.,]1%$/);
  });
  it("abaixo do custo usa o sinal de menos", () => {
    expect(costLabel(150, 120, fmt)).toMatch(/^PM 150\.00 · −20[.,]0%$/);
  });
  it("sem preço atual, só o PM", () => {
    expect(costLabel(50, null, fmt)).toBe("PM 50.00");
  });
});
