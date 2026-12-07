import { describe, expect, it } from "vitest";
import { slopeOf } from "../assets/slope.js";

const t = Array.from({ length: 24 }, (_, i) => 1e9 + i * 300);
describe("slopeOf", () => {
  it("reta perfeita: 1%/h e confiança alta", () => {
    const c = t.map((x) => 100 * 1.01 ** ((x - t[0]) / 3600));
    const r = slopeOf(t, c);
    expect(r.pctH).toBeCloseTo(1, 6);
    expect(r.r2).toBeCloseTo(1, 6);
    expect(r.level).toBe("alta");
  });
  it("vai e volta: confiança baixa", () => {
    const c = t.map((_, i) => 100 + (i % 2 ? 1 : -1));
    expect(slopeOf(t, c).level).toBe("baixa");
  });
  it("janela de 3 h: só as últimas 3 h; curta demais avisa", () => {
    const tt = Array.from({ length: 73 }, (_, i) => 1e9 + i * 300); // 6 h
    const c = tt.map((x, i) => (i < 37 ? 100 : 100 * 1.02 ** ((x - tt[36]) / 3600)));
    expect(slopeOf(tt, c, 3).pctH).toBeCloseTo(2, 6);
    expect(slopeOf(tt.slice(0, 25), c.slice(0, 25), 3).short).toBe(true);
  });
  it("poucas barras: null", () => expect(slopeOf(t.slice(0, 3), [1, 2, 3])).toBeNull());
});
