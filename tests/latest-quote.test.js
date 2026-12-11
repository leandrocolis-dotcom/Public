import { describe, expect, it } from "vitest";
import { latestQuote } from "../assets/asset-pop.js";

describe("latestQuote (fim do gráfico com pré/pós/noite)", () => {
  const q = { p: 86.27, t: 1000, pc: 76.64, xp: 87.27, xt: 2000 };
  it("pós mais novo que o regular vence", () => expect(latestQuote(q).p).toBe(87.27));
  it("noite mais nova vence o pós", () =>
    expect(latestQuote(q, { xp: 88.1, at: 3000_000 }).p).toBe(88.1));
  it("pós: pc segue o fechamento oficial", () => expect(latestQuote(q).pc).toBe(76.64));
  it("noite: referência = último fechamento regular", () =>
    expect(latestQuote(q, { xp: 88.1, at: 3000_000, regP: 86.27 }).pc).toBe(86.27));
  it("pré: referência = último fechamento regular", () =>
    expect(latestQuote({ ...q, xk: "pre" }).pc).toBe(86.27));
  it("sem extendido = regular", () => expect(latestQuote({ p: 5, t: 10, pc: 4 }).p).toBe(5));
});

import { withLatestDay } from "../assets/asset-pop.js";
describe("withLatestDay (gráficos diários)", () => {
  const d = { dates: ["2026-12-09", "2026-12-10"], close: [80, 86.27] };
  it("noite de 11/12 entra como ponto novo", () => {
    const r = withLatestDay(d, { p: 88.27, t: Date.parse("2026-12-11T07:54:00Z") / 1000 });
    expect(r.dates.at(-1)).toBe("2026-12-11");
    expect(r.close.at(-1)).toBe(88.27);
  });
  it("pós do mesmo dia troca o último ponto", () => {
    const r = withLatestDay(d, { p: 87.27, t: Date.parse("2026-12-10T23:00:00Z") / 1000 });
    expect(r.close).toEqual([80, 87.27]);
  });
});

import { overlayNight } from "../assets/quote-hub.js";
describe("overlayNight (tabelas na madrugada)", () => {
  const night = { at: 3000_000, q: { TECS: { xp: 88.27, regP: 86.27 } } };
  it("entra como estendido noite", () => {
    const r = overlayNight(
      { p: 86.27, t: 1000, pc: 76.64, xp: 87.27, xt: 2000, xk: "post" },
      "TECS",
      night,
    );
    expect([r.xk, r.xp, r.xt]).toEqual(["night", 88.27, 3000]);
  });
  it("pós mais novo fica", () =>
    expect(overlayNight({ p: 1, xp: 2, xt: 4000 }, "TECS", night).xp).toBe(2));
  it("sem noite = igual", () => expect(overlayNight({ p: 1 }, "QQQ", night)).toEqual({ p: 1 }));
});

describe("latestQuote com noite vinda da central", () => {
  it("xk noite: referência = último fechamento regular", () => {
    const r = latestQuote({ p: 86.27, t: 1000, pc: 76.64, xk: "night", xp: 88.27, xt: 3000 });
    expect([r.p, r.pc]).toEqual([88.27, 86.27]);
  });
});

describe("referência oficial da noite (regP)", () => {
  it("usa regP mesmo se o p do canal for outro", () => {
    const night = { at: 3000_000, q: { QQQ: { xp: 625.29, regP: 632.6 } } };
    const r = latestQuote(overlayNight({ p: 625.7, t: 2500, pc: 653.69 }, "QQQ", night));
    expect([r.p, r.pc]).toEqual([625.29, 632.6]);
  });
});
