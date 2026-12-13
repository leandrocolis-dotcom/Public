// Conferência dos indicadores do app contra a biblioteca Python `ta` (skill .claude/skills/ta).
// Os valores de referência em tests/fixtures/ta-reference.json foram gerados com a `ta` sobre 300 pregões
// de SPY, NVDA e SOXL (data/hist), lidos nas barras 150, 200, 250 e 299 (já aquecidas: ≥ 4n).
// Se este teste falhar, alguém mudou a semente/alisamento de Wilder, as bandas ou o ADX.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { rsi, bollinger } from "../assets/chart-ta.js";
import { atrSeries } from "../assets/rsi-context.js";
import { atr, adx } from "../assets/ta.js";
import { adx as adxStrong } from "../assets/strong-trend.js";

const REF = JSON.parse(readFileSync(new URL("./fixtures/ta-reference.json", import.meta.url)));
const TOL = 0.02; // IFR/ATR: a ta semeia o alisamento diferente (dif. < 0,01 após ~100 barras)

describe.each(Object.entries(REF))("indicadores × biblioteca ta · %s", (_s, d) => {
  const { h, l, c, idx } = d;
  const at = (arr) => idx.map((i) => arr[i]);

  it("IFR 14 (Wilder)", () => {
    at(rsi(c, 14)).forEach((v, k) => expect(Math.abs(v - d.rsi[k])).toBeLessThan(TOL));
  });
  it("ATR 14 (rsi-context e ta.js)", () => {
    at(atrSeries(h, l, c, 14)).forEach((v, k) => expect(Math.abs(v - d.atr[k])).toBeLessThan(TOL));
    at(atr(h, l, c, 14)).forEach((v, k) => expect(Math.abs(v - d.atr[k])).toBeLessThan(TOL));
  });
  it("Bollinger 20,2 (desvio populacional)", () => {
    const b = bollinger(c, 20, 2);
    at(b.up).forEach((v, k) => expect(Math.abs(v - d.bbUp[k])).toBeLessThan(1e-3));
    at(b.dn).forEach((v, k) => expect(Math.abs(v - d.bbLo[k])).toBeLessThan(1e-3));
  });
  it("ADX 14 e ±DI (ta.js)", () => {
    const a = adx(h, l, c, 14);
    at(a.adx).forEach((v, k) => expect(Math.abs(v - d.adx[k])).toBeLessThan(1e-3));
    at(a.pdi).forEach((v, k) => expect(Math.abs(v - d.pdi[k])).toBeLessThan(1e-3));
    at(a.mdi).forEach((v, k) => expect(Math.abs(v - d.mdi[k])).toBeLessThan(1e-3));
  });
  it("ADX 14 de strong-trend.js (último ponto)", () => {
    const last = idx.length - 1;
    const s = adxStrong(h, l, c, 14);
    expect(Math.abs(s.adx - d.adx[last])).toBeLessThan(1e-3);
    expect(Math.abs(s.pdi - d.pdi[last])).toBeLessThan(1e-3);
    expect(Math.abs(s.ndi - d.mdi[last])).toBeLessThan(1e-3);
  });
});
