import { describe, expect, it } from "vitest";
import { portfolioBias, biasLevel } from "../assets/port-bias.js";
import { portfolioPendulum } from "../assets/port-pendulum.js";

const mk = (list) => ({
  rows: list.map(([sym, weight]) => ({ sym, weight })),
  risk: { positions: list.filter(([, , b]) => b != null).map(([sym, , beta]) => ({ sym, beta })) },
});
const sumPulls = (b) => b.top.reduce((a, p) => a + p.pts, 0) + (b.rest?.pts ?? 0);
const CASES = {
  "muito vendida (além de −100)": [
    ["A", 0.4, -9],
    ["B", 0.2, -8],
    ["C", 0.2, 6],
    ["D", 0.1, 7],
    ["E", 0.1, 6.5],
  ],
  vendida: [
    ["A", 0.5, -1.2],
    ["B", 0.5, 0.2],
  ],
  neutra: [
    ["SPY", 0.5, 1],
    ["SH", 0.5, -1],
  ],
  comprada: [
    ["SPY", 0.6, 1],
    ["QQQ", 0.4, 1.2],
  ],
  "muito comprada (além de +100)": [
    ["TQQQ", 0.5, 3.6],
    ["SOXL", 0.5, 5],
  ],
  "cobertura parcial": [
    ["SPY", 0.6, 1],
    ["QQQ", 0.2, 1.2],
    ["SEM", 0.2, null],
  ],
};

describe("termômetro e pêndulo da carteira em todos os casos", () => {
  for (const [name, list] of Object.entries(CASES)) {
    const { rows, risk } = mk(list);
    const b = portfolioBias(rows, risk, 0);
    const pp = portfolioPendulum({ bias: b, market: 0, total: 10000 });
    it(`${name}: pílulas somam a nota, agulha no limite certo, faixa pelo sinal`, () => {
      expect(b.ok).toBe(true);
      expect(sumPulls(b)).toBe(b.raw); // o que aparece ao lado explica a agulha
      expect(b.score).toBe(Math.max(-100, Math.min(100, b.raw))); // agulha = nota travada em ±100
      expect(b.level).toBe(biasLevel(b.score).label);
      expect(Math.sign(b.raw)).toBe(Math.sign(Math.round(50 * b.netBeta))); // sinal da nota = sinal do beta
      expect(pp.raw).toBe(b.raw);
      expect(pp.gap).toBe(pp.raw - pp.target); // distância pela nota real
      // textos nunca dizem "rende 0%" nem chamam carteira vendida de protegida/defensiva
      if (pp.read && b.netBeta < 0) expect(pp.read.text).not.toMatch(/rende só/); // beta 0 rende 0% de fato
      if (b.netBeta < 0 && pp.read?.key === "cold") expect(pp.read.text).toMatch(/Vendida/);
      if (b.netBeta < 0 && b.fit.key === "cold") expect(b.fit.label).toMatch(/Vendida/);
    });
  }
  it("cobertura parcial: o ativo sem beta fica de fora e listado, pesos renormalizados", () => {
    const { rows, risk } = mk(CASES["cobertura parcial"]);
    const b = portfolioBias(rows, risk, 0);
    expect(b.missing).toEqual(["SEM"]);
    expect(b.netBeta).toBeCloseTo((0.6 * 1 + 0.2 * 1.2) / 0.8, 6);
  });
  it("níveis: vendida −118 = Muito bear; comprada +215 = Muito bull; neutra 0 = Neutra", () => {
    const lv = (k) => portfolioBias(mk(CASES[k]).rows, mk(CASES[k]).risk, 0);
    expect(lv("muito vendida (além de −100)").level).toBe("Muito bear");
    expect(lv("muito comprada (além de +100)").level).toBe("Muito bull");
    expect(lv("neutra").level).toBe("Neutra");
    expect(lv("muito comprada (além de +100)").raw).toBeGreaterThan(100);
  });
});
