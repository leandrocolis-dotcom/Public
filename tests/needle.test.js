import { describe, expect, it } from "vitest";
import { needleScore } from "../assets/needle.js";

describe("needleScore", () => {
  it("subida limpa e firme = nota alta", () => {
    const r = needleScore({ slope: { pctH: 0.6, r2: 0.9 }, side: { score: 10, level: "anda" }, stars: 9, res: 0.008, U: 60 }); // prettier-ignore
    expect(r.nota).toBeGreaterThanOrEqual(9);
  });
  it("lateral fica no máximo 3", () => {
    const r = needleScore({ slope: { pctH: 0.6, r2: 0.9 }, side: { score: 80, level: "lateral" }, stars: 9, res: 0.01, U: 60 }); // prettier-ignore
    expect(r.nota).toBeLessThanOrEqual(3);
  });
  it("caindo fica no máximo 3", () => {
    expect(needleScore({ slope: { pctH: -0.4, r2: 0.9 }, stars: 9, res: 0.01 }).nota).toBeLessThanOrEqual(3); // prettier-ignore
  });
  it("sem dados suficientes: null", () => expect(needleScore({ U: 10 })).toBeNull());
});
