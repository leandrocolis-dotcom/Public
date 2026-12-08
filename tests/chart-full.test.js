import { describe, expect, it } from "vitest";
import { isTap } from "../assets/chart-full.js";

describe("isTap", () => {
  it("toque curto e parado conta", () => {
    expect(isTap({ x: 10, y: 10, t: 0 }, { x: 14, y: 12, t: 200 })).toBe(true);
  });
  it("arrasto ou toque longo não conta", () => {
    expect(isTap({ x: 10, y: 10, t: 0 }, { x: 40, y: 10, t: 100 })).toBe(false);
    expect(isTap({ x: 10, y: 10, t: 0 }, { x: 10, y: 10, t: 900 })).toBe(false);
    expect(isTap(null, { x: 0, y: 0, t: 0 })).toBe(false);
  });
});
