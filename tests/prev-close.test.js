import { describe, expect, it } from "vitest";
import { dayBase, fixPrevClose, pcChecked } from "../assets/prev-close.js";
import { applyPrevClose } from "../api/quotes.js";
import { offQuote } from "../assets/offmarket.js";
import { pulseTiles } from "../assets/home-view.js";
import { applyLiveToFlow } from "../assets/live.js";

const sec = (iso) => Date.parse(iso) / 1000;
const NY = "America/New_York";
// barras diárias reais do Yahoo em 31/12/2026 (NQH27): 28/12, 29/12, 30/12 e a de hoje em formação
const nq = {
  tz: NY,
  t: ["2026-12-28T05:00Z", "2026-12-29T05:00Z", "2026-12-30T05:00Z", "2026-12-31T05:00Z"].map(sec),
  c: [28184.75, 28020.75, 27819.25, 27662.5],
};
const day = (q) => (q.p / q.pc - 1) * 100;

describe("fechamento anterior um pregão atrasado na fonte", () => {
  it("caso do usuário: NQ 31/12 usa o ajuste de 30/12 (o do Investing), não o de 29/12", () => {
    const q = { p: 27641.25, pc: 28020.75, t: sec("2026-12-31T12:30:22Z") };
    expect(day(q)).toBeCloseTo(-1.35, 2);
    const quotes = applyPrevClose({ "NQH27.CME": q }, () => nq);
    expect(quotes["NQH27.CME"]).toMatchObject({ pc: 27819.25, pcFix: "2026-12-29" });
    expect(day(quotes["NQH27.CME"])).toBeCloseTo(-0.64, 2);
  });
  it("bolsa de fora: data da sessão no fuso dela (Hong Kong)", () => {
    const hk = {
      tz: "Asia/Hong_Kong",
      t: ["2026-12-29T01:30Z", "2026-12-30T01:30Z", "2026-12-31T01:30Z"].map(sec),
      c: [22496.09, 22723.81, 22773.48],
    };
    const q = { p: 22773.48, pc: 22496.1, t: sec("2026-12-31T04:08Z") };
    expect(fixPrevClose("^HSI", q, hk)).toEqual({ pc: 22723.81, from: "2026-12-29" });
  });
  it("pc certo não muda; índice dos EUA no pré segue medindo o pregão de ontem", () => {
    const ok = { p: 27662.5, pc: 27819.25, t: sec("2026-12-31T12:04Z") };
    expect(fixPrevClose("NQH27.CME", ok, nq)).toBeNull();
    const spx = {
      tz: NY,
      t: ["2026-12-28T14:30Z", "2026-12-29T14:30Z", "2026-12-30T14:30Z"].map(sec),
      c: [7418.97, 7393.4, 7331.44],
    };
    const q = { p: 7331.44, pc: 7393.4, t: sec("2026-12-30T21:31Z") };
    expect(fixPrevClose("^GSPC", q, spx)).toBeNull();
  });
  it("sem prova (pc não é de pregão nenhum) fica o do Yahoo; ação, ETF e câmbio não entram", () => {
    const q = { p: 27662.5, pc: 27900, t: sec("2026-12-31T12:04Z") };
    expect(fixPrevClose("NQH27.CME", q, nq)).toBeNull();
    expect(["SPY", "EWW", "PETR4.SA", "BRL=X", "BTC-USD"].some(pcChecked)).toBe(false);
    expect(["^HSI", "000001.SS", "NQ=F", "CLG27.NYM"].every(pcChecked)).toBe(true);
    expect(fixPrevClose("NQH27.CME", q, null)).toBeNull();
  });
  it("noite: sessão das 18:00 é a do dia seguinte e a barra da noite não vale como ajuste", () => {
    const t = sec("2026-12-31T00:30Z"); // 19:30 de 30/12 em NY = sessão de 31/12
    expect(fixPrevClose("NQH27.CME", { p: 27800, pc: 28020.75, t }, nq)?.pc).toBe(27819.25);
    const eve = { ...nq, t: [nq.t[0], nq.t[1], sec("2026-12-30T23:00Z")], c: [28184.75, 28020.75, 27800] }; // prettier-ignore
    // ajuste de 30/12 ausente e pc = 29/12: sem variação (nunca a de dois pregões)
    expect(fixPrevClose("NQH27.CME", { p: 27800, pc: 28020.75, t }, eve)).toEqual({ pc: null, from: "2026-12-29" }); // prettier-ignore
    // o Yahoo já virou o pc: vale o dele
    expect(fixPrevClose("NQH27.CME", { p: 27800, pc: 27819.25, t }, eve)).toBeNull();
  });
  it("feriado dos EUA à noite (sem ajuste no dia) e barra vazia: o pc do Yahoo não é apagado", () => {
    // 18/01/2027 é feriado (Martin Luther King): a sessão das 18:00 mede contra sexta 15/01
    const wk = { tz: NY, t: ["2027-01-14T05:00Z", "2027-01-15T05:00Z", "2027-01-18T23:00Z"].map(sec), c: [100, 101, 102] }; // prettier-ignore
    expect(fixPrevClose("ESH27.CME", { p: 102, pc: 101, t: sec("2027-01-19T01:00Z") }, wk)).toBeNull(); // prettier-ignore
    const nul = {
      tz: "Asia/Taipei",
      t: ["2026-12-29T01:00Z", "2026-12-30T01:00Z"].map(sec),
      c: [100, null],
    };
    expect(fixPrevClose("^TWII", { p: 102, pc: 100, t: sec("2026-12-31T03:00Z") }, nul)).toBeNull();
  });
  it("domingo à noite: anterior é o de sexta", () => {
    const wk = { tz: NY, t: ["2026-12-10T05:00Z", "2026-12-11T05:00Z", "2026-12-13T23:00Z"].map(sec), c: [100, 101, 102] }; // prettier-ignore
    const q = { p: 102, pc: 100, t: sec("2026-12-14T01:00Z") };
    // a barra de domingo à noite é a sessão nova: não há buraco, sexta já está nas barras
    expect(fixPrevClose("ESH27.CME", q, wk)).toEqual({ pc: 101, from: "2026-12-10" });
  });
});

