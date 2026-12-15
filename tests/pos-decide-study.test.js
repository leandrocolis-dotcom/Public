import { describe, expect, it } from "vitest";
import { COST } from "../scripts/rsi-silent-study.mjs";
import { summarizePos } from "../scripts/pos-decide-study.mjs";

// dados sintéticos: saídas antes de quedas (devem dar excesso positivo), sem sobreposição por ativo
const mk = (sym, date, t, key, r30) => ({ sym, date, t, key, chg: true, r: { 30: r30, 60: r30, 120: r30, eod: r30 } }); // prettier-ignore

describe("estudo da decisão por posição (resumo puro)", () => {
  it("saída antes de queda = excesso positivo; dir aplicada", () => {
    const rows = [
      mk("A", "2026-01-02", 1000, "trim", -0.01),
      mk("A", "2026-01-05", 1000, "add", 0.01),
    ];
    const refs = { A: { "2026-01-02": { 30: [0, 1] }, "2026-01-05": { 30: [0, 1] } } };
    const s = summarizePos(rows, refs, ["2026-01-02", "2026-01-05"]);
    expect(s.out["trim|30"].dev.mean).toBeCloseTo(0.01);
    expect(s.out["add|30"].val.mean).toBeCloseTo(0.01);
    expect(s.out["trim|30"].ok).toBe(false); // n < 30
  });
  it("não conta registros sobrepostos do mesmo ativo no mesmo horizonte", () => {
    const rows = [
      mk("A", "2026-01-02", 1000, "sell", -0.01),
      mk("A", "2026-01-02", 1300, "sell", -0.01),
    ];
    const refs = { A: { "2026-01-02": { 30: [0, 1] } } };
    const s = summarizePos(rows, refs, ["2026-01-02"]);
    expect(s.out["sell|30"].dev.n + s.out["sell|30"].val.n).toBe(1);
  });
  it("aprova só com excesso > custo e n ≥ 30 nos dois períodos", () => {
    const rows = [];
    const refs = { A: {} };
    const dates = [];
    for (let d = 0; d < 90; d++) {
      const date = `2026-${String(Math.floor(d / 28) + 1).padStart(2, "0")}-${String((d % 28) + 1).padStart(2, "0")}`;
      dates.push(date);
      refs.A[date] = { 30: [0, 1], 60: [0, 1], 120: [0, 1], eod: [0, 1] };
      rows.push(mk("A", date, d * 86400 + 1000, "sell", -(COST + 0.01 + (d % 3) * 1e-4)));
    }
    const s = summarizePos(rows, refs, dates.sort());
    expect(s.out["sell|30"].ok).toBe(true);
  });
});
