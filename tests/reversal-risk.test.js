// Motor de risco de reversão (assets/reversal-risk.js): tendência, componentes e níveis em barras sintéticas.
import { describe, expect, it } from "vitest";
import { efficiency, reversalLine, reversalRisk } from "../assets/reversal-risk.js";

const T0 = Date.parse("2026-12-01T15:00:00Z") / 1000; // 10:00 ET
/** barras de 5 min do pregão a partir de uma lista de fechamentos (o, h, l em volta). */
function mk(closes, { vol = 1000, wick = 0.05, vols } = {}) {
  const b = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
  closes.forEach((c, i) => {
    const o = i ? closes[i - 1] : c;
    b.t.push(T0 + i * 300);
    b.o.push(o);
    b.h.push(Math.max(o, c) + wick);
    b.l.push(Math.min(o, c) - wick);
    b.c.push(c);
    b.v.push(vols?.[i] ?? vol);
    b.s.push("reg");
  });
  return b;
}
const at = (b) => b.t.at(-1) * 1000;

describe("reversalRisk", () => {
  it("eficiência direcional: reta = 1, vai e volta ≈ 0", () => {
    expect(efficiency([1, 2, 3, 4])).toBe(1);
    expect(efficiency([1, 2, 1, 2, 1])).toBe(0);
  });
  it("tendência limpa de alta: risco baixo, persistência alta", () => {
    const b = mk(Array.from({ length: 16 }, (_, i) => 100 + i * 0.3));
    const r = reversalRisk(b, at(b));
    expect(r.dir).toBe(1);
    expect(r.level).toBe("baixo");
    expect(r.persistence).toBeGreaterThan(60);
  });
  it("alta que perde a VWAP e quebra o último fundo: risco médio ou mais, com VWAP e estrutura ligados", () => {
    // alta com um recuo (fundo em 102,0) e depois queda abaixo dele com volume
    const cl = [100, 100.5, 101, 101.5, 102, 102.5, 103, 102.6, 102.0, 102.8, 103.6, 104.4, 105.2, 105.6, 104.6, 103.2, 101.8, 101.0]; // prettier-ignore
    const b = mk(cl, { vols: cl.map((_, i) => (i >= 13 ? 3000 : 1000)) });
    const r = reversalRisk(b, at(b));
    expect(r.dir).toBe(1);
    expect(["medio", "alto", "confirmado"]).toContain(r.level);
    expect(r.score).toBeGreaterThanOrEqual(45);
    expect(r.parts.find((x) => x.id === "vwap").s).toBe(1);
    expect(r.parts.find((x) => x.id === "struct").s).toBe(1);
  });
  it("lateral: sem tendência para reverter", () => {
    const b = mk(Array.from({ length: 16 }, (_, i) => 100 + (i % 2 ? 0.3 : -0.3)));
    const r = reversalRisk(b, at(b));
    expect(r.dir).toBe(0);
    expect(r.score).toBeNull();
    expect(reversalLine("SOXX", r).text).toMatch(/sem tendência/);
  });
  it("pré/pós sem volume: componentes de volume saem e os pesos se redistribuem", () => {
    const b = mk(
      Array.from({ length: 16 }, (_, i) => 100 - i * 0.3),
      { vol: 0 },
    );
    const r = reversalRisk(b, at(b));
    expect(r.dir).toBe(-1);
    expect(r.volume).toBe(false);
    expect(r.parts.some((x) => x.id === "flow" || x.id === "absorb")).toBe(false);
  });
  it("barras insuficientes: null", () => {
    expect(reversalRisk(mk([1, 2, 3]), Date.now())).toBeNull();
    expect(reversalRisk(null, Date.now())).toBeNull();
  });
});