describe("pré do próprio ativo × futuro parado", () => {
  const spy = { p: 729.61, pc: 736.27, t: sec("2026-12-30T21:00Z"), xk: "pre", xp: 727.05, xt: sec("2026-12-31T12:43:54Z") }; // prettier-ignore
  const es = (iso) => ({ p: 7357.5, pc: 7391.5, t: sec(iso) });
  it("negócio do SPY mais novo que o do futuro: vale o do SPY", () => {
    const o = offQuote("SPY", spy, { "ES=F": es("2026-12-31T12:04:51Z") });
    expect(o).toMatchObject({ offSrc: "pre", p: 727.05 });
    expect((o.p / o.regP - 1) * 100).toBeCloseTo(-0.35, 2);
  });
  it("futuro mais novo segue valendo", () => {
    expect(offQuote("SPY", spy, { "ES=F": es("2026-12-31T12:50Z") }).offSrc).toBe("fut");
  });
});

describe("preço de hoje das bolsas do Oriente em dia de meio pregão", () => {
  it("Hang Seng fechado às 12:08 de lá (23:08 de NY da véspera) entra na linha de hoje", () => {
    const t = { dates: ["2026-12-29", "2026-12-30"], close: { SPY: [736.27, 729.61], "^HSI": [22496.09, 22723.81] }, last_real: {} }; // prettier-ignore
    const quotes = {
      SPY: { p: 727, pc: 736.27, regP: 729.61, regT: sec("2026-12-30T21:00Z"), t: sec("2026-12-31T12:43Z") }, // prettier-ignore
      "^HSI": { p: 22773.48, pc: 22723.81, t: sec("2026-12-31T04:08Z") },
    };
    const s = applyLiveToFlow(t, { quotes }).table.close["^HSI"];
    expect(s).toEqual([22496.09, 22723.81, 22773.48]);
  });
});

describe("achados do teste independente (31/12/2026)", () => {
  it("modo Off: o pregão de hoje de Hong Kong não apaga o fechamento de ontem", () => {
    const t = { dates: ["2026-12-29", "2026-12-30"], close: { SPY: [736.27, 729.61], "^HSI": [22496.09, 22723.81] }, last_real: {} }; // prettier-ignore
    const raw = { p: 22773.48, pc: 22723.81, t: sec("2026-12-31T04:08Z"), ms: "POSTPOST" };
    const quotes = {
      SPY: { p: 727, pc: 736.27, regP: 729.61, regT: sec("2026-12-30T21:00Z"), t: sec("2026-12-31T12:43Z") }, // prettier-ignore
      "^HSI": offQuote("^HSI", raw, { "^HSI": raw }, sec("2026-12-31T12:43Z")),
    };
    expect(quotes["^HSI"].regP).toBe(22773.48);
    const want = [22496.09, 22723.81, 22773.48];
    expect(applyLiveToFlow(t, { quotes }).table.close["^HSI"]).toEqual(want);
    // base do app ainda sem o pregão de 30/12 (robô atrasado)
    const old = {
      dates: ["2026-12-29"],
      close: { SPY: [736.27], "^HSI": [22496.09] },
      last_real: {},
    };
    expect(applyLiveToFlow(old, { quotes }).table.close["^HSI"]).toEqual(want);
  });
  it("Início no pré: SPY mede contra o fechamento de ontem, não de anteontem", () => {
    const raw = { p: 729.61, pc: 736.27, t: sec("2026-12-30T21:00Z"), xk: "pre", xp: 727.05, xt: sec("2026-12-31T12:43Z") }; // prettier-ignore
    const q = offQuote("SPY", raw, { SPY: raw });
    expect(pulseTiles({ SPY: q })[0].c * 100).toBeCloseTo(-0.35, 2);
    // pós do mesmo dia: segue o dia inteiro (pc)
    const post = offQuote("SPY", { ...raw, xk: "post", xt: sec("2026-12-30T22:00Z") }, {});
    expect(dayBase(post)).toBe(736.27);
    // pregão (modo On): pc
    expect(dayBase({ p: 727, pc: 729.61, t: sec("2026-12-31T16:00Z") })).toBe(729.61);
  });
  it("índice parado na fonte (Euro Stoxx) volta para a data do último pregão de verdade", () => {
    const b = {
      tz: "Europe/Zurich",
      t: ["2026-12-29T08:00Z", "2026-12-30T08:00Z", "2026-12-31T12:29Z"].map(sec),
      c: [6296.88, 6311.32, 6311.32],
    };
    const q = { p: 6311.32, pc: 6296.88, t: sec("2026-12-31T12:29Z"), ms: "CLOSED" };
    const r = applyPrevClose({ "^STOXX50E": q }, () => b)["^STOXX50E"];
    expect(r).toMatchObject({ pc: 6296.88, t: b.t[1] });
    expect(r.pcFix).toBeUndefined();
  });
});
