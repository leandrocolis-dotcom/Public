import { describe, expect, it } from "vitest";
import { entryScore, strongDown } from "../assets/ifr-rank.js";

const rd = (o) => ({ ok: true, side: 1, reg: { score: 60 }, mom: { score: 50 }, exh: { score: 10, side: 1 }, corr: { score: 10 }, values: { m5: { v: 58 } }, ...o }); // prettier-ignore

describe("nota de entrada", () => {
  it("alta limpa > alta esticada > queda", () => {
    const good = entryScore({ read: rd(), sm: { st: "RETOMADA" }, entry: true, tr: { key: "up" }, band: { key: "up" } }).score; // prettier-ignore
    const tired = entryScore({ read: rd({ exh: { score: 80, side: 1 }, values: { m5: { v: 78 } } }), sm: { st: "EXAUSTAO" } }).score; // prettier-ignore
    const down = entryScore({ read: rd({ side: -1, reg: { score: -60 }, mom: { score: -50 }, values: { m5: { v: 35 } } }), sm: { st: "NORMAL" }, tr: { key: "down" }, band: { key: "down" } }).score; // prettier-ignore
    expect(good).toBeGreaterThan(80);
    expect(good).toBeGreaterThan(tired);
    expect(tired).toBeGreaterThan(down);
    expect(down).toBeLessThan(30);
  });
  it("sem tendência curta e faixa (partes novas) a nota fica menos extrema, não inverte", () => {
    const down0 = entryScore({ read: rd({ side: -1, reg: { score: -60 }, mom: { score: -50 }, values: { m5: { v: 35 } } }), sm: { st: "NORMAL" } }).score; // prettier-ignore
    expect(down0).toBeLessThan(40);
  });
  it("sem leitura não inventa nota", () => {
    expect(entryScore({ read: { ok: false } }).score).toBeNull();
  });
  it("queda forte", () => {
    expect(strongDown(rd({ side: -1, reg: { score: -60 }, mom: { score: -40 } }))).toBe(true);
    expect(strongDown(rd())).toBe(false);
    expect(strongDown(rd({ side: 0, reg: { score: -35 } }), "REVERSAO")).toBe(true);
  });
});
