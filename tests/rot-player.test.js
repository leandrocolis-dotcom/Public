import { describe, expect, it } from "vitest";
import { playerTime } from "../assets/rot-player.js";

describe("rot-player: relógio", () => {
  const keys = new Map([[1, "10:00"], [2, "10:30"], [3, "11:00"]]); // prettier-ignore
  it("quadro completo mostra Agora e o último rótulo", () => {
    expect(playerTime(null, [1, 2, 3], keys)).toBe("Agora · 11:00");
  });
  it("no play mostra rótulo e posição", () => {
    expect(playerTime(0.6, [1, 2, 3], keys)).toBe("10:30 · 2/3");
  });
  it("sem linha do tempo fica vazio", () => {
    expect(playerTime(null, [], keys)).toBe("");
  });
});
