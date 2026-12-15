// 15/12/2026: exterior todo em caixa (venda da única posição) = foto completa com lista vazia, não foto parcial.
import { describe, expect, it } from "vitest";
import { checkSnapshot } from "../scripts/btg-snapshot.mjs";

const NOW = Date.parse("2026-12-15T19:30:00Z");
const raw = (off) => ({
  asOf: "2026-12-15T19:22:09Z",
  fx: { ptax: 5.7862, date: "2026-12-14" },
  onshore: { total: 100, items: [{ name: "CDB", value: 100, date: "2026-12-15" }] },
  offshore: { totalBrl: 42254.42, ...off },
});

describe("BTG: exterior todo em caixa", () => {
  it("investido zero + lista vazia = foto completa sem posições", () => {
    const r = checkSnapshot(raw({ totalUsd: 7302.62, investedUsd: 0, cashUsd: 7302.62, positions: [] }), NOW); // prettier-ignore
    expect(r.ok).toBe(true);
    expect(r.snap.offshore.positions).toEqual([]);
    expect(r.snap.offshore.positionsStale).toBeUndefined();
  });
  it("lista vazia com dinheiro investido continua recusada", () => {
    const r = checkSnapshot(raw({ totalUsd: 7302.62, investedUsd: 5000, cashUsd: 2302.62, positions: [] }), NOW); // prettier-ignore
    expect(r.ok).toBe(false);
  });
  it("exterior zerado (BTG trouxe só a conta vazia) é recusado, inclusive como foto parcial", () => {
    expect(checkSnapshot(raw({ totalUsd: 0, investedUsd: 0, cashUsd: 0, totalBrl: 0, positions: [] }), NOW).ok).toBe(false); // prettier-ignore
    const part = {
      ...raw({ totalUsd: 0, investedUsd: 0, cashUsd: 0, totalBrl: 0 }),
      keepPositions: true,
    };
    expect(checkSnapshot(part, NOW).ok).toBe(false);
  });
});
