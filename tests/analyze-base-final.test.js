import { describe, expect, it } from "vitest";
import { baseIsFinal, nyNow } from "../api/analyze.js";

describe("base diária já fechada (varredura sem pedir barras ao Yahoo)", () => {
  it("nyNow converte para o horário de NY (01/12/2026 21:30 UTC = 16:30 em NY)", () => {
    expect(nyNow(new Date("2026-12-01T21:30:00Z"))).toEqual({
      date: "2026-12-01",
      min: 16 * 60 + 30,
    });
  });
  it("base com o pregão de hoje depois das 16:15 de NY: fechada", () => {
    expect(baseIsFinal("2026-12-01", new Date("2026-12-01T21:20:00Z"))).toBe(true);
  });
  it("antes das 16:15 de NY ou base de ontem: busca o dia no Yahoo", () => {
    expect(baseIsFinal("2026-12-01", new Date("2026-12-01T20:00:00Z"))).toBe(false);
    expect(baseIsFinal("2026-11-30", new Date("2026-12-01T21:20:00Z"))).toBe(false);
  });
  it("01:13 UTC do dia seguinte ainda é o mesmo pregão em NY", () => {
    expect(baseIsFinal("2026-12-01", new Date("2026-12-02T01:13:00Z"))).toBe(true);
  });
});
