import { describe, expect, it } from "vitest";
import { alignM5, chartM5, rsiFramesOf } from "../assets/rsi-calc.js";
import { edgeX } from "../assets/charts.js";

// mesma montagem do rsi-ext.test.js: 5 pregões de 4h a 20h (NY, inverno), barras de 5 min
const G = -5 * 3600;
const at = (day, min) => day * 86400 + min * 60 - G;
function day(d, from, to, p0) {
  const b = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
  let p = p0;
  for (let m = from; m < to; m += 5) {
    p += Math.sin(m / 17) * 0.1 + Math.cos(m / 7) * 0.05;
    b.t.push(at(d, m));
    b.o.push(p);
    b.h.push(p + 0.05);
    b.l.push(p - 0.05);
    b.c.push(p);
    b.v.push(1000);
    b.s.push(m < 570 ? "pre" : m >= 960 ? "post" : "reg");
  }
  return b;
}
const cat = (...xs) => {
  const o = { g: G };
  for (const k of ["t", "o", "h", "l", "c", "v", "s"]) o[k] = xs.flatMap((x) => x[k]);
  return o;
};

describe("IFR do gráfico no dia inteiro (11/12/2026)", () => {
  // dia 5 no meio do pregão (12h): pré do dia 5 e pós do dia 4 aparecem no gráfico 1D
  const bars = cat(...[1, 2, 3, 4].map((d) => day(d, 240, 1200, 100 + d)), day(5, 240, 720, 105));
  const nowS = at(5, 720) + 30;
  const times = bars.t.filter((t) => t >= at(4, 960)); // 1D = desde o pós da véspera

  it("regular igual ao motor; pré/pós antes do pregão ganham ponto (antes ficavam vazios)", () => {
    const eng = alignM5(rsiFramesOf(bars, null, nowS)?.m5, times);
    const day1 = chartM5(bars, times, nowS);
    times.forEach((t, i) => {
      const s = bars.s[bars.t.indexOf(t)];
      if (s === "reg") expect(day1[i]).toBe(eng[i]);
      else expect(eng[i]).toBeNull();
    });
    const pre = times
      .map((t, i) => [bars.s[bars.t.indexOf(t)], day1[i]])
      .filter(([s]) => s !== "reg");
    expect(pre.length).toBeGreaterThan(100);
    expect(pre.every(([, v]) => Number.isFinite(v))).toBe(true);
  });

  it("ponto do pré = o que o motor mostrava naquela hora (regular anterior + cauda até ali)", () => {
    const k = bars.t.indexOf(at(5, 480)); // 8h do dia 5
    const cut = Object.fromEntries(
      ["t", "o", "h", "l", "c", "v", "s"].map((f) => [f, bars[f].slice(0, k + 2)]),
    );
    cut.g = G;
    const then = rsiFramesOf(cut, null, at(5, 490), { regular: false, ext: true }).m5;
    const day1 = chartM5(bars, times, nowS);
    const i = times.indexOf(at(5, 480));
    expect(day1[i]).toBeCloseTo(then.closed.r[then.closed.t.indexOf(at(5, 480))], 9);
  });

  it("mouse na régua de preço conta como a borda (último ponto alcançável); clique não", () => {
    const a = { left: 0, right: 1000, top: 10, bottom: 300 };
    expect(edgeX({ type: "mousemove", x: 1040, y: 100 }, a)).toBe(1000);
    expect(edgeX({ type: "mousemove", x: -3, y: 100 }, a)).toBe(0);
    expect(edgeX({ type: "mousemove", x: 500, y: 100 }, a)).toBeNull();
    expect(edgeX({ type: "mousemove", x: 1040, y: 320 }, a)).toBeNull();
    expect(edgeX({ type: "click", x: 1040, y: 100 }, a)).toBeNull();
  });
});
