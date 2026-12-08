import { describe, expect, it } from "vitest";
import { isTap, hostChain } from "../assets/chart-full.js";

describe("isTap", () => {
  it("toque curto e parado conta", () => {
    expect(isTap({ x: 10, y: 10, t: 0 }, { x: 14, y: 12, t: 200 })).toBe(true);
  });
  it("arrasto ou toque longo não conta", () => {
    expect(isTap({ x: 10, y: 10, t: 0 }, { x: 40, y: 10, t: 100 })).toBe(false);
    expect(isTap({ x: 10, y: 10, t: 0 }, { x: 10, y: 10, t: 900 })).toBe(false);
    expect(isTap(null, { x: 0, y: 0, t: 0 })).toBe(false);
  });
});

describe("hostChain", () => {
  it("lista os ancestrais do gráfico até o body (a janela do ativo inclusive), sem o body", () => {
    const body = { tagName: "BODY", parentElement: null };
    const drawerBox = { tagName: "DIV", parentElement: body };
    const plot = { tagName: "DIV", parentElement: drawerBox };
    const box = { tagName: "DIV", parentElement: plot };
    expect(hostChain(box)).toEqual([plot, drawerBox]);
    expect(hostChain(null)).toEqual([]);
  });
});
