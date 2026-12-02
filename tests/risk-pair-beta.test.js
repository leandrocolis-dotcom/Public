import { describe, expect, it } from "vitest";
import { pairBeta, portfolioRisk } from "../assets/risk.js";

// séries sintéticas: SPY com ruído determinístico; A = 2x SPY o ano todo; NEW = ETF novo (40 pregões) = −1x SPY
const N = 260;
const dates = Array.from({ length: N }, (_, i) => `2026-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`); // prettier-ignore
const r = Array.from(
  { length: N },
  (_, i) => 0.01 * Math.sin(i * 1.7) + 0.004 * Math.cos(i * 0.31),
);
const path = (k, from = 0) => {
  const out = [100];
  for (let i = from + 1; i < N; i++) out.push(out.at(-1) * (1 + k * r[i]));
  return out;
};
// A tem um trecho antigo com beta diferente (1x) e o recente 2x: a janela curta mudaria o beta dele
const aPx = [100];
for (let i = 1; i < N; i++) aPx.push(aPx.at(-1) * (1 + (i < N - 40 ? 1 : 2) * r[i]));
const history = {
  SPY: { dates, close: path(1) },
  A: { dates, close: aPx },
  NEW: { dates: dates.slice(N - 40), close: path(-1, N - 40) },
};

describe("beta no histórico próprio de cada ativo", () => {
  it("ETF novo não encurta a janela dos outros", () => {
    const solo = pairBeta(history, "A");
    const rows = [
      { sym: "A", weight: 0.5 },
      { sym: "NEW", weight: 0.5 },
    ];
    const risk = portfolioRisk(rows, history);
    const a = risk.positions.find((p) => p.sym === "A");
    expect(a.beta).toBeCloseTo(solo, 10);
    // na janela comum (só os 40 dias do ETF novo) o beta de A seria ~2; no ano todo fica bem abaixo
    expect(solo).toBeLessThan(1.6);
    expect(risk.positions.find((p) => p.sym === "NEW").beta).toBeCloseTo(-1, 6);
    expect(risk.beta).toBeCloseTo(0.5 * solo - 0.5, 6);
  });
  it("menos de 20 retornos: sem beta próprio", () => {
    const h = { ...history, X: { dates: dates.slice(-15), close: path(1, N - 15) } };
    expect(pairBeta(h, "X")).toBeNull();
  });
});
