import { describe, it, expect } from "vitest";
import { watchRsi } from "../assets/watch-rsi.js";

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
