import { describe, expect, it } from "vitest";
import { vixBand, vixHtml, vixPos } from "../assets/vix-scale.js";

describe("escala do VIX na Início", () => {
  it("faixas e posição (medo à esquerda)", () => {
    expect(vixBand(12).label).toBe("Calmo");
    expect(vixBand(18).label).toBe("Normal");
    expect(vixBand(22).label).toBe("Atenção");
    expect(vixBand(27).label).toBe("Medo");
    expect(vixBand(35).label).toBe("Pânico");
    expect(vixPos(40)).toBe(0);
    expect(vixPos(10)).toBe(100);
    expect(vixPos(25)).toBe(50);
  });
  it("linha com variação na janela do pêndulo", () => {
    const h = vixHtml(20, { ref: 18, win: "1D", fixed: { ontem: 18 } });
    expect(h).toContain("Atenção");
    expect(h).toContain("1D");
    expect(h).toContain("+2.0");
    expect(vixHtml(null)).toContain("indisponível");
  });
});
