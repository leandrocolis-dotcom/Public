import { describe, expect, it } from "vitest";
import { classify, dailyCtx, liquidity, riskR, surfCmp, surfRead } from "../assets/surf-motor.js";

const ramp = (n, a = 100, step = 0.002, noise = 0.0015) =>
  Array.from(
    { length: n },
    (_, i) => a * Math.exp(step * i + (i % 3 === 0 ? noise : i % 3 === 1 ? -noise / 2 : 0)),
  );
const ok = { ok: true };

describe("surf-motor", () => {
  it("contexto diário", () => {
    const up = Array.from({ length: 60 }, (_, i) => 100 + i);
    const spy = Array.from({ length: 60 }, () => 100);
    expect(dailyCtx(up, spy)).toBe("ALTA");
    expect(dailyCtx([...up].reverse(), spy)).toBe("QUEDA");
    expect(dailyCtx(up.slice(0, 49), spy)).toBe("INDEFINIDO");
  });
  it("risco R = 0,5 × movimento médio", () => {
    const c = Array.from({ length: 15 }, (_, i) => 50 + (i % 2) * 2);
    expect(riskR(c)).toBeCloseTo(1, 9);
    expect(riskR(c.slice(0, 10))).toBeNull();
  });
  it("funil de estados", () => {
    expect(classify({ rd: { t: 2.4, vr: 1.2 }, liq: ok, ctx: "NEUTRO", mode: "A" }).estado).toBe(
      "PRONTO",
    );
    expect(
      classify({ rd: { t: 2.4, vr: 1.2 }, liq: ok, ctx: "NEUTRO", mode: "A+CTX" }).estado,
    ).toBe("ARMANDO");
    expect(classify({ rd: { t: 2.4, vr: 1.2 }, liq: ok, ctx: "QUEDA", mode: "A+CTX" }).estado).toBe(
      "EVITAR",
    );
    expect(
      classify({ rd: { t: -2.4, vr: 1.2 }, liq: ok, ctx: "QUEDA", mode: "A+CTX" }).estado,
    ).toBe("PRONTO");
    expect(classify({ rd: { t: 1.7, vr: 1.2 }, liq: ok, ctx: "NEUTRO", mode: "A" }).estado).toBe(
      "ARMANDO",
    );
    expect(classify({ rd: { t: 1.2, vr: 1.2 }, liq: ok, ctx: "NEUTRO", mode: "A" }).estado).toBe(
      "NEUTRO",
    );
  });
  it("sessão e liquidez", () => {
    expect(liquidity({ nyMin: 8 * 60, nBars: 40 }).motivo).toMatch(/fora/);
    expect(liquidity({ nyMin: 11 * 60, nBars: 20 }).estado).toBe("SEM_LEITURA");
    expect(liquidity({ nyMin: 15 * 60 + 30, nBars: 70 }).motivo).toMatch(/fim/);
    expect(liquidity({ nyMin: 13 * 60, nBars: 50, adv: 1e6 }).motivo).toMatch(/giro/);
    expect(liquidity({ nyMin: 13 * 60, nBars: 50, adv: 5e7, spreadBp: 20 }).motivo).toMatch(
      /spread/,
    );
    expect(liquidity({ nyMin: 13 * 60, nBars: 50, adv: 5e7 }).ok).toBe(true);
  });
  it("leitura completa determinística + stop", () => {
    const inp = { c: ramp(45), nyMin: 13 * 60, adv: 5e7, closesD: Array.from({ length: 60 }, (_, i) => 100 + i), spyD: Array(60).fill(100) }; // prettier-ignore
    const a = surfRead(inp);
    expect(JSON.stringify(a)).toBe(JSON.stringify(surfRead(inp)));
    expect(a.ver).toMatch(/^surf-/);
    if (a.estado === "PRONTO") expect(a.stop).toBeLessThan(a.entry);
  });
  it("ordem: PRONTO antes, |t| maior antes", () => {
    const xs = [{ estado: "EVITAR", t: 3 }, { estado: "PRONTO", t: 2.1 }, { estado: "PRONTO", t: -3 }, { estado: "ARMANDO", t: 1.8 }]; // prettier-ignore
    expect(xs.sort(surfCmp).map((x) => x.t)).toEqual([-3, 2.1, 1.8, 3]);
  });
});
