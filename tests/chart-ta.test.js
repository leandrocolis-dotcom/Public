import { describe, expect, it } from "vitest";
import {
  addDrawing,
  bollinger,
  drawingsFor,
  fibLevels,
  idxOf,
  indOn,
  measure,
  rsi,
  rsiReading,
  rsiLine,
  smaOf,
} from "../assets/chart-ta.js";
import { clampOffset } from "../assets/drawer-drag.js";

describe("indicadores da janela do ativo", () => {
  it("média móvel simples igual à conta direta", () => {
    expect(smaOf([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it("Bollinger: série constante tem bandas coladas na média", () => {
    const b = bollinger(Array(25).fill(10), 20, 2);
    expect(b.mid[19]).toBe(10);
    expect(b.up[24]).toBe(10);
    expect(b.dn[24]).toBe(10);
    expect(b.up[18]).toBeNull();
  });

  it("Bollinger: desvio padrão populacional de 20 pontos", () => {
    const c = Array.from({ length: 20 }, (_, i) => (i % 2 ? 11 : 9)); // média 10, desvio 1
    const b = bollinger(c, 20, 2);
    expect(b.up[19]).toBeCloseTo(12, 10);
    expect(b.dn[19]).toBeCloseTo(8, 10);
  });

  it("IFR: só alta = 100, só queda = 0, plano = 50; Wilder confere com a conta clássica", () => {
    const up = Array.from({ length: 20 }, (_, i) => 100 + i);
    expect(rsi(up).at(-1)).toBe(100);
    expect(rsi(up.slice().reverse()).at(-1)).toBe(0);
    expect(rsi(Array(20).fill(5)).at(-1)).toBe(50);
    expect(rsi(up)[13]).toBeNull();
    // exemplo clássico de Wilder (14 períodos): 44,34 … → IFR inicial ≈ 70,46
    const w = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28]; // prettier-ignore
    expect(rsi(w)[14]).toBeCloseTo(70.46, 1);
  });

  it("Fibonacci: 0% no fim do movimento, 100% na origem, 50% no meio", () => {
    const f = fibLevels(100, 200);
    expect(f.find((x) => x.lv === 0).v).toBe(200);
    expect(f.find((x) => x.lv === 1).v).toBe(100);
    expect(f.find((x) => x.lv === 0.5).v).toBe(150);
    expect(f.find((x) => x.lv === 0.618).v).toBeCloseTo(138.2, 6);
  });

  it("régua: variação em % e em preço (segunda rota: 110/100 − 1 = 10%)", () => {
    const m = measure(100, 110, 3, 13);
    expect(m.chg).toBeCloseTo(0.1, 12);
    expect(m.diff).toBe(10);
    expect(m.bars).toBe(10);
    expect(measure(0, 5, 0, 1).chg).toBeNull();
  });

  it("indicadores ligados: padrão tudo desligado; preferência salva manda", () => {
    expect(indOn({})).toMatchObject({ ma50: false, ma200: false, bb: false, rsi: false });
    expect(indOn({ apInd: { rsi: true, ma200: false } })).toMatchObject({ rsi: true, ma200: false, ma50: false }); // prettier-ignore
  });
});

describe("desenhos por ativo", () => {
  it("linha horizontal vale em todas as janelas; tendência só no tipo de eixo em que foi feita", () => {
    let all = addDrawing(undefined, "NVDA", { t: "h", m: "*", y: 150 });
    all = addDrawing(all, "NVDA", { t: "t", m: "d", a: { x: "2026-10-01", y: 1 }, b: { x: "2026-11-01", y: 2 } }); // prettier-ignore
    expect(drawingsFor(all, "NVDA", "d")).toHaveLength(2);
    expect(drawingsFor(all, "NVDA", "1D")).toHaveLength(1);
    expect(drawingsFor(all, "AAPL", "d")).toHaveLength(0);
  });

  it("guarda no máximo 40 por ativo (os mais novos)", () => {
    let all = {};
    for (let i = 0; i < 45; i++) all = addDrawing(all, "X", { t: "h", m: "*", y: i });
    expect(all.X).toHaveLength(40);
    expect(all.X[0].y).toBe(5);
  });

  it("ponto fora da janela não é desenhado", () => {
    expect(idxOf(["a", "b"], "b")).toBe(1);
    expect(idxOf(["a", "b"], "z")).toBeNull();
  });
});

describe("janela central móvel", () => {
  const box = { w: 800, h: 600 };
  const view = { w: 1200, h: 900 };
  it("dentro dos limites fica onde foi solta", () => {
    expect(clampOffset(100, 50, box, view)).toEqual({ dx: 100, dy: 50 });
  });
  it("não some da tela: sobra pelo menos 96 px; o topo nunca sobe além da tela", () => {
    expect(clampOffset(5000, 5000, box, view)).toEqual({ dx: 904, dy: 654 });
    expect(clampOffset(-5000, -5000, box, view)).toEqual({ dx: -904, dy: -150 });
  });
});

describe("leitura do IFR (rsiReading)", () => {
  it("classifica as quatro zonas com a frase certa", () => {
    expect(rsiReading(74)).toEqual({
      zone: "sobrecompra",
      text: "IFR 74: sobrecompra — alta forte, mas esticada; risco maior de pausa/correção.",
    });
    expect(rsiReading(62).zone).toBe("alta");
    expect(rsiReading(62).text).toBe("IFR 62: neutro com viés de alta — compradores no controle.");
    expect(rsiReading(41).zone).toBe("baixa");
    expect(rsiReading(41).text).toContain("vendedores no controle");
    expect(rsiReading(25).zone).toBe("sobrevenda");
    expect(rsiReading(25).text).toContain("pode haver repique");
  });

  it("fronteiras seguem o número mostrado (arredondado)", () => {
    expect(rsiReading(70).zone).toBe("sobrecompra");
    expect(rsiReading(69.6).zone).toBe("sobrecompra");
    expect(rsiReading(69.4).zone).toBe("alta");
    expect(rsiReading(50).zone).toBe("alta");
    expect(rsiReading(49.4).zone).toBe("baixa");
    expect(rsiReading(30).zone).toBe("sobrevenda");
    expect(rsiReading(30.6).zone).toBe("baixa");
  });

  it("sem valor não lê nada", () => {
    expect(rsiReading(null)).toEqual({ zone: null, text: "" });
    expect(rsiReading(NaN).zone).toBeNull();
  });
});

describe("linha única do IFR (rsiLine)", () => {
  it("só o gráfico: índice, tempo gráfico e valor", () => {
    expect(rsiLine(57.2, "5 min").text).toBe("IFR 14 (5 min) = 57: compradores no curto prazo.");
    expect(rsiLine(41, "diário").text).toBe("IFR 14 (diário) = 41: vendedores.");
    expect(rsiLine(NaN, "5 min").zone).toBe(null);
  });
  it("com o multitempo: 60 min contrário vira repique/correção a confirmar", () => {
    expect(rsiLine(57, "5 min", { m60: 40, label: "Normal", prov: true }).text).toBe(
      "IFR 14 (5 min) = 57: compradores no curto prazo; tendência de 60 min ainda vendedora — repique a confirmar.",
    );
    expect(rsiLine(44, "5 min", { m60: 62 }).text).toContain(
      "ainda compradora — correção a confirmar",
    );
    expect(rsiLine(60, "1 min", { m60: 50 }).text).toContain("tendência de 60 min neutra.");
  });
  it("estado fora do normal em linguagem simples, sem 'provisório'", () => {
    const t = rsiLine(75, "5 min", { m60: 66, label: "Exaustão", prov: true }).text;
    expect(t).toBe(
      "IFR 14 (5 min) = 75: sobrecompra, alta esticada; tendência de 60 min compradora (exaustão, a confirmar).",
    );
    expect(t).not.toContain("provisório");
  });
});
