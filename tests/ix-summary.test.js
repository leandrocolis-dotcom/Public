// Coluna "Motor intraday" da tabela IFR (assets/ix-summary.js): prioridade do rótulo e as 3 linhas do balão.
import { describe, expect, it } from "vitest";
import { IX_OPTS, IX_RANK, ixSummary } from "../assets/ix-summary.js";
import { createEngine } from "../assets/ix-engine.js";
import { SES } from "./ix-helpers.js";
import { T1, T45_BARS } from "./ix-fixtures.js";

const run = (bars, opts = {}) => {
  const eng = createEngine({ sym: "XYZ", ses: SES, prevClose: 29, ...opts });
  for (const b of bars) eng.feed({ type: "bar", bar: b });
  return ixSummary(eng.log, eng.snapshot());
};

describe("ixSummary", () => {
  it("sem motor → … sem dados", () => {
    expect(ixSummary([], null)).toMatchObject({ key: "na", tone: "dim" });
  });
  it("alerta de abertura A ativo → ◆ Abertura A, 3 linhas", () => {
    const s = run(T1);
    expect(s).toMatchObject({ key: "open", tone: "up" });
    expect(s.label).toContain("A");
    expect(s.lines).toHaveLength(3);
    expect(s.lines[0]).toMatch(/^Abertura: A às/);
    expect(s.lines[2]).toBe("Risco: sem posição");
  });
  it("alta confirmada (escada) → ▲ Alta confirmada com protegido no balão", () => {
    const s = run(T45_BARS().slice(0, -5), { prevClose: 40.1 });
    expect(s).toMatchObject({ key: "up_conf", tone: "up" });
    expect(s.lines[1]).toMatch(/alta confirmada .*protegido US\$ 40\.00/);
  });
  it("posição com deterioração no último fechamento → ⚠ risco ganha prioridade", () => {
    const s = run(T45_BARS(), { prevClose: 40.1, position: { qty: 5, avg: 40, limit: 30 } });
    expect(s).toMatchObject({ key: "risk", tone: "down" });
    expect(s.lines[2]).toMatch(/deterioração/);
  });
  it("ordem do filtro: compra primeiro, risco e sem dados no fim", () => {
    expect(IX_OPTS.map(([k]) => k)).toEqual([
      "up_conf",
      "up_emerg",
      "open",
      "none",
      "down",
      "risk",
      "na",
    ]);
    expect(IX_RANK.up_conf).toBeLessThan(IX_RANK.none);
  });
});
