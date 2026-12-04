import { describe, expect, it } from "vitest";
import { brFxOpen, parsePtax, ptaxUrl, usdBrl } from "../assets/fx-rate.js";
import { fxLineHtml } from "../assets/btg.js";

const daily = { dates: ["2026-11-24", "2026-11-25", "2026-11-26"], close: [5.9, 5.8, 5.82] };
const at = (iso) => Date.parse(iso);
const q = (p, iso) => ({ p, t: at(iso) / 1000 });

describe("dólar da Carteira", () => {
  it("câmbio do Brasil: dias úteis 9h–18h de Brasília", () => {
    expect(brFxOpen(at("2026-11-26T12:00:00-03:00"))).toBe(true);
    expect(brFxOpen(at("2026-11-26T08:59:00-03:00"))).toBe(false);
    expect(brFxOpen(at("2026-11-26T18:00:00-03:00"))).toBe(false);
    expect(brFxOpen(at("2026-11-28T12:00:00-03:00"))).toBe(false); // sábado
  });
  it("aberto: preço ao vivo", () => {
    const r = usdBrl({ quote: q(5.75, "2026-11-26T11:58:00-03:00"), daily, nowMs: at("2026-11-26T12:00:00-03:00") }); // prettier-ignore
    expect(r).toMatchObject({ rate: 5.75, src: "live" });
  });
  it("depois das 18h: fechamento do próprio dia, ignorando o tique da noite", () => {
    const r = usdBrl({ quote: q(5.65, "2026-11-26T19:32:00-03:00"), daily, nowMs: at("2026-11-26T23:00:00-03:00") }); // prettier-ignore
    expect(r).toEqual({ rate: 5.82, src: "close", date: "2026-11-26" });
  });
  it("antes da abertura: fechamento do dia anterior, mesmo com barra de hoje", () => {
    const d = { dates: [...daily.dates, "2026-11-27"], close: [...daily.close, 5.7] };
    const r = usdBrl({ quote: q(5.7, "2026-11-27T08:30:00-03:00"), daily: d, nowMs: at("2026-11-27T08:45:00-03:00") }); // prettier-ignore
    expect(r).toEqual({ rate: 5.82, src: "close", date: "2026-11-26" });
  });
  it("aberto mas com cotação parada há mais de 30 min: fechamento anterior", () => {
    const r = usdBrl({ quote: q(5.75, "2026-11-27T09:01:00-03:00"), daily, nowMs: at("2026-11-27T10:00:00-03:00") }); // prettier-ignore
    expect(r).toMatchObject({ rate: 5.82, src: "close", date: "2026-11-26" });
  });
  it("fim de semana: fechamento de sexta", () => {
    const d = { dates: ["2026-11-26", "2026-11-27"], close: [5.82, 5.7] };
    expect(usdBrl({ daily: d, nowMs: at("2026-11-29T12:00:00-03:00") })).toMatchObject({ rate: 5.7, date: "2026-11-27" }); // prettier-ignore
  });
  it("sem dados: null", () => {
    expect(usdBrl({ nowMs: at("2026-11-26T23:00:00-03:00") })).toBeNull();
  });

  const ptax = [
    { date: "2026-12-02", rate: 5.5686 },
    { date: "2026-12-03", rate: 5.6011 },
  ];
  it("fechado: PTAX do dia útil anterior (não a de hoje, mesmo depois das 18h)", () => {
    const evening = usdBrl({ daily, ptax: [...ptax, { date: "2026-12-04", rate: 5.7 }], nowMs: at("2026-12-04T19:00:00-03:00") }); // prettier-ignore
    expect(evening).toEqual({ rate: 5.6011, src: "ptax", date: "2026-12-03", prev: 5.5686 });
    const morning = usdBrl({ daily, ptax, nowMs: at("2026-12-04T08:00:00-03:00") });
    expect(morning).toEqual({ rate: 5.6011, src: "ptax", date: "2026-12-03", prev: 5.5686 });
  });
  it("aberto: ao vivo vence a PTAX", () => {
    const r = usdBrl({ quote: q(5.62, "2026-12-04T10:59:00-03:00"), ptax, nowMs: at("2026-12-04T11:00:00-03:00") }); // prettier-ignore
    expect(r).toMatchObject({ rate: 5.62, src: "live" });
  });
  it("parsePtax: última cotação de cada dia, em ordem", () => {
    const j = { value: [
      { cotacaoVenda: 5.6, dataHoraCotacao: "2026-12-03 13:08:23.3" },
      { cotacaoVenda: 5.55, dataHoraCotacao: "2026-12-02 13:07:36.3" },
      { cotacaoVenda: 0, dataHoraCotacao: "2026-12-01 13:00:00" },
    ] }; // prettier-ignore
    expect(parsePtax(j)).toEqual([{ date: "2026-12-02", rate: 5.55 }, { date: "2026-12-03", rate: 5.6 }]); // prettier-ignore
    expect(ptaxUrl(at("2026-12-04T12:00:00-03:00"))).toContain("@dataFinalCotacao='12-04-2026'");
  });
  it("linha do câmbio embaixo do patrimônio", () => {
    expect(fxLineHtml({ fx: 5.6011, fxSrc: "ptax", fxDate: "2026-12-03" })).toContain(
      "PTAX 03/12/2026",
    );
    expect(fxLineHtml({ fx: 5.62, fxSrc: "live", fxAt: new Date(at("2026-12-04T10:59:00-03:00")) })).toContain("Dólar ao vivo · 10:59"); // prettier-ignore
    expect(fxLineHtml({ fx: null })).toBe("");
  });
  it("variação do dia entre parênteses: verde subiu, vermelho caiu", () => {
    const up = fxLineHtml({
      fx: 5.6011,
      fxSrc: "ptax",
      fxDate: "2026-12-03",
      fxChg: 5.6011 / 5.5686 - 1,
    });
    expect(up).toContain('<span class="pos">(+0,58%)</span>');
    const dn = fxLineHtml({ fx: 5.6, fxSrc: "live", fxAt: new Date(), fxChg: -0.0002 });
    expect(dn).toContain('<span class="neg">(−0,02%)</span>');
    expect(
      fxLineHtml({ fx: 5.6, fxSrc: "close", fxDate: "2026-12-03", fxChg: 0.01 }),
    ).not.toContain("(");
  });
});
