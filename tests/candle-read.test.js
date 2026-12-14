import { describe, expect, it } from "vitest";
import { buildFrames, extraPatterns, readFrame, synth } from "../assets/candle-read.js";

/** Velas sintéticas: lista de [o, h, l, c] a partir de t0, passo step (s), todas fechadas e do pregão. */
const cd = (bars, step = 300, t0 = 1_765_000_000) => ({
  t: bars.map((_, i) => t0 + i * step),
  o: bars.map((b) => b[0]),
  h: bars.map((b) => b[1]),
  l: bars.map((b) => b[2]),
  c: bars.map((b) => b[3]),
  v: bars.map(() => 1000),
  s: bars.map(() => "reg"),
  prov: bars.map(() => false),
});
const rising = (n, start = 100) => Array.from({ length: n }, (_, i) => [start + i, start + i + 1.2, start + i - 0.2, start + i + 1]); // prettier-ignore
const falling = (n, start = 120) => Array.from({ length: n }, (_, i) => [start - i, start - i + 0.2, start - i - 1.2, start - i - 1]); // prettier-ignore

describe("readFrame", () => {
  it("alta em escada = compradores no controle, topos e fundos subindo", () => {
    const r = readFrame(cd(rising(20)));
    expect(r.ok).toBe(true);
    expect(r.struct).toBe("up");
    expect(r.ctl).toBe("buy");
    expect(r.text).toMatch(/topos e fundos subindo/);
  });
  it("queda em escada = vendedores no controle", () => {
    const r = readFrame(cd(falling(20)));
    expect(r.struct).toBe("down");
    expect(r.ctl).toBe("sell");
  });
  it("martelo depois de queda aparece no texto com o contexto", () => {
    const b = falling(20);
    const last = b.at(-1)[3];
    b.push([last, last + 0.05, last - 3, last + 0.3]); // pavio inferior longo, corpo pequeno no topo
    const r = readFrame(cd(b));
    expect(r.pats.map((p) => p.id)).toContain("hammer");
    expect(r.text).toMatch(/^Martelo depois de queda/);
  });
  it("vela em formação fica fora do padrão e aparece como agora", () => {
    const k = cd(rising(20));
    k.prov[k.prov.length - 1] = true;
    const r = readFrame(k);
    expect(r.now).not.toBeNull();
    expect(r.t).toBe(k.t.at(-2));
  });
  it("poucas velas não leem", () => {
    expect(readFrame(cd(rising(3))).ok).toBe(false);
  });
  it("volume alto da mesma sessão entra no texto", () => {
    const k = cd(rising(25));
    k.v[k.v.length - 1] = 5000;
    expect(readFrame(k).text).toMatch(/volume 5× o normal/);
  });
});

describe("extraPatterns", () => {
  it("três soldados e vela interna", () => {
    const k = cd([
      ...rising(8),
      [108, 110.2, 107.9, 110],
      [110, 112.2, 109.9, 112],
      [112, 114.2, 111.9, 114],
    ]);
    expect(extraPatterns(k, k.t.length - 1, 1).map((p) => p.id)).toContain("soldiers");
    const k2 = cd([...rising(8), [108, 115, 105, 114], [110, 112, 109, 111]]);
    expect(extraPatterns(k2, k2.t.length - 1, 2).map((p) => p.id)).toContain("inside");
  });
});

describe("buildFrames + synth", () => {
  it("30 e 60 min agrupam as de 5 min; recuo curto dentro da alta longa", () => {
    // 12 h de barras de 5 min subindo, depois 6 barras caindo
    const n = 144;
    const t0 = Date.UTC(2026, 11, 14, 14, 30) / 1000;
    const b = { t: [], o: [], h: [], l: [], c: [], v: [], s: [], g: -18000 };
    for (let i = 0; i < n; i++) {
      const p = 100 + i * 0.5 - (i >= n - 6 ? (i - (n - 7)) * 1.5 : 0);
      b.t.push(t0 + i * 300);
      b.o.push(p - 0.2);
      b.h.push(p + 0.1);
      b.l.push(p - 0.3);
      b.c.push(p);
      b.v.push(1000);
      b.s.push("reg");
    }
    const fr = buildFrames({ m5: b, nowS: t0 + n * 300 + 10 });
    expect(fr.m30.t.length).toBeLessThan(fr.m5.t.length);
    expect(fr.m60.t.length).toBeLessThan(fr.m30.t.length);
    const reads = { m5: readFrame(fr.m5), m30: readFrame(fr.m30), m60: readFrame(fr.m60) };
    const s = synth(reads);
    expect(typeof s.head).toBe("string");
    expect(["up", "dn", "flat"]).toContain(s.tone);
  });
  it("sem leituras", () => {
    expect(synth({}).head).toMatch(/Sem velas/);
  });
});

describe("tique ao vivo fora do horário redondo", () => {
  it("a vela de 5 min ainda aberta não é lida como fechada", () => {
    const t0 = Date.UTC(2026, 11, 14, 9, 0) / 1000;
    const b = { t: [], o: [], h: [], l: [], c: [], v: [], s: [], g: -18000 };
    for (let i = 0; i < 20; i++) {
      b.t.push(t0 + i * 300);
      b.o.push(100 + i);
      b.h.push(101.2 + i);
      b.l.push(99.8 + i);
      b.c.push(101 + i);
      b.v.push(1000);
      b.s.push("pre");
    }
    const last = b.t.at(-1); // vela que começou em `last` ainda aberta; o Yahoo manda um tique 260 s depois
    b.t.push(last + 260);
    b.o.push(120);
    b.h.push(120.5);
    b.l.push(119.9);
    b.c.push(120.2);
    b.v.push(10);
    b.s.push("pre");
    const fr = buildFrames({ m5: b, nowS: last + 270 });
    const r = readFrame(fr.m5);
    expect(fr.m5.t.at(-1)).toBe(last);
    expect(fr.m5.prov.at(-1)).toBe(true);
    expect(r.t).toBe(last - 300);
  });
});

describe("níveis, plano e IFR", () => {
  it("suporte abaixo e resistência acima do preço; plano entrada/segurar/vender", async () => {
    const { levels, planOf, rsiLive } = await import("../assets/candle-read.js");
    // vai e volta entre 100 e 110
    const bars = [];
    for (let i = 0; i < 30; i++) {
      const m = 105 + 5 * Math.sin(i / 2);
      bars.push([m - 0.5, m + 0.5, m - 0.5, m]);
    }
    const k = cd(bars);
    const lv = levels(k, 105);
    expect(lv.s).toBeLessThan(105);
    expect(lv.r).toBeGreaterThan(105);
    const p = planOf(lv);
    expect(p.entry).toBe(lv.r);
    expect(p.exit).toBe(lv.s);
    expect(p.hold).toEqual([lv.s, lv.r]);
    expect(rsiLive(cd(rising(20)))).toBe(100);
    expect(rsiLive(cd(rising(5)))).toBeNull();
  });
});
