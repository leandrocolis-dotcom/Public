import { describe, it, expect } from "vitest";
import { realQuotes } from "../assets/dash.js";

describe("Visão geral: só preço real (sem estimativa)", () => {
  it("estimado pelo futuro volta ao último negócio do próprio ativo", () => {
    const q = realQuotes({
      XLK: { p: 101, regP: 100, regT: 10, offSrc: "fut~", offFut: "NQ=F" },
      XLY: { p: 51, regP: 50, regT: 10, offSrc: "fut~", xp: 50.3, xk: "post", xt: 20 },
      SPY: { p: 600, regP: 590, regT: 10, offSrc: "fut" },
      XLV: { p: 80.2, regP: 80, regT: 10, offSrc: "night" },
      "ES=F": { p: 7000 },
    });
    expect(q.XLK).toMatchObject({ p: 100, offSrc: "reg" });
    expect(q.XLY).toMatchObject({ p: 50.3, offSrc: "post" });
    expect(q.SPY).toMatchObject({ p: 590, offSrc: "reg" });
    expect(q.XLV.p).toBe(80.2);
    expect(q["ES=F"].p).toBe(7000);
  });
});
