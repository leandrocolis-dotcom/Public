import { describe, expect, it } from "vitest";
import { RX_MAX, rsiMap, rsiMapLines, rxChartHtml, rxZone } from "../assets/raiox.js";
import { rsi } from "../assets/chart-ta.js";
import { addSyms } from "../assets/candle-view.js";

/** Velas sintéticas a partir de fechamentos (abertura = fechamento anterior). */
function candles(cs, { provLast = false } = {}) {
  const t = cs.map((_, i) => 1_765_800_000 + i * 300);
  const o = cs.map((c, i) => (i ? cs[i - 1] : c));
  return {
    t,
    o,
    c: cs,
    h: cs.map((c, i) => Math.max(c, o[i]) + 0.05),
    l: cs.map((c, i) => Math.min(c, o[i]) - 0.05),
    s: cs.map(() => "reg"),
    prov: cs.map((_, i) => provLast && i === cs.length - 1),
  };
}

const hhmm = (t) => String(t);

describe("Raio X: mapa da curva do IFR", () => {
  it("zonas fixas 30/50/70", () => {
    expect(rxZone(75).id).toBe("ob");
    expect(rxZone(55).id).toBe("hi");
    expect(rxZone(40).id).toBe("lo");
    expect(rxZone(25).id).toBe("os");
    expect(rxZone(null).id).toBe("na");
  });

  it("IFR igual ao Wilder do app nas fechadas; vela aberta fica fora e vira provisório", () => {
    const cs = Array.from({ length: 40 }, (_, i) => 100 + Math.sin(i / 3) * 2 + i * 0.05);
    const m = rsiMap(candles(cs, { provLast: true }));
    const ref = rsi(cs.slice(0, -1), 14);
    expect(m.r.slice(0, -1)).toEqual(ref);
    expect(m.r.at(-1)).toBeNull();
    expect(m.prov).toBeCloseTo(rsi(cs, 14).at(-1), 10);
    expect(m.v).toBeCloseTo(ref.at(-1), 10);
  });

  it("queda forte e volta: entra e sai da sobrevenda, cruza 50 para cima", () => {
    const cs = [
      ...Array.from({ length: 16 }, (_, i) => 100 + i * 0.1),
      ...Array.from({ length: 12 }, (_, i) => 101.5 - (i + 1) * 0.8),
      ...Array.from({ length: 14 }, (_, i) => 91.9 + (i + 1) * 0.9),
    ];
    const m = rsiMap(candles(cs));
    const kinds = m.events.map((e) => e.kind);
    expect(kinds).toContain("os-in");
    expect(kinds).toContain("os-out");
    expect(kinds).toContain("x50up");
    // ordem do tempo: entrou antes de sair
    expect(kinds.indexOf("os-in")).toBeLessThan(kinds.indexOf("os-out"));
    const lines = rsiMapLines(m, candles(cs), hhmm).map((l) => l.text);
    expect(lines[0]).toMatch(/^IFR \d+/);
    expect(
      lines.some(
        (l) => /^(saiu|entrou) d?[ae]m? ?sobre/.test(l) || /sobre(venda|compra) às/.test(l),
      ),
    ).toBe(true);
  });

  it("menos de 15 velas fechadas: sem leitura, nada inventado", () => {
    const m = rsiMap(candles([1, 2, 3, 4, 5, 6]));
    expect(m.v).toBeNull();
    expect(m.events).toEqual([]);
    expect(rsiMapLines(m, null, hhmm)[0].text).toMatch(/15 velas/);
  });

  it("sem velas: null e gráfico 'carregando'", () => {
    expect(rsiMap(null)).toBeNull();
    expect(rxChartHtml(null, null)).toMatch(/carregando/);
  });

  it("gráfico: uma vela por período (até 60), curva do IFR, zonas e vela aberta tracejada", () => {
    const cs = Array.from({ length: 80 }, (_, i) => 50 + Math.sin(i / 4) * 3);
    const cd = candles(cs, { provLast: true });
    const html = rxChartHtml(cd, rsiMap(cd), { fmt: (x) => x.toFixed(2), hhmm });
    expect((html.match(/<rect x=/g) ?? []).length).toBe(60);
    expect(html).toMatch(/class="rx-rsi"/);
    expect(html).toMatch(/class="rx-rsi p"/);
    expect(html).toMatch(/class="rx-zob"/);
    expect(html).toMatch(/class="rx-zos"/);
    expect(html).not.toMatch(/NaN/);
  });
});

describe("Raio X: lista de ativos", () => {
  it("soma vários tickers, sem repetir, só EUA, até o limite", () => {
    expect(addSyms(["NVDA"], "nvda, soxl tqqq")).toEqual(["NVDA", "SOXL", "TQQQ"]);
    expect(addSyms([], "PETR4 ^VIX AAPL")).toEqual(["AAPL"]);
    const many = Array.from({ length: 30 }, (_, i) => `A${String.fromCharCode(65 + (i % 26))}${i}`);
    expect(addSyms([], many.join(" ")).length).toBe(RX_MAX);
  });
});

