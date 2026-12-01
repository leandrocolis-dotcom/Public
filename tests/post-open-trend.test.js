import { describe, expect, it } from "vitest";
import { postOpenTrend } from "../assets/post-open-trend.js";
import { dayChecks } from "../scripts/post-open-study.mjs";

// 9h30 NY de 01/12/2026 (EST, UTC−5) = 14:30 UTC
const T0 = Date.UTC(2026, 11, 1, 14, 30) / 1000;
const day = (closes) => ({
  t: closes.map((_, i) => T0 + i * 300),
  h: closes.map((c) => c * 1.001),
  l: closes.map((c) => c * 0.999),
  c: closes,
});

describe("postOpenTrend", () => {
  it("espera a 7ª barra (10h05)", () => {
    expect(postOpenTrend(day([10, 9.8, 9.6, 9.5, 9.6, 9.7]))).toBeNull();
  });

  it("caiu na abertura e voltou a subir = ▲, medido contra a mínima e não contra a abertura", () => {
    const r = postOpenTrend(day([10, 9.8, 9.6, 9.5, 9.6, 9.7, 9.8, 9.9]));
    expect(r.dir).toBe(1);
    expect(r.ref).toBeCloseTo(9.5 * 0.999, 6);
    expect(r.dist).toBeGreaterThan(0.04); // ~ +4,3% desde a mínima, mesmo abaixo da abertura (10)
    expect(r.held).toBe(true);
  });

  it("acima da mínima mas caindo nos últimos 30 min = ▼", () => {
    const r = postOpenTrend(
      day([10, 9.8, 9.6, 9.5, 9.6, 9.7, 10.2, 10.3, 10.2, 10.1, 10, 9.9, 9.8]),
    );
    expect(r.dist).toBeGreaterThan(0);
    expect(r.mom).toBeLessThan(0);
    expect(r.dir).toBe(-1);
  });

  it("furou a mínima da abertura = ▼ e held falso", () => {
    const r = postOpenTrend(day([10, 9.9, 9.8, 9.8, 9.9, 9.9, 9.7, 9.6, 9.65]));
    expect(r.dir).toBe(-1);
    expect(r.held).toBe(false);
  });

  it("preço ao vivo substitui o último fechamento", () => {
    const r = postOpenTrend(day([10, 9.8, 9.6, 9.5, 9.6, 9.7, 9.8]), 9.4);
    expect(r.dir).toBe(-1);
  });
});

describe("estudo: dayChecks", () => {
  it("checa às :00/:30 de 10h30 a 15h e mede até o fechamento", () => {
    const closes = Array.from({ length: 78 }, (_, i) => 100 + i * 0.1);
    const ch = dayChecks(day(closes));
    expect(ch.map((c) => c.min)).toEqual([630, 660, 690, 720, 750, 780, 810, 840, 870, 900]);
    expect(ch.every((c) => c.rd.dir === 1 && c.rFec > 0 && c.r60 > 0)).toBe(true);
  });
});

describe("diário: tradesOf e summarize", async () => {
  const { tradesOf, summarize } = await import("../scripts/post-open-journal.mjs");
  it("gera R1/R2/H12/DN com custo e sem sobrepor operações", () => {
    const closes = Array.from({ length: 78 }, (_, i) => 100 + i * 0.1);
    const ts = tradesOf("X", dayChecks(day(closes)));
    expect(ts.filter((t) => t.r === "R1.FEC")).toHaveLength(1);
    expect(ts.filter((t) => t.r === "H12.FEC")).toHaveLength(1);
    expect(ts.filter((t) => t.r === "R1.S60").length).toBe(5); // 10:30, 11:30, 12:30, 13:30, 14:30
    expect(ts.some((t) => t.r.startsWith("DN"))).toBe(false);
  });
  it("veredito só com 20 pregões e acima do ▼", () => {
    const mk = (n, up, dn) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`d${i}`, [{ r: "R1.FEC", n: up }, { r: "DN.FEC", n: dn }]])); // prettier-ignore
    expect(summarize(mk(10, 0.01, 0), "R1.FEC").verdict).toBe("coletando");
    expect(summarize(mk(20, 0.01, 0), "R1.FEC").verdict).toBe("confirma");
    expect(summarize(mk(20, 0.0002, 0), "R1.FEC").verdict).toBe("não confirma");
    expect(summarize(mk(20, 0.01, 0.02), "R1.FEC").verdict).toBe("não confirma");
  });
});

describe("postOpenWindows", async () => {
  const { postOpenWindows } = await import("../assets/post-open-trend.js");
  it("lê 10m, 20m, 30m e 1h; a de 30 min é a regra base", () => {
    // caiu, voltou a subir e recuou nos últimos 10 min
    const r = postOpenWindows(
      day([10, 9.8, 9.6, 9.5, 9.6, 9.7, 9.8, 9.9, 10, 10.1, 10.2, 10.3, 10.4, 10.3]),
    );
    expect(Object.keys(r.w)).toEqual(["10m", "20m", "30m", "1h"]);
    expect(r.w["10m"].dir).toBe(-1);
    expect(r.w["20m"].dir).toBe(1);
    expect(r.w["30m"].dir).toBe(r.dir);
    expect(r.w["1h"].dir).toBe(1);
  });
});
