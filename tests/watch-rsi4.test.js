import { describe, it, expect } from "vitest";
import { passRsi4, rsi4Picks, rsiEntry, zoneOf } from "../assets/watch-rsi4.js";

describe("IFR 4 camadas", () => {
  it("zonas 30/50/70", () => {
    expect([12, 30, 49.9, 50, 69.9, 70, 100].map(zoneOf)).toEqual([
      "lo",
      "mlo",
      "mlo",
      "mhi",
      "mhi",
      "hi",
      "hi",
    ]);
    expect(zoneOf(null)).toBeNull();
  });
  it("prefs viram escolhas válidas", () => {
    expect(rsi4Picks({ watchR5: "lo", watchR60: "x", watchR1: "" })).toEqual({ m5: "lo" });
  });
  it("todas as camadas filtradas precisam passar; sem valor não passa", () => {
    const v = { m1: 25, m5: 28, m15: 55, m60: null };
    expect(passRsi4(v, {})).toBe(true);
    expect(passRsi4(v, { m5: "lo", m15: "bull" })).toBe(true);
    expect(passRsi4(v, { m5: "lo", m15: "hi" })).toBe(false);
    expect(passRsi4(v, { m60: "bull" })).toBe(false);
    expect(passRsi4({ m5: 100 }, { m5: "hi" })).toBe(true);
  });
  it("entrada: sem leitura = null; favorável com 5m abaixo de 70", () => {
    expect(rsiEntry(null)).toBeNull();
    const read = { ok: true, reg: { score: 40 }, mom: { score: 40 }, values: { m5: { v: 55 } } };
    expect(rsiEntry(read).ok).toBe(true);
    expect(rsiEntry({ ...read, values: { m5: { v: 75 } } }).ok).toBe(false);
    expect(rsiEntry({ ...read, reg: { score: -40 } }).ok).toBe(false);
  });
});

import { alignM5, frameValues, regOnly, rsiFramesOf } from "../assets/rsi-calc.js";
describe("motor único do IFR", () => {
  const t0 = 1765377000; // 9:30 NY
  const n = 400;
  const s5 = { t: Array.from({ length: n }, (_, i) => t0 - 86400 * 4 + i * 300), c: Array.from({ length: n }, (_, i) => 100 + Math.sin(i / 5) * 3 + i * 0.01), g: -18000 }; // prettier-ignore
  it("regOnly tira pré/pós", () => {
    expect(regOnly({ t: [1, 2, 3], c: [1, 2, 3], s: ["pre", "reg", "post"], g: 0 }).t).toEqual([2]);
  });
  it("valores e alinhamento usam a mesma conta", () => {
    const fr = rsiFramesOf(s5, null, s5.t.at(-1) + 600, { regular: false });
    const v = frameValues(fr);
    expect(v.m1).toBeNull();
    const al = alignM5(fr.m5, [...fr.m5.closed.t.slice(-3), 999]);
    expect(al.at(-1)).toBeNull();
    expect(al.at(-2)).toBeCloseTo(v.m5, 6);
  });
});
