import { describe, expect, it } from "vitest";
import { lastRegCloses, shortTrend } from "../assets/ifr-trend.js";
import { ifrPass, normIfrF } from "../assets/ifr-filter.js";

const mk = (n, f, t0 = 1e9) => ({ t: [...Array(n)].map((_, i) => t0 + i * 300), c: [...Array(n)].map((_, i) => f(i)), s: Array(n).fill("reg") }); // prettier-ignore

describe("tendência curta na aba IFR", () => {
  it("usa só o último pregão regular e espera 3 h", () => {
    const a = mk(10, () => 1);
    const b = mk(5, () => 2, 2e9);
    const s = { t: [...a.t, ...b.t], c: [...a.c, ...b.c], s: [...a.s, ...b.s] };
    expect(lastRegCloses(s)).toEqual([2, 2, 2, 2, 2]);
    expect(shortTrend(s)).toMatchObject({ key: "wait", need: 32 });
  });
  it("alta persistente = up; filtro por chave", () => {
    let x = 100;
    let e = 0;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.002;
    const up = mk(40, () => (x *= 1 + 0.001 + (e = 0.8 * e + rnd())));
    const tr = shortTrend(up);
    expect(tr.key).toBe("up");
    const f = normIfrF({ tr: ["up"] });
    expect(ifrPass({ sym: "A", tr }, f)).toBe(true);
    expect(ifrPass({ sym: "A", tr: { key: "none" } }, f)).toBe(false);
  });
});
