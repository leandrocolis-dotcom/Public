import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchJSON, clearMemo } from "../assets/net.js";

afterEach(() => (vi.unstubAllGlobals(), clearMemo()));

describe("fetchJSON reaproveita resposta recente", () => {
  it("mesma URL em seguida não vai à rede de novo; fresh força", async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ v: 1 }) }));
    vi.stubGlobal("fetch", f);
    await fetchJSON("api/x?memo=1");
    await fetchJSON("api/x?memo=1");
    expect(f).toHaveBeenCalledTimes(1);
    await fetchJSON("api/x?memo=1", { fresh: true });
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("erro não fica guardado", async () => {
    const f = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    vi.stubGlobal("fetch", f);
    await expect(fetchJSON("api/x?memo=2")).rejects.toThrow();
    await expect(fetchJSON("api/x?memo=2")).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(2);
  });
});

import { absorb, hubQuote, hub } from "../assets/quote-hub.js";
describe("absorb", () => {
  it("guarda só cotação com preço", () => {
    absorb({ AAA: { p: 10 }, BBB: { p: 0 } }, 5);
    expect(hubQuote("AAA").p).toBe(10);
    expect(hubQuote("BBB")).toBeNull();
    expect(hub.at.AAA).toBe(5);
  });
});

import { pctS, usdS } from "../assets/format.js";
describe("pctS/usdS", () => {
  it("sinal real e traço sem número", () => {
    expect(pctS(-0.0123, 1)).toMatch(/^−1[.,]2%$/);
    expect(usdS(1500, 0)).toMatch(/^\+US\$ 1[.,]?500$/);
    expect(pctS(NaN, 1)).toBe("–");
  });
});
