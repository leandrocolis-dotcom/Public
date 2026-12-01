import { describe, expect, it } from "vitest";
import { clamp, fin, mean, meanOrNull, sgn, toNum } from "../assets/num-util.js";

describe("num-util", () => {
  it("fin só aceita número finito", () => {
    expect([fin(1), fin(NaN), fin(Infinity), fin("1"), fin(null)]).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
  });
  it("toNum converte texto e devolve null no vazio", () => {
    expect([toNum("1.5"), toNum(""), toNum(null), toNum("x"), toNum(0)]).toEqual([
      1.5,
      null,
      null,
      null,
      0,
    ]);
  });
  it("mean (vazia → NaN) e meanOrNull (vazia → null)", () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(mean([])).toBeNaN();
    expect(meanOrNull([])).toBeNull();
  });
  it("sgn e clamp", () => {
    expect([sgn(2), sgn(-2), sgn(0)]).toEqual(["+", "−", ""]);
    expect([clamp(2), clamp(-3), clamp(0.5), clamp(150, -100, 100)]).toEqual([1, -1, 0.5, 100]);
  });
});
