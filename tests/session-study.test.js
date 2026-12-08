import { describe, expect, it } from "vitest";
import { buildCycles, corr, hitRate, ols2 } from "../scripts/session-study.mjs";

// ciclo sintético: pós 16h–20h, noite, pré e pregão completo (78 pontos de 5 min) de um dia de NY
function cycle(day, base, legs) {
  const pts = [];
  const t0 = Date.parse(`${base}T21:00:00Z`) / 1000; // 16h NY (inverno)
  const push = (ses, n, z0, z1, from) =>
    Array.from({ length: n }, (_, i) =>
      pts.push({ t: from + i * 300, day, ses, s: 10, z: z0 + ((z1 - z0) * (i + 1)) / n }),
    );
  push("post", 48, 0, legs.post, t0);
  push("night", 96, legs.post, legs.post + legs.night, t0 + 4 * 3600);
  push("pre", 66, legs.post + legs.night, legs.ext, t0 + 12 * 3600);
  const open = t0 + 17.5 * 3600;
  pts.push({ t: open, day, ses: "reg", s: 30, z: legs.ext });
  push("reg", 77, legs.ext, legs.ext + legs.intra, open + 300);
  return pts;
}

describe("estudo de sessões", () => {
  it("separa as pernas do ciclo e o pregão", () => {
    const [c] = buildCycles(
      cycle("2026-12-01", "2026-12-01", { post: 0.2, night: 0.1, ext: 0.5, intra: -1 }),
    );
    expect(c.post).toBeCloseTo(0.2);
    expect(c.night).toBeCloseTo(0.1);
    expect(c.pre).toBeCloseTo(0.2);
    expect(c.ext).toBeCloseTo(0.5);
    expect(c.intra).toBeCloseTo(-1);
    expect(c.total).toBeCloseTo(-0.5);
    expect(c.s.open).toBe(30);
  });
  it("pregão incompleto fica fora", () => {
    const pts = cycle("2026-12-01", "2026-12-01", { post: 0, night: 0, ext: 0, intra: 1 }).slice(
      0,
      230,
    );
    expect(buildCycles(pts)).toHaveLength(0);
  });
  it("estatísticas básicas", () => {
    expect(corr([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1);
    expect(
      hitRate([
        [1, 1],
        [-1, 1],
        [0, 1],
      ]),
    ).toMatchObject({ n: 2, hit: 0.5 });
    const x1 = [1, 2, 3, 4, 5, 6, 7];
    const x2 = [2, 1, 4, 3, 6, 5, 8];
    const y = x1.map((v, i) => 1 + 2 * v + 0.5 * x2[i]);
    const o = ols2(y, x1, x2);
    expect(o.beta[1]).toBeCloseTo(2);
    expect(o.beta[2]).toBeCloseTo(0.5);
  });
});
