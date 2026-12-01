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
  it("no pregão (barra do dia mudando) ou base sem o último pregão: busca no Yahoo", () => {
    expect(baseIsFinal("2026-12-01", new Date("2026-12-01T20:00:00Z"))).toBe(false);
    expect(baseIsFinal("2026-11-30", new Date("2026-12-01T20:00:00Z"))).toBe(false);
    expect(baseIsFinal("2026-11-30", new Date("2026-12-01T21:20:00Z"))).toBe(false);
  });
  it("pré-mercado com a base de ontem: fechada (01/12/2026 06:40 NY, base até 30/11)", () => {
    expect(baseIsFinal("2026-11-30", new Date("2026-12-01T11:40:00Z"))).toBe(true);
  });
  it("segunda de manhã com a base de sexta; sábado com a base de sexta", () => {
    expect(baseIsFinal("2026-11-27", new Date("2026-11-30T12:00:00Z"))).toBe(true);
    expect(baseIsFinal("2026-11-27", new Date("2026-11-28T15:00:00Z"))).toBe(true);
  });
  it("01:13 UTC do dia seguinte ainda é o mesmo pregão em NY", () => {
    expect(baseIsFinal("2026-12-01", new Date("2026-12-02T01:13:00Z"))).toBe(true);
  });
});
