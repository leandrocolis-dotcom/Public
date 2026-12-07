import { describe, expect, it } from "vitest";
import { carryZoom, niceStep, sessionRun, yBounds, zoomRange } from "../assets/chart-zoom.js";

describe("chart-zoom", () => {
  it("zoomRange aproxima em torno do ponto e respeita limites", () => {
    expect(zoomRange(101, null, 2, 0.5)).toEqual({ min: 25, max: 75 });
    expect(zoomRange(101, null, 2, 1)).toEqual({ min: 50, max: 100 });
    expect(zoomRange(101, { min: 0, max: 100 }, 1000, 0)).toEqual({ min: 0, max: 6 });
    expect(zoomRange(101, { min: 40, max: 60 }, 0.01)).toEqual({ min: 0, max: 100 });
    expect(zoomRange(101, { min: 40, max: 60 }, 1, 0.5, 100)).toEqual({ min: 0, max: 20 });
  });
  it("sessionRun pega o último trecho contínuo", () => {
    const s = ["post", "pre", "pre", "reg", "reg", "post", "post"];
    expect(sessionRun(s, "pre")).toEqual({ min: 1, max: 2 });
    expect(sessionRun(s, "post")).toEqual({ min: 5, max: 6 });
    expect(sessionRun(s, "x")).toBeNull();
  });
  it("yBounds refina o passo ao aproximar sem mudar valores", () => {
    const c = [100, 150, 200, 101, 102, 103];
    expect(yBounds([c], 0, 5).step).toBe(20);
    const z = yBounds([c], 3, 5);
    expect(z.step).toBeLessThan(1);
    expect(z.min).toBeLessThanOrEqual(101);
    expect(z.max).toBeGreaterThanOrEqual(103);
    expect(c).toEqual([100, 150, 200, 101, 102, 103]);
    expect(niceStep(10)).toBe(2);
  });
  it("carryZoom acompanha o fim quando a série cresce", () => {
    expect(carryZoom({ min: 80, max: 99, n: 100 }, 102)).toMatchObject({ min: 82, max: 101 });
    expect(carryZoom({ min: 10, max: 20, n: 100 }, 102)).toMatchObject({ min: 10, max: 20 });
  });
});
