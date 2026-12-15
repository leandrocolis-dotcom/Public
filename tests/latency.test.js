import { describe, expect, it } from "vitest";
import { lagChip, lagSample, lagSummary, pushLag } from "../assets/latency.js";

// quarta 10/12/2026 11:00 NY (pregão aberto) = 16:00 UTC
const now = Date.UTC(2026, 11, 10, 16, 0, 0);
const t = now / 1000;

describe("latência dos preços", () => {
  it("negócio mais recente dos líquidos, separa fonte e entrega", () => {
    const q = { SPY: { t: t - 10 }, QQQ: { t: t - 12 }, NVDA: { t: t - 400 }, XYZ: { t: t - 5 } };
    const s = lagSample(q, now, new Date(now - 3000).toISOString());
    expect(s.lag).toBe(10);
    expect(s.net).toBe(3);
    expect(s.src).toBe(7);
  });
  it("usa o pré/pós (xt) se mais novo e ignora parado > 30 min", () => {
    const s = lagSample({ SPY: { t: t - 5000, xt: t - 8 }, QQQ: { t: t - 4000 } }, now);
    expect(s.lag).toBe(8);
  });
  it("pós: ativos parados há minutos não inflam a latência", () => {
    const post = Date.UTC(2026, 11, 10, 21, 20, 0) / 1000; // 16:20 NY
    const q = { SPY: { t: post - 1200, xt: post - 2 }, IWM: { t: post - 1200, xt: post - 400 }, DIA: { t: post - 1200, xt: post - 600 }, MSFT: { t: post - 1200, xt: post - 90 } }; // prettier-ignore
    expect(lagSample(q, post * 1000).lag).toBe(2);
  });
  it("mercado fechado = sem amostra", () => {
    const sat = Date.UTC(2026, 11, 12, 16, 0, 0);
    expect(lagSample({ SPY: { t: sat / 1000 - 5 } }, sat)).toBeNull();
    expect(lagChip(null).text).toBe("–");
  });
  it("média dos pacotes recentes e tom", () => {
    let log = pushLag([], { at: now - 30000, lag: 10, src: 8, net: 2, n: 3 }, now);
    log = pushLag(log, { at: now, lag: 30, src: 28, net: 2, n: 3 }, now);
    log = pushLag(log, null, now);
    const sum = lagSummary(log, now);
    expect(sum.avg).toBe(20);
    expect(lagChip(sum)).toMatchObject({ text: "20s", tone: "ok" });
    expect(lagSummary(log, now + 11 * 60_000)).toBeNull();
  });
});
