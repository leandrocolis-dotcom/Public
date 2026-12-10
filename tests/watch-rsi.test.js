import { describe, it, expect } from "vitest";
import { rsiDaily, watchRsi } from "../assets/watch-rsi.js";

const t = (n) => Array.from({ length: n }, (_, i) => 1000 + i * 300);
describe("watchRsi", () => {
  it("null com menos de 15 barras fechadas", () => {
    expect(watchRsi(t(14), Array(14).fill(10), 1e9)).toBeNull();
  });
  it("só sobe = 100 (sobrecompra, tom dn)", () => {
    const r = watchRsi(
      t(20),
      t(20).map((_, i) => 10 + i),
      1e9,
    );
    expect(r).toMatchObject({ v: 100, zone: "sobrecompra", tone: "dn" });
  });
  it("só cai = sobrevenda e ignora barra aberta", () => {
    const c = t(16).map((_, i) => 50 - i);
    expect(watchRsi(t(16), c, 1e9).zone).toBe("sobrevenda");
    expect(watchRsi(t(15), c.slice(0, 15), 1000 + 14 * 300 + 10)).toBeNull();
  });
});

describe("rsiDaily", () => {
  const up = Array.from({ length: 20 }, (_, i) => 10 + i);
  it("histórico curto = null; só sobe = 100", () => {
    expect(rsiDaily(up.slice(0, 13), 23)).toBeNull();
    expect(rsiDaily(up, 40)).toBe(100);
  });
  it("preço ao vivo entra como fechamento de hoje", () => {
    const alt = Array.from({ length: 30 }, (_, i) => 100 + (i % 2 ? 1 : -1));
    expect(rsiDaily(alt, 90)).toBeLessThan(rsiDaily(alt, 110));
  });
});
