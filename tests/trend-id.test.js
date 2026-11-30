import { describe, expect, it } from "vitest";
import { TREND, hurstRS, trendRead, trendT, varianceRatio } from "../assets/trend-id.js";

// série determinística: ruído pseudoaleatório
function noise(n, seed = 7) {
  let s = seed;
  return Array.from(
    { length: n },
    () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5) * 0.002,
  );
}
const fromRets = (r) => r.reduce((a, x) => (a.push(a.at(-1) * Math.exp(x)), a), [100]);

describe("trend-id", () => {
  it("VR > 1 em retornos persistentes, < 1 em alternados", () => {
    const pers = [];
    let x = 0.001;
    for (let i = 0; i < 60; i++) pers.push((x = 0.8 * x + noise(1, i + 3)[0] * 0.3));
    expect(varianceRatio(pers, 6).vr).toBeGreaterThan(1);
    const alt = Array.from(
      { length: 60 },
      (_, i) => (i % 2 ? 0.001 : -0.001) + noise(1, i)[0] * 0.1,
    );
    expect(varianceRatio(alt, 6).vr).toBeLessThan(0.5);
    expect(varianceRatio([0.1, 0.2], 6)).toBeNull();
  });
  it("t da inclinação acompanha a direção", () => {
    const up = Array.from({ length: 37 }, (_, i) => 100 * (1 + 0.001 * i));
    expect(trendT(up.map((v, i) => v + (i % 3) * 0.01))).toBeGreaterThan(2);
    expect(trendT([...up].reverse().map((v, i) => v + (i % 3) * 0.01))).toBeLessThan(-2);
  });
  it("tendência persistente vira ↑ tendência; vai e volta vira reversão", () => {
    const r = [];
    let x = 0.0008;
    for (let i = 0; i < TREND.n; i++) r.push((x = 0.85 * x + 0.0002 + noise(1, i + 11)[0] * 0.2));
    const up = trendRead(fromRets(r));
    expect(up.regime).toBe("tendência");
    expect(up.dir).toBe(1);
    const alt = fromRets(Array.from({ length: TREND.n }, (_, i) => (i % 2 ? 0.002 : -0.002)));
    expect(trendRead(alt).regime).toBe("reversão");
    expect(trendRead([1, 2, 3])).toBeNull();
  });
  it("Hurst sai entre 0 e 1,5 com dados suficientes", () => {
    const h = hurstRS(noise(36));
    expect(h).toBeGreaterThan(0);
    expect(h).toBeLessThan(1.5);
    expect(hurstRS(noise(10))).toBeNull();
  });
});
