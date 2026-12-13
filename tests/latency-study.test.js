import { describe, expect, it } from "vitest";
import { retAt, slope } from "../scripts/latency-study.mjs";

describe("estudo de latência (peças puras)", () => {
  it("inclinação de uma reta exata", () => {
    expect(slope([0, 5, 10, 15], [1, 0.5, 0, -0.5])).toBeCloseTo(-0.1, 10);
  });
  it("retorno com atraso k: entra em i+k, sai fixo em i+6, e nunca cruza o dia", () => {
    const b = { c: [100, 101, 102, 103, 104, 105, 110, 111] };
    const meta = b.c.map(() => ({ date: "d1" }));
    expect(retAt(b, meta, 0, 0)).toBeCloseTo(0.1, 10); // 110/100 − 1
    expect(retAt(b, meta, 0, 2)).toBeCloseTo(110 / 102 - 1, 10);
    meta[6] = { date: "d2" };
    expect(retAt(b, meta, 0, 0)).toBeNull();
  });
});
