// Aceleração unificada (assets/accel.js): conta e sinais em séries sintéticas.
import { describe, expect, it } from "vitest";
import { ACC, accelAt, accelSignal } from "../assets/accel.js";

const noise = (i) => 1 + 0.004 * Math.sin(i * 1.7) + 0.003 * Math.cos(i * 0.9);
describe("accel", () => {
  it("série parada com ruído: U perto de zero; arranque no fim: U alto e sinal de entrada", () => {
    const flat = Array.from({ length: 160 }, (_, i) => 100 * noise(i));
    const a = accelAt(flat, flat.length - 1);
    expect(Math.abs(a.U)).toBeLessThan(40);
    const run = [
      ...flat,
      ...Array.from({ length: 6 }, (_, k) => flat.at(-1) * (1 + 0.006 * (k + 1))),
    ];
    const now = accelAt(run, run.length - 1);
    expect(now.U).toBeGreaterThan(ACC.enter);
    const sigs = run
      .map((_, i) => accelSignal(accelAt(run, i - 1), accelAt(run, i)))
      .filter(Boolean);
    expect(sigs).toContain("entrar");
  });
  it("queda forte: U negativo e saída depois de ter estado acima de zero", () => {
    const up = Array.from({ length: 160 }, (_, i) => 100 * (1 + 0.0015 * i) * noise(i));
    const dn = [...up, ...Array.from({ length: 6 }, (_, k) => up.at(-1) * (1 - 0.008 * (k + 1)))];
    expect(accelAt(dn, dn.length - 1).U).toBeLessThan(0);
    expect(accelSignal({ U: 10 }, { U: -5, vS: -1 })).toBe("sair");
    expect(accelSignal({ U: -10 }, { U: -5, vS: -1 })).toBe("aguardar");
  });
  it("sem barras suficientes: null", () => {
    expect(accelAt([1, 2, 3], 2)).toBeNull();
  });
});
