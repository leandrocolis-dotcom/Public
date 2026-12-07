import { describe, expect, it } from "vitest";
import { erSigned, needleScore, nwT } from "../assets/needle.js";

const N = 30;
const t = Array.from({ length: N }, (_, i) => 1e9 + i * 300);
const mk = (f, vol = 1000) => {
  const c = t.map((_, i) => f(i));
  return { t, c, h: c.map((x) => x * 1.006), l: c.map((x) => x * 0.994), v: c.map(() => vol), vcum: Array.from({ length: 78 }, (_, k) => (k + 1) * 500) }; // prettier-ignore
};
const flatSpy = mk((i) => 500 + (i % 2 ? 0.05 : -0.05));

describe("needle v2", () => {
  it("nwT: soma positiva com ruído dá t positivo", () => {
    expect(nwT([0.002, 0.001, 0.003, 0.002, 0.001, 0.002])).toBeGreaterThan(3);
  });
  it("erSigned: reta = 1, vai e volta ≈ 0", () => {
    expect(erSigned([1, 2, 3, 4])).toBeCloseTo(1, 6);
    expect(Math.abs(erSigned([1, 2, 1, 2, 1]))).toBeLessThan(0.01);
  });
  it("subida firme com força própria e volume = agulha", () => {
    const day = mk((i) => 100 * 1.002 ** i * (1 + (i % 3 === 0 ? 0.0004 : 0)), 2000);
    const r = needleScore({ day, spy: flatSpy, beta: 1, nyMin: 720, adv: 1e9 });
    expect(r.nota).toBeGreaterThanOrEqual(7);
    expect(r.agulha).toBe(true);
  });
  it("caindo = nota baixa", () => {
    const day = mk((i) => 100 * 0.998 ** i);
    expect(needleScore({ day, spy: flatSpy, beta: 1, nyMin: 720, adv: 1e9 }).nota).toBeLessThan(3);
  });
  it("queda leve fica acima da queda forte (lista ordenável num dia vermelho)", () => {
    const leve = needleScore({
      day: mk((i) => 100 * (1 - 0.0004 * i) * (1 + (i % 2 ? 0.002 : -0.002))),
      spy: flatSpy,
      beta: 1,
      nyMin: 720,
      adv: 1e9,
    });
    const forte = needleScore({
      day: mk((i) => 100 * 0.997 ** i),
      spy: flatSpy,
      beta: 1,
      nyMin: 720,
      adv: 1e9,
    });
    expect(leve.nota).toBeGreaterThan(forte.nota);
    expect(leve.nota).toBeGreaterThan(0);
  });
  it("só acompanha o mercado (β 1) = força relativa baixa", () => {
    const spy = mk((i) => 500 * 1.002 ** i);
    const day = mk((i) => 100 * 1.002 ** i);
    expect(needleScore({ day, spy, beta: 1, nyMin: 720, adv: 1e9 }).parts.RS).toBeLessThanOrEqual(
      0.55,
    );
  });
  it("antes das 10h ou ilíquido não vira agulha", () => {
    const day = mk((i) => 100 * 1.002 ** i, 2000);
    expect(needleScore({ day, spy: flatSpy, nyMin: 590, adv: 1e9 }).agulha).toBe(false);
    expect(needleScore({ day, spy: flatSpy, nyMin: 720, adv: 1e6 }).agulha).toBe(false);
  });
  it("menos de 30 min: null", () =>
    expect(needleScore({ day: mk((i) => 100 + i) && { c: [1, 2, 3] } })).toBeNull());
});
