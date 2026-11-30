// VIX real das horas estendidas (api/quotes grava gp/gt; assets/offmarket.js usa antes de qualquer estimativa).
import { describe, expect, it } from "vitest";
import { offQuote } from "../assets/offmarket.js";
import { vixGthWindow } from "../api/quotes.js";

const T = Date.parse("2026-12-01T13:00:00Z") / 1000; // terça 8:00 de NY
describe("VIX nas horas estendidas", () => {
  it("janela 3:15–9:30 de NY em dia de pregão", () => {
    expect(vixGthWindow(T * 1000)).toBe(true);
    expect(vixGthWindow(Date.parse("2026-12-01T07:00:00Z"))).toBe(false); // 2:00 NY
    expect(vixGthWindow(Date.parse("2026-12-01T15:00:00Z"))).toBe(false); // 10:00 NY (pregão)
    expect(vixGthWindow(Date.parse("2026-12-05T13:00:00Z"))).toBe(false); // sábado
  });
  it("gp fresco vence a estimativa pelo VIXY", () => {
    const quotes = { "^VIX": { p: 16, pc: 16, t: T - 60000, gp: 17.2, gt: T - 120 }, VIXY: { p: 30, xp: 33, xt: T - 60, t: T - 60000 } }; // prettier-ignore
    const q = offQuote("^VIX", quotes["^VIX"], quotes, T);
    expect(q.offSrc).toBe("gth");
    expect(q.p).toBe(17.2);
    expect(q.regP).toBe(16);
  });
  it("gp velho (> 20 min) cai na estimativa de sempre", () => {
    const quotes = { "^VIX": { p: 16, pc: 16, t: T - 60000, gp: 17.2, gt: T - 3000 }, VIXY: { p: 30, xp: 33, xt: T - 60, t: T - 60000 } }; // prettier-ignore
    expect(offQuote("^VIX", quotes["^VIX"], quotes, T).offSrc).not.toBe("gth");
  });
});
