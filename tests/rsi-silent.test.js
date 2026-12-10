import { describe, expect, it } from "vitest";
import { band100, bandSigned, coherence, groupsOf, moveBefore, outcome, tTest } from "../scripts/rsi-silent-study.mjs"; // prettier-ignore

// Dia sintético: barras de 5 min a partir das 10h (t em s), preço sobe 0,1 por barra.
const day = (n = 40, step = 0.1) => {
  const t0 = Date.parse("2026-12-01T10:00:00Z") / 1000;
  const t = [], c = [], h = [], l = []; // prettier-ignore
  for (let i = 0; i < n; i++) {
    t.push(t0 + i * 300);
    c.push(100 + i * step);
    h.push(100 + i * step + 0.05);
    l.push(100 + i * step - 0.05);
  }
  return { t, c, h, l, end: t0 + n * 300 };
};

describe("estudo silencioso do IFR", () => {
  it("outcome: retorno a +15 min, atraso até 0,5 ATR e horizonte além do dia = null", () => {
    const d = day(20);
    const o = outcome(d, 0, 0.2);
    expect(o.r[15]).toBeCloseTo(100.3 / 100 - 1, 6); // 3 barras depois
    expect(o.tUp).toBe(5); // máxima da barra 1 = 100,15 ≥ 100 + 0,1
    expect(o.tDn).toBe(null);
    expect(o.r[120]).toBe(null); // 20 barras = 100 min: 120 min passa do fim
    expect(o.up).toBeGreaterThan(0);
  });

  it("moveBefore: variação dos 30 min antes em ATR; sem referência = null", () => {
    const d = day(20);
    expect(moveBefore(d, 10, 30, 0.2)).toBeCloseTo(0.6 / 0.2, 6);
    expect(moveBefore(d, 2, 30, 0.2)).toBe(null);
    expect(moveBefore(d, 10, 30, 0)).toBe(null);
  });

  it("coherence: compra com preço caindo nos 15 e 30 min = incoerente (caso NVDA)", () => {
    expect(coherence(1, -0.4, -0.6).inco).toBe(true);
    expect(coherence(1, -0.4, 0.1).inco).toBe(false);
    expect(coherence(1, 0.5, 1.2).late).toBe(true);
    expect(coherence(-1, 0.4, 0.6).inco).toBe(true);
  });

  it("faixas e grupos: trava que bloqueou compra vira grupo testado como compra", () => {
    expect(bandSigned(-60)).toBe("≤ −50");
    expect(bandSigned(10)).toBe("−25 a 25");
    expect(band100(75)).toBe("≥ 70");
    const g = groupsOf({ chg: "TU", todo: "Aguardar: preço caindo agora", tone: "wait", todo0: "Comprar: alta confirmada", tone0: "buy", side: 1, mom: null, reg: null, comp: null, exh: null, corr: null }); // prettier-ignore
    expect(g).toContainEqual(["trava:bloqueou", 1]);
    expect(g).toContainEqual(["todo0:Comprar: alta confirmada", 1]);
  });

  it("tTest: média bem acima do custo dá p pequeno", () => {
    const xs = Array.from({ length: 100 }, (_, i) => 0.01 + (i % 2 ? 0.001 : -0.001));
    expect(tTest(xs, 0).p).toBeLessThan(0.001);
    expect(tTest([1, 2], 0).p).toBe(null);
  });
});

describe("instabilidade do O que fazer", () => {
  it("flicker: trocas por ativo/pregão e duração mediana", async () => {
    const { flicker } = await import("../scripts/rsi-silent-study.mjs");
    const cols = ["sym", "hm", "ses", "chg"];
    const j = { cols, days: { "2026-12-01": { syms: ["A", "B"], rows: [["A", "10:00", "reg", "T"], ["A", "10:05", "reg", "TU"], ["A", "10:35", "reg", "T"], ["B", "16:30", "post", "S"]] } } }; // prettier-ignore
    const f = flicker(j);
    expect(f.perDay).toBe(1.5); // 3 trocas / 2 ativos
    expect(f.bySes.reg).toBe(1.5);
    expect(f.medMin).toBe(30); // durações 5 e 30
    expect(f.short).toBe(0.5);
  });
});
