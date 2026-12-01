import { describe, expect, it } from "vitest";
import {
  adx,
  efficiency,
  noiseProfile,
  regularSessions,
  slopeT,
  strongTrend,
  strongTrendFromBars,
  vwapSeries,
} from "../assets/strong-trend.js";

// pregão sintético: 9h30 NY = 14:30 UTC (dezembro, sem horário de verão)
const day0 = (date) => Date.parse(`${date}T14:30:00Z`) / 1000;
function session(date, path, vol = 1000) {
  const t0 = day0(date);
  const d = { t: [], o: [], h: [], l: [], c: [], v: [] };
  let prev = path[0];
  path.forEach((c, i) => {
    d.t.push(t0 + i * 300);
    d.o.push(prev);
    d.h.push(Math.max(prev, c) * 1.0005);
    d.l.push(Math.min(prev, c) * 0.9995);
    d.c.push(c);
    d.v.push(vol);
    prev = c;
  });
  return d;
}
const zig = (n, base = 100, amp = 0.002) =>
  Array.from({ length: n }, (_, i) => (i === 0 ? base : base * (1 + (i % 2 ? amp : -amp))));
const DATES = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19"]; // prettier-ignore

describe("tendência forte 1–2 h", () => {
  const prior = DATES.map((d) => session(d, zig(78)));
  const prof = noiseProfile(prior);
  it("perfil de ruído por horário", () => {
    expect(prof.n).toBe(14);
    expect(prof.sig[10]).toBeGreaterThan(0.001);
    expect(prof.sig[10]).toBeLessThan(0.004);
    expect(prof.vcum[0]).toBe(1000);
  });
  it("indicadores básicos", () => {
    const up = Array.from({ length: 40 }, (_, i) => 100 + i);
    expect(slopeT(up)).toBeGreaterThan(10);
    expect(efficiency(up)).toBe(1);
    expect(efficiency([1, 2, 1, 2, 1])).toBe(0);
    const a = adx(
      up.map((x) => x + 0.5),
      up.map((x) => x - 0.5),
      up,
    );
    expect(a.adx).toBeGreaterThan(50);
    expect(a.pdi).toBeGreaterThan(a.ndi);
    expect(vwapSeries([2], [0], [1], [0])[0]).toBe(1);
  });
  it("subida firme com volume dobrado = FORTE ↑, stop abaixo do preço", () => {
    const path = Array.from({ length: 30 }, (_, i) => 100 * (1 + 0.0015 * i));
    const r = strongTrend(session("2026-11-20", path, 2500), prof, 100);
    expect(r.dir).toBe(1);
    expect(r.level).toBe("forte");
    expect(r.score).toBeGreaterThanOrEqual(70);
    expect(r.stop).toBeLessThan(path.at(-1));
    expect(r.late).toBe(false);
  });
  it("queda firme = FORTE ↓", () => {
    const path = Array.from({ length: 30 }, (_, i) => 100 * (1 - 0.0015 * i));
    const r = strongTrend(session("2026-11-20", path, 2500), prof, 100);
    expect(r.dir).toBe(-1);
    expect(r.level).toBe("forte");
    expect(r.stop).toBeGreaterThan(path.at(-1));
  });
  it("vai e volta dentro do ruído não é tendência forte", () => {
    const r = strongTrend(session("2026-11-20", zig(30)), prof, 100);
    expect(r?.level ?? "sem").not.toBe("forte");
  });
  it("poucos dados = sem leitura", () => {
    expect(strongTrend(session("2026-11-20", [100, 101]), prof, 100)).toBeNull();
  });
  it("da série crua de vários pregões (ignora pré/pós)", () => {
    const all = [...prior, session("2026-11-20", Array.from({ length: 30 }, (_, i) => 100 * (1 + 0.0015 * i)), 2500)]; // prettier-ignore
    const b = { t: [], o: [], h: [], l: [], c: [], v: [] };
    for (const d of all) for (const k of Object.keys(b)) b[k].push(...d[k]);
    b.t.push(b.t.at(-1) + 3 * 3600); // barra do pós (17h NY) não entra
    for (const k of ["o", "h", "l", "c"]) b[k].push(50);
    b.v.push(1);
    expect(regularSessions(b).length).toBe(15);
    expect(strongTrendFromBars(b).level).toBe("forte");
  });
});
