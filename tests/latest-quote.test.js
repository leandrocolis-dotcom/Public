import { describe, expect, it } from "vitest";
import { latestQuote } from "../assets/asset-pop.js";

describe("latestQuote (fim do gráfico com pré/pós/noite)", () => {
  const q = { p: 86.27, t: 1000, pc: 76.64, xp: 87.27, xt: 2000 };
  it("pós mais novo que o regular vence", () => expect(latestQuote(q).p).toBe(87.27));
  it("noite mais nova vence o pós", () =>
    expect(latestQuote(q, { xp: 88.1, at: 3000_000 }).p).toBe(88.1));
  it("pc segue o fechamento oficial", () =>
    expect(latestQuote(q, { xp: 88.1, at: 3000_000 }).pc).toBe(76.64));
  it("sem extendido = regular", () => expect(latestQuote({ p: 5, t: 10, pc: 4 }).p).toBe(5));
});
