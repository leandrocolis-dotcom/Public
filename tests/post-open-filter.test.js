import { describe, expect, it } from "vitest";
import { nextPoWant, passPostOpen } from "../assets/post-open-trend.js";

const read = (d10, d20, d30, d1h) => ({ w: { "10m": { dir: d10 }, "20m": { dir: d20 }, "30m": { dir: d30 }, "1h": { dir: d1h } } }); // prettier-ignore

describe("filtro das janelas da Watchlist", () => {
  it("sem filtro passa tudo, até sem leitura", () => {
    expect(passPostOpen(undefined, {})).toBe(true);
    expect(passPostOpen({ wait: true }, null)).toBe(true);
  });
  it("todas subindo", () => {
    const all = { "10m": "up", "20m": "up", "30m": "up", "1h": "up" };
    expect(passPostOpen(read(1, 1, 1, 1), all)).toBe(true);
    expect(passPostOpen(read(-1, 1, 1, 1), all)).toBe(false);
  });
  it("só as duas mais longas subindo: as outras tanto faz", () => {
    const want = { "30m": "up", "1h": "up" };
    expect(passPostOpen(read(-1, -1, 1, 1), want)).toBe(true);
    expect(passPostOpen(read(1, 1, 1, -1), want)).toBe(false);
  });
  it("mistura ▲ e ▼ (curta caindo, longa subindo = recuo dentro da alta)", () => {
    const want = { "10m": "dn", "1h": "up" };
    expect(passPostOpen(read(-1, 1, -1, 1), want)).toBe(true);
    expect(passPostOpen(read(1, 1, 1, 1), want)).toBe(false);
  });
  it("com filtro, ativo sem leitura não passa", () => {
    expect(passPostOpen({ wait: true }, { "10m": "up" })).toBe(false);
  });
  it("cada janela alterna qualquer → ▲ → ▼ → qualquer", () => {
    expect(nextPoWant(undefined)).toBe("up");
    expect(nextPoWant("up")).toBe("dn");
    expect(nextPoWant("dn")).toBe(undefined);
  });
});
