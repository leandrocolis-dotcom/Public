import { describe, expect, it } from "vitest";
import { ease, speedTableHtml, tweenRange, tweenTail } from "../assets/rot-speed-view.js";

describe("rot-speed-view", () => {
  it("tabela: linha por ativo, foco marcado e unidade da janela", () => {
    const board = [
      {
        sym: "XLK",
        label: "Tecnologia",
        rel: 2.3,
        vx: 0.4,
        vy: -0.1,
        level: { id: "fast", label: "rápido" },
      },
    ];
    const h = speedTableHtml(board, {
      intra: true,
      qOf: { XLK: "Liderando" },
      sel: new Set(["XLK"]),
      color: () => "#0f0",
    });
    expect(h).toContain('data-rspd="XLK"');
    expect(h).toContain("click sel");
    expect(h).toContain("Força /h");
    expect(
      speedTableHtml(board, { intra: false, qOf: {}, sel: new Set(), color: () => "" }),
    ).toContain("/pregão");
  });
  it("transição: começa no anterior, termina no novo", () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    const to = [{ x: 10, y: 10, t: 1 }];
    expect(tweenTail([{ x: 0, y: 0 }], to, 0.5)).toEqual([{ x: 5, y: 5, t: 1 }]);
    expect(tweenTail([], to, 0.5)).toBe(to);
    expect(tweenRange([0, 10], [10, 20], 0.5)).toEqual([5, 15]);
  });
});
