// Raio-X da carteira (docs/design/RAIO-X.md): alavancagem, exposição, indexadores e moeda. Valores sintéticos.
import { describe, expect, it } from "vitest";
import { currencyMix, leverOf, offshoreExposure, onshoreIndexers } from "../assets/exposure.js";

describe("alavancagem por ativo", () => {
  it("catálogo, ETFs de ação única e nome", () => {
    expect(leverOf("SOXL")).toMatchObject({ L: 3, type: 1, under: "SOXX", known: true });
    expect(leverOf("SQQQ")).toMatchObject({ L: 3, type: -1, under: "QQQ" });
    expect(leverOf("CRWU")).toMatchObject({ L: 2, type: 1, under: "CRWV" });
    expect(leverOf("ZZZ", "Some Daily Bear 3X ETF")).toMatchObject({
      L: 3,
      type: -1,
      under: "ZZZ",
    });
    expect(leverOf("AAPL")).toMatchObject({ L: 1, type: 1, under: "AAPL", known: true });
  });
});

describe("exposição do exterior", () => {
  const ex = offshoreExposure(
    [
      { sym: "SOXL", value: 5000 },
      { sym: "CRWU", value: 4000 },
      { sym: "SQQQ", value: 500 },
      { sym: "AAPL", value: 1000 },
    ],
    500,
  );
  it("nocional com sinal, bruta e líquida sobre o patrimônio do exterior", () => {
    expect(ex.equity).toBe(11000);
    expect(ex.long).toBe(5000 * 3 + 4000 * 2 + 1000);
    expect(ex.short).toBe(1500);
    expect(ex.netX).toBeCloseTo((24000 - 1500) / 11000, 6);
    expect(ex.grossX).toBeCloseTo(25500 / 11000, 6);
    expect(ex.cashW).toBeCloseTo(500 / 11000, 6);
  });
  it("estratégias e subjacentes", () => {
    expect(ex.strategies.map((s) => s.k)).toEqual(["levLong", "levShort", "plain", "cash"]);
    expect(ex.strategies[0].syms).toEqual(["SOXL 3x", "CRWU 2x"]);
    expect(ex.unders[0]).toMatchObject({ under: "SOXX", name: "Semicondutores", notional: 15000 });
    expect(ex.unders.find((u) => u.under === "QQQ").notional).toBe(-1500);
  });
  it("sem posições não quebra", () => {
    const z = offshoreExposure([], 0);
    expect(z.netX).toBeNull();
    expect(z.strategies).toEqual([]);
  });
});

describe("Brasil por indexador e moeda", () => {
  const idx = onshoreIndexers([
    { name: "BANCO X CDB CDI 100% 2028-11-21", value: 600 },
    { name: "BANCO Y LCA PRE 13% 2028-05-18", value: 100 },
    { name: "Tesouro IPCA+ 2035 (NTNB) IPCA+7,89%", value: 150 },
    { name: "Fundo USD Short FIC Cambial", value: 100 },
    { name: "Valores em trânsito", value: 50 },
  ]);
  it("agrupa na ordem fixa", () => {
    expect(idx.map((r) => r.k)).toEqual(["cdi", "ipca", "pre", "fx", "cash"]);
    expect(idx[0].w).toBeCloseTo(0.6, 6);
  });
  it("moeda: exterior + fundo cambial", () => {
    const m = currencyMix(1000, idx, 1000);
    expect(m.usdBrl).toBe(1100);
    expect(m.w).toBeCloseTo(0.55, 6);
  });
});
