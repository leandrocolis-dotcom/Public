import { describe, expect, it } from "vitest";
import { portfolioBias } from "../assets/port-bias.js";

// Formato da carteira de 02/12/2026 (valores arredondados): duas apostas vendidas grandes, três compradas menores
const rows = [
  { sym: "BEAR1", weight: 0.37 },
  { sym: "BEAR2", weight: 0.21 },
  { sym: "BULL1", weight: 0.2 },
  { sym: "BULL2", weight: 0.1 },
  { sym: "BULL3", weight: 0.1 },
  { sym: "TINY", weight: 0.02 },
];
const risk = { positions: [["BEAR1", -9.25], ["BEAR2", -8.24], ["BULL1", 6.27], ["BULL2", 7.34], ["BULL3", 6.7], ["TINY", 7]].map(([sym, beta]) => ({ sym, beta })) }; // prettier-ignore

describe("termômetro da carteira: as pílulas explicam a agulha", () => {
  const b = portfolioBias(rows, risk, -9);
  it("nota sem trava passa de −100 e a agulha fica no limite", () => {
    expect(b.raw).toBeLessThan(-100);
    expect(b.score).toBe(-100);
  });
  it("pílulas pelo tamanho do efeito: as duas vendidas aparecem (antes a 2ª ficava escondida)", () => {
    expect(b.top.map((p) => p.sym).slice(0, 2)).toEqual(["BEAR1", "BEAR2"]);
  });
  it("pílulas + outros somam exatamente a nota", () => {
    const sum = b.top.reduce((a, p) => a + p.pts, 0) + (b.rest?.pts ?? 0);
    expect(sum).toBe(b.raw);
  });
  it("cobertura parcial: soma continua fechando com a nota renormalizada", () => {
    const c = portfolioBias([...rows, { sym: "NOBETA", weight: 0.3 }], risk, null);
    expect(c.top.reduce((a, p) => a + p.pts, 0) + (c.rest?.pts ?? 0)).toBe(c.raw);
  });
});
