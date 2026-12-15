import { describe, expect, it, vi } from "vitest";
import { startWebullPoll, wbAble, wbIdOf, wbTick } from "../assets/webull-poll.js";

const row = (o) => ({ symbol: "NVDA", status: "T", close: "124.5", pPrice: null, tradeTime: "2026-12-14T20:00:01.250+0000", ...o }); // prettier-ignore

describe("Webull no aparelho", () => {
  it("pregão usa close; pré/pós usam pPrice; hora em ms", () => {
    expect(wbTick(row())).toEqual({ id: "NVDA", price: 124.5, time: Date.parse("2026-12-14T20:00:01.250Z"), mh: 1 }); // prettier-ignore
    expect(wbTick(row({ status: "A", pPrice: "124.78" }))).toMatchObject({ price: 124.78, mh: 2 });
    expect(wbTick(row({ status: "F", pPrice: "123.1" }))).toMatchObject({ price: 123.1, mh: 0 });
  });
  it("fechado, sem preço ou sem hora = nada", () => {
    expect(wbTick(row({ status: "C" }))).toBeNull();
    expect(wbTick(row({ status: "A", pPrice: null }))).toBeNull();
    expect(wbTick(row({ tradeTime: null }))).toBeNull();
    expect(wbTick(null)).toBeNull();
  });
  it("só ações/ETFs dos EUA com ticker simples; id pelo ticker exato", () => {
    expect(wbAble("SOXL")).toBe(true);
    expect(["^VIX", "ES=F", "PETR4.SA", "BRK-B"].some(wbAble)).toBe(false);
    const res = { data: [{ symbol: "NVDL", tickerId: 1, regionCode: "US" }, { symbol: "NVDA", tickerId: 913257561, regionCode: "US" }] }; // prettier-ignore
    expect(wbIdOf("NVDA", res)).toBe(913257561);
    expect(wbIdOf("XYZ", res)).toBeNull();
  });
  it("consulta em lote, repassa só negócio novo e pausa depois de falhas seguidas", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-14T20:00:02Z") });
    let px = 124.5;
    let t = "2026-12-14T20:00:01.250+0000";
    let down = false;
    const urls = [];
    const fetchFn = async (u) => {
      urls.push(u);
      if (down) return { ok: false, status: 500 };
      const body = u.includes("/search/")
        ? { data: [{ symbol: "NVDA", tickerId: 913257561, regionCode: "US" }] }
        : [row({ close: String(px), tradeTime: t })];
      return { ok: true, json: async () => body };
    };
    const got = [];
    const h = startWebullPoll({ syms: () => ["NVDA", "^VIX"], wanted: () => true, inject: (x) => got.push(...x), fetchFn, cfg: { everyMs: 1_000, maxSyms: 40, failPause: 60_000, maxFails: 3 } }); // prettier-ignore
    await vi.advanceTimersByTimeAsync(10);
    expect(got).toHaveLength(1);
    expect(urls.some((u) => u.includes("bgw/quote/realtime?ids=913257561&"))).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000); // mesmo negócio: não repassa de novo
    expect(got).toHaveLength(1);
    px = 124.6;
    t = "2026-12-14T20:00:02.900+0000";
    await vi.advanceTimersByTimeAsync(1_000);
    expect(got.at(-1)).toMatchObject({ price: 124.6 });
    down = true;
    await vi.advanceTimersByTimeAsync(3_500);
    const n = urls.length;
    await vi.advanceTimersByTimeAsync(30_000); // pausa de 60 s após 3 falhas
    expect(urls.length).toBe(n);
    h.stop();
    vi.useRealTimers();
  });
});
