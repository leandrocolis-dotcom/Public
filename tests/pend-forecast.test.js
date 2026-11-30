// Previsão da próxima hora (assets/pend-forecast.js): logística L2, padronização e leitura ao vivo.
import { describe, expect, it } from "vitest";
import { fitLogit, nextHour, predict, standardize } from "../assets/pend-forecast.js";

describe("pend-forecast", () => {
  it("logística aprende o sinal de uma variável que separa as classes", () => {
    const X = [];
    const y = [];
    for (let i = 0; i < 400; i++) {
      const x = ((i * 37) % 200) / 100 - 1;
      X.push([x, ((i * 13) % 7) / 7]);
      y.push(x + (((i * 7) % 11) / 11 - 0.5) * 0.4 > 0 ? 1 : 0);
    }
    const st = standardize(X);
    const w = fitLogit(X.map(st.z), y, { lambda: 1 });
    expect(w[1]).toBeGreaterThan(1);
    expect(predict(w, st.z([0.8, 0.5]))).toBeGreaterThan(0.8);
    expect(predict(w, st.z([-0.8, 0.5]))).toBeLessThan(0.2);
  });
  it("nextHour: sinal da nota fora da faixa forte e o modelo quando confiante", () => {
    const model = { small: { features: ["score", "dScore", "zDay", "vixZ", "term"], w: [0, 1, 0, 0, 0, 0], mean: [0, 0, 0, 0, 0], sd: [0.3, 0.1, 1, 1, 0.07], cut: 0.2 } }; // prettier-ignore
    const closes = Array.from({ length: 80 }, (_, i) => 100 * (1 + 0.01 * Math.sin(i)));
    const base = { move1h: 0, q: { p: 101, pc: 100 }, vix: { p: 15, pc: 15 }, vix3: { p: 17 }, closeQQQ: closes, closeVIX: closes }; // prettier-ignore
    const weak = nextHour(model, { ...base, score: 10 });
    expect(weak.strong).toBe(false);
    expect(weak.dir).toBe(1);
    expect(weak.rule).toBe("R1");
    const strong = nextHour(model, { ...base, score: -80 });
    expect(strong.strong).toBe(true);
    expect(strong.dir).toBe(-1);
    expect(nextHour(model, { ...base, score: null })).toBeNull();
  });
});
