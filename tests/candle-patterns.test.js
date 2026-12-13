import { describe, expect, it } from "vitest";
import { patternsAt } from "../scripts/candle-reversal-study.mjs";

/** 12 barras neutras (corpo 1) e depois as barras do padrão. */
function mk(extra) {
  const b = { o: [], h: [], l: [], c: [] };
  for (let i = 0; i < 12; i++) {
    b.o.push(100);
    b.c.push(101);
    b.h.push(101.5);
    b.l.push(99.5);
  }
  for (const [o, h, l, c] of extra) {
    b.o.push(o);
    b.h.push(h);
    b.l.push(l);
    b.c.push(c);
  }
  return b;
}

describe("padrões de candle (definições simples)", () => {
  it("martelo: corpo pequeno, sombra inferior longa, sem sombra superior", () => {
    const b = mk([[100, 100.25, 98, 100.2]]);
    expect(patternsAt(b, b.c.length - 1)).toContain("HAMMER");
  });
  it("estrela cadente: espelho do martelo", () => {
    const b = mk([[100, 102.5, 99.95, 100.2]]);
    expect(patternsAt(b, b.c.length - 1)).toContain("SHOOT");
  });
  it("engolfo altista e baixista", () => {
    let b = mk([
      [101, 101.2, 99.8, 100],
      [99.9, 102.5, 99.8, 102],
    ]);
    expect(patternsAt(b, b.c.length - 1)).toContain("ENGULF_UP");
    b = mk([
      [100, 101.2, 99.9, 101],
      [101.1, 101.3, 98.8, 99],
    ]);
    expect(patternsAt(b, b.c.length - 1)).toContain("ENGULF_DN");
  });
  it("sem padrão em barra comum", () => {
    const b = mk([[100, 101.5, 99.5, 101]]);
    expect(patternsAt(b, b.c.length - 1)).toEqual([]);
  });
});
