import { describe, expect, it } from "vitest";
import { mergeDays, summarize } from "../scripts/trend-journal.mjs";

const ev = (day, rule, net, base = 0) => ({ sym: "QQQ", day, rule, bet: 1, net, base });

describe("trend-journal", () => {
  it("grava só pregões novos e encerrados, sem reescrever", () => {
    const prev = { "2026-11-30": [{ s: "X", r: "T1", d: 1, n: 0.01, b: 0 }] };
    const evs = [ev("2026-11-20", "T1", 0.01), ev("2026-11-30", "T1", -0.02), ev("2026-12-01", "T1", 0.003), ev("2026-12-02", "T1", 0.01)]; // prettier-ignore
    const d = mergeDays(prev, evs, "2026-12-02");
    expect(Object.keys(d).sort()).toEqual(["2026-11-30", "2026-12-01"]);
    expect(d["2026-11-30"][0].n).toBe(0.01);
  });
  it("veredito só com 20 pregões", () => {
    const days = {};
    for (let i = 0; i < 19; i++) days[`d${i}`] = [{ s: "Q", r: "T1", d: 1, n: 0.002, b: 0 }];
    expect(summarize(days, "T1").verdict).toBe("coletando");
    days.d19 = [{ s: "Q", r: "T1", d: 1, n: 0.002, b: 0 }];
    const s = summarize(days, "T1");
    expect(s.verdict).toBe("confirma");
    expect(s.edge).toBeCloseTo(0.2);
    expect(summarize(days, "T2").n).toBe(0);
  });
});
