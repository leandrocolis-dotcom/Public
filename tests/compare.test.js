import { describe, expect, it } from "vitest";
import { CMP_MAX, addCmp, alignTo, buildCompare, cmpList, commonStart, rebaseAt, withCmp } from "../assets/compare.js"; // prettier-ignore

// Dados sintéticos (repositório público).
describe("comparação de ativos", () => {
  it("alinha pelo último preço sem interpolar e null antes do 1º", () => {
    expect(alignTo([10, 20, 30, 40], [15, 30], [100, 110])).toEqual([null, 100, 110, 110]);
    expect(alignTo(["2026-01-02", "2026-01-05"], ["2026-01-01", "2026-01-05"], [5, 6])).toEqual([5, 6]); // prettier-ignore
    expect(alignTo([1, 2], [], [])).toEqual([null, null]);
  });

  it("base = 1º ponto em que todos têm preço; % a partir dali", () => {
    const rows = [
      [100, 110, 121, 99],
      [null, 50, 55, 45],
    ];
    expect(commonStart(rows)).toBe(1);
    const p = rebaseAt(rows, 1);
    expect(p[0][0]).toBeNull();
    expect(p[0][1]).toBe(0);
    expect(p[1][1]).toBe(0);
    expect(p[0][2]).toBeCloseTo(10, 10);
    expect(p[1][3]).toBeCloseTo(-10, 10);
    // zoom: rebase no 1º ponto visível
    expect(rebaseAt(rows, commonStart(rows, 2))[0][3]).toBeCloseTo((99 / 121 - 1) * 100, 10);
  });

  it("confere com o rebase de referência (pandas: s / s.iloc[base] - 1)", () => {
    // pandas: df.ffill() alinhado ao índice do principal; base = df.dropna().index[0]
    const cmp = buildCompare("AAA", { t: [1, 2, 3, 4, 5], c: [10, 11, 12, 11, 13] }, [
      { sym: "BBB", t: [2, 4], c: [20, 30] },
      { sym: "CCC", t: [9], c: [1] },
    ]);
    expect(cmp.syms).toEqual(["AAA", "BBB"]);
    expect(cmp.missing).toEqual(["CCC"]);
    expect(cmp.base).toBe(1);
    expect(cmp.pct[0].map((v) => (v === null ? null : +v.toFixed(6)))).toEqual([null, 0, 9.090909, 0, 18.181818]); // prettier-ignore
    expect(cmp.pct[1].map((v) => (v === null ? null : +v.toFixed(6)))).toEqual([null, 0, 0, 50, 50]); // prettier-ignore
  });

  it("lista por ativo: até 5, sem repetido nem o próprio, apelidos da Watchlist", () => {
    const r = addCmp(["QQQ"], "qqq, spy BRK.B vix", "SNDQ");
    expect(r.added).toEqual(["SPY", "BRK-B", "^VIX"]);
    expect(r.skipped).toEqual(["QQQ"]);
    const full = addCmp(r.list, "A B C SNDQ", "SNDQ");
    expect(full.list).toHaveLength(CMP_MAX);
    expect(full.skipped).toEqual(["B", "C", "SNDQ"]);
    const prefs = { apCmp: withCmp({}, "SNDQ", full.list) };
    expect(cmpList(prefs, "SNDQ")).toEqual(full.list);
    expect(cmpList(prefs, "XYZ")).toEqual([]);
    expect(withCmp(prefs, "SNDQ", [])).toEqual({});
  });
});
