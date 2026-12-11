// IFR do gráfico parado (11/12/2026, SOXL congelado às 11h30): pedido pendurado na rede não pode travar as barras.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ERR_RETRY, STUCK_MS, barsCache, getBars, seriesAnywhere } from "../assets/bars-hub.js";
import { FETCH_TIMEOUT, fetchJSON } from "../assets/net.js";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  barsCache.clear();
});

const hang = (signal) =>
  new Promise((_, no) =>
    signal?.addEventListener("abort", () => no(signal.reason ?? new Error("abort"))),
  );

describe("pedido pendurado", () => {
  it("fetchJSON desiste no tempo limite (com 1 nova tentativa) em vez de esperar para sempre", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn((_, o) => hang(o.signal)),
    );
    const p = fetchJSON("api/x-hang", { fresh: true });
    const err = p.catch((e) => e);
    await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT * 2 + 2000);
    expect(String((await err)?.message ?? (await err))).toMatch(/tempo|abort/);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("chave com busca travada: a rede ignora o cancelamento e mesmo assim a próxima busca grava barras novas", async () => {
    vi.useFakeTimers();
    const key = "api/intraday?symbols=SOXL&win=rsix";
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(() => (++n <= 2 ? new Promise(() => {}) : Promise.resolve({ ok: true, status: 200, json: async () => ({ fetched_at: new Date().toISOString(), series: { SOXL: { t: [2] } } }) })))); // prettier-ignore
    getBars(key).catch(() => {});
    expect(barsCache.get(key).loading).toBe(true);
    await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT * 2 + 1500 + ERR_RETRY + 1000);
    const p = getBars(key);
    await vi.advanceTimersByTimeAsync(10);
    expect((await p).series.SOXL.t).toEqual([2]);
    expect(barsCache.get(key).loading).toBe(false);
  });

  it("entrada presa em 'carregando' há mais de STUCK_MS é liberada e busca de novo", async () => {
    const key = "api/intraday?symbols=ZZ&win=rsix";
    const now = Date.now();
    barsCache.set(key, { data: { series: { ZZ: { t: [1] } } }, exp: 0, loading: true, started: now - STUCK_MS - 1, promise: new Promise(() => {}), used: now, listeners: new Set() }); // prettier-ignore
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: true, status: 200, json: async () => ({ fetched_at: new Date().toISOString(), series: { ZZ: { t: [9] } } }) }))); // prettier-ignore
    expect((await getBars(key)).series.ZZ.t).toEqual([9]);
  });

  it("seriesAnywhere não usa lote vencido que está 'carregando' com barras antigas", () => {
    barsCache.set("api/intraday?symbols=A&win=rsix", {
      data: { series: { A: { t: [1] } } },
      exp: 10,
      loading: true,
    });
    expect(seriesAnywhere("A", "rsix", 20)).toBeNull();
  });
});

import { rsiFrame } from "../assets/rsi-calc.js";
describe("barra só confirma com dados buscados depois do fechamento", () => {
  const bars = (k) => {
    const t = Array.from({ length: k }, (_, i) => 1000 * 300 + i * 300);
    const c = t.map((_, i) => 10 + Math.sin(i / 3));
    return { t, o: c, h: c, l: c, c, v: c.map(() => 1), g: 0 };
  };
  it("busca antes do fim da última barra = ela fica de fora, mesmo com o relógio já depois", () => {
    const b = bars(40);
    const endLast = b.t.at(-1) + 300;
    const now = endLast + 60;
    expect(rsiFrame(b, "m5", now, { regular: false }).last).toBe(b.t.at(-1));
    expect(rsiFrame(b, "m5", now, { regular: false, asOf: endLast - 30 }).last).toBe(b.t.at(-2));
    expect(rsiFrame(b, "m5", now, { regular: false, asOf: endLast + 5 }).last).toBe(b.t.at(-2)); // < 15 s: não assentou
    expect(rsiFrame(b, "m5", now, { regular: false, asOf: endLast + 20 }).last).toBe(b.t.at(-1));
  });
});
