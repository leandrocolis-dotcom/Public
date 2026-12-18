import { describe, expect, it } from "vitest";
import {
  IFR_WINS,
  MARK_LEGEND,
  ifrWindows,
  ifrWinsHtml,
  markLegendHtml,
  winZone,
} from "../assets/ifr-windows.js";
import { MARK, rsiMarks } from "../assets/raiox.js";
import { resample, rsiFramesOf } from "../assets/rsi-calc.js";
import { rsi } from "../assets/chart-ta.js";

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

describe("legenda das marcas do IFR (17/12/2026)", () => {
  it("toda marca que o gráfico desenha tem linha na legenda", () => {
    const kinds = new Set(MARK_LEGEND.map((x) => x.kind));
    for (const k of Object.keys(MARK)) expect(kinds.has(k)).toBe(true);
    for (const k of ["fs", "div"]) expect(kinds.has(k)).toBe(true);
    // eventos reais de uma curva: todos os kinds gerados existem na legenda
    const c = Array.from(
      { length: 200 },
      (_, i) => 100 + Math.sin(i / 6) * 6 + Math.sin(i / 23) * 9,
    );
    const mk = rsiMarks(rsi(c), { c });
    expect(mk.events.length).toBeGreaterThan(0);
    for (const e of mk.events) expect(kinds.has(e.kind)).toBe(true);
  });
  it("símbolo e cor iguais aos do gráfico", () => {
    for (const x of MARK_LEGEND) if (MARK[x.kind]) expect(x.sym).toBe(MARK[x.kind]);
    const tone = Object.fromEntries(MARK_LEGEND.map((x) => [x.kind, x.tone]));
    expect(tone["os-in"]).toBe("dn"); // rsiMarks: entrou em sobrevenda = tom de baixa
    expect(tone["ob-in"]).toBe("up");
  });
  it("abre e fecha (details) com o estado salvo", () => {
    expect(markLegendHtml(false)).toMatch(/^<details class="ifr-leg"[^>]*data-ap-markleg[^>]*>/);
    expect(markLegendHtml(false)).not.toMatch(/ open>/);
    expect(markLegendHtml(true)).toMatch(/ open>/);
    expect(markLegendHtml(true).match(/<li>/g).length).toBe(MARK_LEGEND.length);
  });
});

describe("faixa IFR por janela (17/12/2026)", () => {
  const bars = cat(...[1, 2, 3, 4].map((d) => day(d, 240, 1200, 100 + d)), day(5, 240, 720, 105));
  const nowS = at(5, 720) + 30;
  const daily = Array.from({ length: 80 }, (_, i) => 50 + Math.sin(i / 4) * 3);

  it("1/5/15/60 min = o motor do IFR inteligente; 30 min e diário calculados", () => {
    const fr = rsiFramesOf(bars, null, nowS);
    const rows = ifrWindows(bars, null, daily, nowS);
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(rows.map((r) => r.id)).toEqual(IFR_WINS.map((w) => w.id));
    for (const k of ["m5", "m15", "m60"]) expect(by[k].v).toBe(fr[k].value);
    expect(by.m1.v).toBeNull(); // sem barras de 1 min
    // 30 min = IFR 14 das barras de 30 min do regular, só as fechadas
    // referência independente: só as barras do regular, agrupadas de 30 em 30 a partir das 9h30
    const ix = bars.s.map((x, i) => (x === "reg" ? i : -1)).filter((i) => i >= 0);
    const pick = (k) => ix.map((i) => bars[k][i]);
    const r30 = resample({ t: pick("t"), o: pick("o"), h: pick("h"), l: pick("l"), c: pick("c"), v: pick("v") }, 30, G); // prettier-ignore
    const closed = r30.c.filter((_, i) => r30.end[i] <= nowS);
    expect(by.m30.v).toBeCloseTo(rsi(closed, 14).at(-1), 9);
    expect(by.d1.v).toBeCloseTo(rsi(daily, 14).at(-1), 9);
    expect(by.d1.d).toBeCloseTo(rsi(daily, 14).at(-1) - rsi(daily, 14).at(-2), 9);
  });
  it("sem barras: carregando, sem número inventado", () => {
    const rows = ifrWindows(null, null, null, nowS);
    for (const r of rows) expect(r.v).toBeNull();
    const h = ifrWinsHtml(rows);
    expect(h.match(/class="ifr-win"/g).length).toBe(6);
    expect(h).toContain("carregando");
  });
  it("zonas 30/50/70", () => {
    expect(winZone(75).id).toBe("ob");
    expect(winZone(55).id).toBe("hi");
    expect(winZone(45).id).toBe("lo");
    expect(winZone(25).id).toBe("os");
    expect(winZone(null).id).toBe("na");
  });
});

describe("faixa compacta numa linha (17/12/2026)", () => {
  it("rótulo curto e só o número com a seta", () => {
    const rows = ifrWindows(
      null,
      null,
      Array.from({ length: 40 }, (_, i) => 10 + (i % 5)),
      0,
    );
    const h = ifrWinsHtml(rows);
    expect([...h.matchAll(/class="ifr-win-l">([^<]+)</g)].map((m) => m[1])).toEqual(["1m", "5m", "15m", "30m", "60m", "D"]); // prettier-ignore
    expect(h).not.toContain("ifr-win-z");
  });
});

import { trendLineHtml } from "../assets/ifr-windows.js";
describe("trendLineHtml", () => {
  it("mostra a tendência curta e o uso", () => {
    expect(trendLineHtml(null)).toBe("");
    expect(trendLineHtml({ key: "up", t: 3.1, vr: 1.3 })).toContain("▲ Alta");
    expect(trendLineHtml({ key: "down", t: -2.5, vr: 1.2 })).toContain('data-tr="down"');
    expect(trendLineHtml({ key: "wait" })).toContain("aguardando");
  });
});
