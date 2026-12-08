import { describe, expect, it } from "vitest";
import { swipeStrip, swipeNeighbor, swipeCommits, chartFullOpen } from "../assets/tab-swipe.js";
import { GROUPS } from "../assets/state.js";

describe("deslizar para trocar de aba (só seções)", () => {
  it("faixa = uma entrada por seção do dock, com o destino do botão", () => {
    const s = swipeStrip(GROUPS, "watch", { groupLast: { opps: "sim" } });
    expect(s.map((t) => t.label)).toEqual(GROUPS.map((g) => g.label));
    expect(s.find((t) => t.tabs.includes("watch")).id).toBe("watch"); // seção aberta fica na sub-aba atual
    expect(s.find((t) => t.tabs.includes("sim")).id).toBe("sim"); // outra seção abre na última visitada
  });
  it("sub-aba vizinha não entra: de uma sub-aba da Carteira vai direto à seção ao lado", () => {
    const s = swipeStrip(GROUPS, "watch");
    const wallet = GROUPS.findIndex((g) => g.id === "wallet");
    const next = swipeNeighbor(s, "watch", -50);
    expect(next.label).toBe(GROUPS[wallet + 1].label);
    expect(swipeNeighbor(s, "watch", 50).label).toBe(GROUPS[wallet - 1].label);
    expect(next.tabs).not.toContain("pnl");
  });
  it("fim da faixa e Configurações = nada", () => {
    const s = swipeStrip(GROUPS, "home");
    expect(swipeNeighbor(s, "home", 50)).toBeNull();
    expect(swipeNeighbor(s, s.at(-1).tabs[0], -50)).toBeNull();
    expect(swipeNeighbor(s, "settings", -50)).toBeNull();
  });
  it("solta: troca além de 28% ou gesto rápido no mesmo sentido", () => {
    expect(swipeCommits({ dx: -120, velocity: 0, elapsed: 900, width: 400 })).toBe(true);
    expect(swipeCommits({ dx: -60, velocity: -0.8, elapsed: 200, width: 400 })).toBe(true);
    expect(swipeCommits({ dx: -60, velocity: 0.8, elapsed: 200, width: 400 })).toBe(false);
    expect(swipeCommits({ dx: -60, velocity: -0.2, elapsed: 200, width: 400 })).toBe(false);
  });
});

describe("gráfico em tela cheia trava o deslize de abas", () => {
  const doc = (on) => ({
    documentElement: { classList: { contains: (c) => on && c === "ap-full-on" } },
  });
  it("com html.ap-full-on o gesto não começa; ao fechar volta", () => {
    expect(chartFullOpen(doc(true))).toBe(true);
    expect(chartFullOpen(doc(false))).toBe(false);
    expect(chartFullOpen(undefined)).toBe(false);
  });
});
