import { describe, expect, it } from "vitest";
import { sideways } from "../assets/sideways.js";

const t = Array.from({ length: 48 }, (_, i) => 1e9 + i * 300);
describe("sideways", () => {
  it("vai e volta em faixa apertada = lateral", () => {
    const c = t.map((_, i) => 100 + (i % 2 ? 0.1 : -0.1));
    const r = sideways({ t, c }, 0.01);
    expect(r.level).toBe("lateral");
    expect(r.score).toBeGreaterThanOrEqual(65);
  });
  it("subida firme = anda", () => {
    const c = t.map((_, i) => 100 * 1.002 ** i);
    expect(sideways({ t, c }, 0.01).level).toBe("anda");
  });
  it("menos de 1 h de pregão: espera", () => {
    expect(sideways({ t: t.slice(0, 5), c: [1, 2, 3, 4, 5] }, 0.01).wait).toBe(true);
  });
});
