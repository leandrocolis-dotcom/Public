import { describe, expect, it } from "vitest";
import { swipeStrip, swipeNeighbor, swipeCommits } from "../assets/tab-swipe.js";
import { GROUPS, TABS } from "../assets/state.js";

describe("deslizar para trocar de aba", () => {
  it("faixa contínua segue as seções e a ordem salva", () => {
    const s = swipeStrip(GROUPS, TABS, "home", { tabOrder: { wallet: ["watch", "portfolio"] } });
    const ids = s.map((t) => t.id);
    expect(ids[0]).toBe("home");
    const w = ids.indexOf("watch");
    expect(ids[w + 1]).toBe("portfolio");
    expect(ids).not.toContain("rates"); // Arquivo fora da faixa
    expect(s.every((t) => t.label)).toBe(true);
  });
  it("aba do Arquivo aberta entra na faixa", () => {
    expect(swipeStrip(GROUPS, TABS, "rates").map((t) => t.id)).toContain("rates");
  });
  it("vizinha: dedo para a esquerda = próxima; fim da faixa = nada", () => {
    const s = swipeStrip(GROUPS, TABS, "home");
    expect(swipeNeighbor(s, "home", -50)).toMatchObject({ id: s[1].id, dir: "next" });
    expect(swipeNeighbor(s, "home", 50)).toBeNull();
    expect(swipeNeighbor(s, s.at(-1).id, -50)).toBeNull();
    expect(swipeNeighbor(s, "settings", -50)).toBeNull();
  });
  it("solta: troca além de 28% ou gesto rápido no mesmo sentido", () => {
    expect(swipeCommits({ dx: -120, velocity: 0, elapsed: 900, width: 400 })).toBe(true);
    expect(swipeCommits({ dx: -60, velocity: -0.8, elapsed: 200, width: 400 })).toBe(true);
    expect(swipeCommits({ dx: -60, velocity: 0.8, elapsed: 200, width: 400 })).toBe(false);
    expect(swipeCommits({ dx: -60, velocity: -0.2, elapsed: 200, width: 400 })).toBe(false);
  });
});
