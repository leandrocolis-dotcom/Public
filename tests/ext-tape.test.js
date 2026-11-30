// Fita do pré/pós da Nasdaq (assets/ext-tape.js): leitura da resposta real e regra do tick.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseExtended, tapeRead, tickFlow } from "../assets/ext-tape.js";

const raw = JSON.parse(
  readFileSync(new URL("./fixtures/nasdaq-ext-qqq.json", import.meta.url), "utf8"),
);
describe("ext-tape", () => {
  it("lê volume consolidado, último preço e negócios (do mais velho ao mais novo)", () => {
    const e = parseExtended(raw.data);
    expect(e.volume).toBeGreaterThan(0);
    expect(e.last).toBeGreaterThan(0);
    expect(e.trades.length).toBeGreaterThan(0);
  });
  it("regra do tick: alta = comprador, queda = vendedor, igual herda", () => {
    const tr = [100, 101, 101, 102, 101, 100, 100, 101, 102, 103, 103].map((p, i) => ({
      t: String(i),
      p,
      v: 10,
    }));
    // lados: +,(+),+,-,-,(-),+,+,+,(+) → 7 de 10 compradores
    expect(tickFlow(tr)).toBeCloseTo(0.7, 5);
    expect(tickFlow(tr.slice(0, 5))).toBeNull();
  });
  it("volume fraco (< 1% do médio) marca thin", () => {
    const r = tapeRead("QQQ", "pre", { volume: 100000, trades: [] }, 50e6);
    expect(r.thin).toBe(true);
    expect(r.pctAvg).toBeCloseTo(0.002, 6);
  });
});
