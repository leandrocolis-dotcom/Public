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

// Caso 0 (14/12/2026, ~04:50 de NY, pré): o modo Off troca o p do QQQ pelo preço estimado pelo NQ (642,95) e guarda
// o fechamento real em regP (640,57, sexta); o pc do Yahoo ainda é de quinta (632,6). A janela mostrava 643,41
// +0,07% (contra o estimado) e o certo é +0,44% (contra sexta), como no Investing e nas tabelas.
describe("latestQuote com cotação do modo Off (p estimado pelo futuro)", () => {
  const at = (iso) => Date.parse(iso) / 1000;
  const off = {
    p: 642.95,
    t: at("2026-12-14T09:58:00Z"),
    pc: 632.6,
    regP: 640.57,
    regT: at("2026-12-11T21:00:00Z"),
    offSrc: "fut",
    xk: "pre",
    xp: 643.41,
    xt: at("2026-12-14T09:50:20Z"),
  };
  it("pré: preço real do pré contra o último fechamento regular (regP)", () => {
    const r = latestQuote({ ...off, t: at("2026-12-14T09:49:00Z") });
    expect([r.p, r.pc]).toEqual([643.41, 640.57]);
  });
  it("futuro mais novo que o pré: estimado contra o fechamento de sexta, nunca o pc de quinta", () => {
    const r = latestQuote(off);
    expect([r.p, r.pc]).toEqual([642.95, 640.57]);
  });
  it("pós do mesmo dia (estimado pelo futuro): segue a convenção do pós (pc oficial)", () => {
    const r = latestQuote({ ...off, xp: null, xk: null, regT: at("2026-12-14T21:00:00Z"), t: at("2026-12-14T22:00:00Z"), pc: 640.57, regP: 645 }); // prettier-ignore
    expect(r.pc).toBe(640.57);
  });
});
