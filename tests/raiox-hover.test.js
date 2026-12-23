import { describe, expect, it } from "vitest";
import { rxAble, rxSyms, rxToggle } from "../assets/raiox-hover.js";

describe("Raio X: incluir/tirar com o mouse em cima do ativo", () => {
  it("só ações e ETFs dos EUA", () => {
    for (const s of ["NVDA", "SOXL", "BRK-B", "C"]) expect(rxAble(s)).toBe(true);
    for (const s of ["PETR4.SA", "^TNX", "ES=F", "BTC-USD", "", undefined, "7203.T"])
      expect(rxAble(s)).toBe(false);
  });
  it("inclui no fim, tira e não repete, sem mexer na lista original", () => {
    const l = ["NVDA", "MU"];
    expect(rxToggle(l, "AMD")).toEqual({ syms: ["NVDA", "MU", "AMD"], on: true, full: false });
    expect(rxToggle(l, "NVDA")).toEqual({ syms: ["MU"], on: false, full: false });
    expect(l).toEqual(["NVDA", "MU"]);
  });
  it("lista cheia: não inclui, mas ainda deixa tirar", () => {
    const l = ["A", "B"];
    expect(rxToggle(l, "C", 2)).toEqual({ syms: l, on: false, full: true });
    expect(rxToggle(l, "B", 2)).toEqual({ syms: ["A"], on: false, full: false });
  });
  it("preferências vazias ou antigas viram lista vazia", () => {
    expect(rxSyms(undefined)).toEqual([]);
    expect(rxSyms({})).toEqual([]);
    expect(rxSyms({ raiox: { syms: "NVDA" } })).toEqual([]);
    expect(rxSyms({ raiox: { syms: ["NVDA"] } })).toEqual(["NVDA"]);
  });
});
