import { describe, it, expect } from "vitest";
import { intradaySeries } from "../assets/asset-pop.js";
import { sessReturns } from "../assets/sess-window.js";

// Caso 0 (14/12/2026, foto do usuário: Investing NQ mar/27 26.712 +0,42% contra o ajuste de 26.599; o app mostrava
// o 1D a partir da meia-noite e a ficha "Pregão 0,0%"). Sessão da CME: abre às 18:00 de NY do dia anterior.
const NY = -18000; // dezembro: NY = UTC−5
const at = (iso) => Date.parse(`${iso}-05:00`) / 1000;
const t = [at("2026-12-11T16:50:00"), at("2026-12-11T16:55:00"), at("2026-12-13T18:10:00"), at("2026-12-13T23:55:00"), at("2026-12-14T00:00:00"), at("2026-12-14T03:55:00")]; // prettier-ignore
const c = [26610, 26599, 26664.75, 26697, 26697.5, 26698.5];
const J = { symbol: "NQ=F", fut: "NQH27", gmtoffset: NY, bars: { t, c, s: t.map(() => "reg") } };
const live = { p: 26712, pc: 26599, t: at("2026-12-14T03:58:00") };

describe("futuro: 1D começa na abertura da sessão da CME (18h de NY)", () => {
  it("1D inclui a noite de domingo e a ficha mede contra o ajuste anterior", () => {
    const s = intradaySeries(J, 1, live, at("2026-12-14T04:00:00"));
    expect(s.labels[0]).toBe("18:10");
    expect(s.close.slice(0, 4)).toEqual([26664.75, 26697, 26697.5, 26698.5]);
    expect(s.ref).toBe(26599);
    expect(s.regRef).toBe(26599);
    const r = sessReturns(s.close, s.sess, s.regRef ?? s.ref);
    expect(r.reg).toBeCloseTo(26712 / 26599 - 1, 6); // +0,42%, igual ao cabeçalho e ao Investing
    expect(r.post).toBe(null); // preço ao vivo de madrugada não vira "pós" num futuro
    expect(new Set(s.sess)).toEqual(new Set(["reg"]));
  });
  it("ação segue com o dia do calendário (sem mudança)", () => {
    const J2 = { ...J, symbol: "QQQ", fut: undefined };
    const s = intradaySeries(J2, 1, null, at("2026-12-14T04:00:00"));
    expect(s.labels[0]).toBe("00:00");
  });
});

describe("ação no pré: ficha Pré contra o fechamento oficial (regP), não a barra das 15:55", () => {
  it("regRef = regP quando o fechamento oficial é anterior ao dia mostrado", () => {
    const t2 = [at("2026-12-11T15:55:00"), at("2026-12-11T16:05:00"), at("2026-12-14T04:00:00"), at("2026-12-14T04:50:00")]; // prettier-ignore
    const J2 = { symbol: "QQQ", gmtoffset: NY, bars: { t: t2, c: [640.41, 640.9, 642, 643.41], s: ["reg", "post", "pre", "pre"] } }; // prettier-ignore
    const q = { p: 643.41, pc: 640.57, regP: 640.57, regT: at("2026-12-11T16:00:00"), t: at("2026-12-14T04:50:00") }; // prettier-ignore
    const s = intradaySeries(J2, 1, q, at("2026-12-14T04:51:00"));
    expect(s.regRef).toBe(640.57);
    expect(sessReturns(s.close, s.sess, s.regRef).pre).toBeCloseTo(643.41 / 640.57 - 1, 6);
    // sem regP (modo On): segue a barra regular anterior
    expect(intradaySeries(J2, 1, { p: 643.41, pc: 632.6 }, at("2026-12-14T04:51:00")).regRef).toBe(640.41); // prettier-ignore
  });
});
