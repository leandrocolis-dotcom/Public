import { describe, expect, it } from "vitest";
import { nightVenue } from "../assets/sessions.js";
import { withNight } from "../assets/portfolio.js";

const at = (iso) => Date.parse(iso);
describe("sessão noturna em bolsa (Nasdaq/NYSE Arca, desde 06/12/2026)", () => {
  it("21:00–4:00 = bolsa; 20:00–21:00 = só ATS; antes do lançamento = ATS", () => {
    expect(nightVenue(at("2026-12-07T02:30:00Z"))).toBe("exchange"); // dom 06/12 21:30
    expect(nightVenue(at("2026-12-07T01:30:00Z"))).toBe("ats"); // dom 20:30 (pausa da bolsa)
    expect(nightVenue(at("2026-12-08T08:00:00Z"))).toBe("exchange"); // ter 3:00
    expect(nightVenue(at("2026-12-08T10:00:00Z"))).toBeNull(); // ter 5:00 (pré)
    expect(nightVenue(at("2026-12-02T03:00:00Z"))).toBe("ats"); // ter 01/12 22:00 (antes)
    expect(nightVenue(at("2026-12-12T03:00:00Z"))).toBeNull(); // sex 22:00 → sábado
  });
  it("print noturno a mais de 25% do fechamento é descartado", () => {
    const q = { X: { p: 100, pc: 99, regP: 100 } };
    expect(withNight(q, { at: 1, q: { X: { xp: 160 } } }).X.xk).toBeUndefined();
    expect(withNight(q, { at: 1, q: { X: { xp: 101 } } }).X.xp).toBe(101);
  });
});
