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

describe("IFR do gráfico até o último minuto (barra aberta provisória)", () => {
  it("depois do último ponto fechado, a linha provisória segue com o IFR do preço de agora", () => {
    const G2 = -5 * 3600;
    const at2 = (d, m) => d * 86400 + m * 60 - G2;
    const b = { g: G2, t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
    let p = 100;
    for (let d = 1; d <= 3; d++)
      for (let m = 570; m < 960; m += 5) {
        p += Math.sin(m / 13 + d) * 0.2;
        for (const [k, x] of [
          ["t", at2(d, m)],
          ["o", p],
          ["h", p + 0.1],
          ["l", p - 0.1],
          ["c", p],
          ["v", 1],
          ["s", "reg"],
        ])
          b[k].push(x);
      }
    const nowS = at2(3, 957); // 15:57: a barra das 15:55 está aberta
    const times = [...b.t, at2(3, 957)];
    const v = chartM5(b, times, nowS);
    const last = times.indexOf(at2(3, 950));
    expect(v[last]).not.toBeNull();
    expect(v.at(-2)).toBeNull(); // barra aberta não entra como confirmada
    expect(v.prov[last]).toBe(v[last]); // provisória começa no último fechado
    expect(Number.isFinite(v.prov.at(-2))).toBe(true);
    expect(v.prov.at(-1)).toBe(v.prov.at(-2)); // ponto de agora = IFR da barra aberta
    expect(v.prov[last - 1]).toBeNull();
  });
});
