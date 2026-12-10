import { describe, expect, it } from "vitest";
import { stopK, suggestStop } from "../assets/ifr-stop.js";

const rd = (o) => ({ ok: true, side: 1, reg: { score: 20 }, mom: { score: 10 }, exh: { score: 10, side: 1 }, corr: { score: 10 }, ...o }); // prettier-ignore

describe("stop por intensidade", () => {
  it("folga na tendência forte, aperta na exaustão", () => {
    expect(stopK(rd({ reg: { score: 60 }, mom: { score: 40 } })).k).toBe(2.5);
    expect(stopK(rd()).k).toBe(2);
    expect(stopK(rd({ exh: { score: 55, side: 1 } })).k).toBe(1.25);
    expect(stopK(rd(), "EXAUSTAO").k).toBe(0.75);
    expect(stopK(rd({ side: -1 })).k).toBe(1);
  });
  it("nunca desce e só sugere subir com ganho relevante", () => {
    const a = suggestStop({ high: 100, atr: 1, cur: 99.5, read: rd() }); // 98 < 99,5
    expect(a.stop).toBe(99.5);
    expect(a.raise).toBe(false);
    const b = suggestStop({ high: 102, atr: 1, cur: 99.5, entry: 99, read: rd(), st: "EXAUSTAO" }); // 101,25
    expect(b.stop).toBe(101.25);
    expect(b.raise).toBe(true);
    expect(b.gain).toBeCloseTo(2.25);
  });
});