describe("rxSpan / zoom do Raio X", () => {
  it("limita zoom e arrasto à série", async () => {
    const { rxSpan } = await import("../assets/raiox.js");
    expect(rxSpan(200)).toEqual({ s: 140, e: 200, n: 60, off: 0 });
    expect(rxSpan(200, 5).n).toBe(15);
    expect(rxSpan(200, 999)).toEqual({ s: 0, e: 200, n: 200, off: 0 });
    expect(rxSpan(200, 60, 500)).toEqual({ s: 0, e: 60, n: 60, off: 140 });
    expect(rxSpan(10, 60, 3)).toEqual({ s: 0, e: 10, n: 10, off: 0 });
  });
});

describe("glossário das velas", () => {
  it("explica padrões e marca nomes no texto", async () => {
    const g = await import("../assets/candle-glossary.js");
    expect(g.patternTip("Doji")).toMatch(/indecisão/);
    expect(g.patternTip("Cinturão (belt hold)")).toBeTruthy();
    const out = g.tipPatterns(
      "Estrela doji da manhã · martelo",
      (m, t) => `[${m}|${t.slice(0, 5)}]`,
    );
    expect(out).toBe("[Estrela doji da manhã|Estre] · [martelo|Marte]");
  });
});

import { rxLadder, rxVerdict } from "../assets/raiox.js";
describe("painel de decisão do Raio X", () => {
  it("veredito pelo score e alinhamento", () => {
    expect(rxVerdict(0, "conflict").word).toBe("Aguardar");
    expect(rxVerdict(70, "strong").tone).toBe("up");
    expect(rxVerdict(-30, "partial").word).toBe("Vendedores");
    expect(rxVerdict(10, "partial").key).toBe("wait");
    expect(rxVerdict(null).key).toBe("na");
  });
  it("régua ordena e põe dentro de 0–100", () => {
    const l = rxLadder([{ v: 27.8, k: "buy" }, { v: 26.62, k: "sell" }, { v: 27.1, k: "px" }, { v: null, k: "vwap" }]); // prettier-ignore
    expect(l.map((x) => x.k)).toEqual(["sell", "px", "buy"]);
    expect(l.every((x) => x.x > 0 && x.x < 100)).toBe(true);
  });
});

describe("rsiMarks (marcas do Raio X em qualquer gráfico)", () => {
  it("mesmas marcas que o rsiMap e buraco de sessão não esconde o cruzamento", async () => {
    const { rsiMarks, rsiMap } = await import("../assets/raiox.js");
    // série sintética: sobe forte, cai forte, sobe de novo
    const c = [];
    let p = 100;
    for (let i = 0; i < 80; i++) c.push((p += i < 30 ? 1 : i < 55 ? -1.4 : 1.2));
    const cd = { t: c.map((_, i) => i * 300), o: c, h: c.map((x) => x + 0.2), l: c.map((x) => x - 0.2), c, prov: c.map(() => false) }; // prettier-ignore
    const m = rsiMap(cd);
    const k = rsiMarks(m.r, cd);
    expect(k.events).toEqual(m.events);
    expect(k.events.some((e) => e.kind === "x50dn")).toBe(true);
    // buraco (pré/pós sem ponto) no meio do cruzamento: a marca cai na 1ª barra depois do buraco
    const x = m.events.find((e) => e.kind === "x50dn").i;
    const r2 = m.r.slice();
    r2[x] = null;
    const k2 = rsiMarks(r2, cd);
    expect(k2.events.find((e) => e.kind === "x50dn")?.i).toBe(x + 1);
  });

  it("roll: a faixa de cada trecho, não a das 30 últimas; skip tira a vela aberta", async () => {
    const { rsiMarks } = await import("../assets/raiox.js");
    // IFR sintético: 60 barras em faixa de alta (recuos a ~45 virando para cima) e 40 em faixa de baixa
    const r = [];
    for (let i = 0; i < 60; i++) r.push(i % 6 === 3 ? 45 : i % 6 === 2 ? 52 : 65);
    for (let i = 0; i < 40; i++) r.push(i % 6 === 3 ? 55 : i % 6 === 2 ? 48 : 35);
    const px = { c: r.map((_, i) => 100 + i) };
    const fixo = rsiMarks(r, px);
    const roll = rsiMarks(r, px, null, null, { roll: true });
    expect(fixo.events.some((e) => e.kind === "pullback")).toBe(false); // só a faixa de baixa do fim
    expect(roll.events.filter((e) => e.kind === "pullback" && e.i < 60).length).toBeGreaterThan(3);
    expect(roll.events.some((e) => e.kind === "bounce" && e.i >= 70)).toBe(true);
    const skip = r.map((_, i) => i === r.length - 1);
    const sk = rsiMarks(r, px, null, null, { skip, roll: true });
    expect(sk.events.some((e) => e.i === r.length - 1)).toBe(false);
  });
});
