import { describe, expect, it, vi } from "vitest";
import { decodeTick, patchAll, streamable, tickPatch } from "../assets/yahoo-stream.js";

// monta uma mensagem protobuf PricingData mínima (campos 1, 2, 3, 7) em base64
function enc({ id, price, time, mh }) {
  const out = [];
  const varint = (n) => {
    while (n >= 128) {
      out.push((n % 128) | 128);
      n = Math.floor(n / 128);
    }
    out.push(n);
  };
  const idB = new TextEncoder().encode(id);
  out.push(0x0a);
  varint(idB.length);
  out.push(...idB);
  out.push(0x15);
  const f = new DataView(new ArrayBuffer(4));
  f.setFloat32(0, price, true);
  out.push(...new Uint8Array(f.buffer));
  out.push(0x18);
  varint(time * 2); // zigue-zague de positivo
  if (mh != null) {
    out.push(0x38);
    varint(mh);
  }
  return btoa(String.fromCharCode(...out));
}

describe("streamer do Yahoo", () => {
  it("decodifica ticker, preço, hora e sessão", () => {
    const t = decodeTick(enc({ id: "SOXL", price: 41.37, time: 1797246000123, mh: 0 }));
    expect(t.id).toBe("SOXL");
    expect(t.price).toBeCloseTo(41.37, 4);
    expect(t.time).toBe(1797246000123);
    expect(t.mh).toBe(0);
  });
  it("lixo não quebra", () => {
    expect(decodeTick("@@@")).toBeNull();
    expect(decodeTick("")).toBeNull();
    expect(decodeTick(btoa("\x0a\x05AB"))).toBeNull();
  });
  it("pregão: preço e hora; nunca volta no tempo; salto absurdo fora", () => {
    const cur = { p: 100, t: 1000, pc: 99 };
    expect(tickPatch(cur, { price: 100.5, time: 1001_000, mh: 1 })).toEqual({
      p: 100.5,
      t: 1001,
      st: 1001,
    });
    expect(tickPatch(cur, { price: 100.5, time: 999_000, mh: 1 })).toBeNull();
    expect(tickPatch(cur, { price: 140, time: 1001_000, mh: 1 })).toBeNull();
    expect(tickPatch(null, { price: 1, time: 1_000_000, mh: 1 })).toBeNull();
  });
  it("pré e pós: campos estendidos contra o fechamento regular", () => {
    const cur = { p: 100, t: 1000 };
    const pre = tickPatch(cur, { price: 101, time: 2000_000, mh: 0 });
    expect(pre).toMatchObject({ xk: "pre", xp: 101, xt: 2000 });
    expect(pre.xc).toBeCloseTo(0.01, 6);
    expect(tickPatch(cur, { price: 99, time: 2000_000, mh: 2 }).xk).toBe("post");
    expect(tickPatch({ ...cur, xt: 2500 }, { price: 99, time: 2000_000, mh: 2 })).toBeNull();
  });
  it("vários negócios do mesmo ativo: fica o mais novo", () => {
    const q = { NVDA: { p: 180, t: 10 } };
    const out = patchAll(q, [
      { id: "NVDA", price: 181, time: 30_000, mh: 1 },
      { id: "NVDA", price: 180.5, time: 20_000, mh: 1 },
      { id: "XXX", price: 5, time: 30_000, mh: 1 },
    ]);
    expect(out).toEqual({ NVDA: { p: 181, t: 30, st: 30 } });
  });
  it("só ações/ETFs dos EUA", () => {
    expect(streamable("SOXL")).toBe(true);
    expect(streamable("BRK-B")).toBe(true);
    expect(streamable("^VIX")).toBe(false);
    expect(streamable("ES=F")).toBe(false);
    expect(streamable("PETR4.SA")).toBe(false);
  });
});

describe("streamer do Yahoo: correções do QA (14/12/2026)", () => {
  it("pacote do robô mais velho no preço ainda traz pc/volume/estado", async () => {
    const { mergeLive } = await import("../assets/live-feed.js");
    const prev = { fetched_at: "2026-12-14T14:30:01Z", quotes: { SOXL: { p: 41.5, t: 1002, pc: 38, v: 10, ms: "PRE" } } }; // prettier-ignore
    const msg = { fetched_at: "2026-12-14T14:30:05Z", count: 1, quotes: { SOXL: { p: 41.4, t: 1001, pc: 40, v: 500, ms: "REGULAR" } } }; // prettier-ignore
    const q = mergeLive(prev, msg, "rest").quotes.SOXL;
    expect(q).toMatchObject({ p: 41.5, t: 1002, pc: 40, v: 500, ms: "REGULAR" });
  });
  it("recarga: base antiga só leva o preço mais novo, não o pc/volume velhos", async () => {
    const { mergeLive } = await import("../assets/live-feed.js");
    const fresh = { fetched_at: "2026-12-14T14:31:00Z", count: 1, quotes: { SOXL: { p: 41.4, t: 1001, pc: 40, v: 500 } } }; // prettier-ignore
    const old = { fetched_at: "2026-12-14T14:30:00Z", count: 1, quotes: { SOXL: { p: 41.5, t: 1002, pc: 38, v: 10 } } }; // prettier-ignore
    // pacote da base mais velho que a busca, mas preço do streamer mais novo: o preço fica
    expect(mergeLive(fresh, old, "price").quotes.SOXL).toMatchObject({ p: 41.5, t: 1002, pc: 40 });
    expect(mergeLive(fresh, { ...old, errors: ["velho"] }, "price")).toMatchObject({ fetched_at: fresh.fetched_at, errors: undefined }); // prettier-ignore
    // pré já vencido da base antiga não volta
    const pre = { ...old, quotes: { SOXL: { p: 41.5, t: 1002, xp: 39, xt: 500, xk: "pre" } } };
    expect(mergeLive(fresh, pre, "price").quotes.SOXL.xp).toBeUndefined();
    const q2 = mergeLive({ ...fresh, fetched_at: "2026-12-14T14:29:00Z" }, old, "price").quotes
      .SOXL;
    expect(q2).toMatchObject({ p: 41.5, t: 1002, pc: 40, v: 500 });
    const strict = mergeLive({ ...fresh, fetched_at: "2026-12-14T14:29:00Z" }, { ...old, quotes: { SOXL: { p: 41, t: 900, pc: 1 } } }).quotes.SOXL; // prettier-ignore
    expect(strict.pc).toBe(40); // mais velho no modo padrão não entra
  });
  it("busca da carteira (rest) traz pc novo mesmo com preço do streamer mais novo", async () => {
    const { mergeQuotes } = await import("../assets/live-feed.js");
    const prev = { quotes: { NVDA: { p: 180, t: 2000, pc: 170 } } };
    const out = mergeQuotes(prev, { NVDA: { p: 179, t: 1990, pc: 175 } }, "rest").quotes.NVDA;
    expect(out).toMatchObject({ p: 180, t: 2000, pc: 175 });
    expect(mergeQuotes(prev, { NVDA: { p: 179, t: 1990, pc: 175 } })).toBe(prev);
  });
  it("servidor que aceita e derruba sem negócio não zera a espera", async () => {
    const { startYahooStream } = await import("../assets/yahoo-stream.js");
    vi.useFakeTimers();
    let tries = 0;
    class WS {
      constructor() {
        tries++;
        this.readyState = 1;
        setTimeout(() => this.onopen?.(), 5);
        setTimeout(() => this.onclose?.(), 10);
      }
      send() {}
      close() {}
    }
    const h = startYahooStream({ syms: () => ["SPY"], quotes: () => ({}), wanted: () => true, onPatch: () => {}, WS }); // prettier-ignore
    await vi.advanceTimersByTimeAsync(60_000);
    h.stop();
    vi.useRealTimers();
    expect(tries).toBeLessThanOrEqual(6);
  });
  it("mesmo segundo: fica o negócio mais novo", () => {
    const out = patchAll({ X: { p: 40, t: 10 } }, [
      { id: "X", price: 40.1, time: 20_100, mh: 1 },
      { id: "X", price: 40.5, time: 20_900, mh: 1 },
    ]);
    expect(out.X.p).toBe(40.5);
  });
  it("sessão 3 (estendida): pré antes do meio-dia de NY, pós depois", () => {
    const cur = { p: 100, t: 1 };
    expect(tickPatch(cur, { price: 100, time: Date.parse("2026-12-14T12:00:00Z"), mh: 3 }).xk).toBe(
      "pre",
    );
    expect(tickPatch(cur, { price: 100, time: Date.parse("2026-12-14T22:00:00Z"), mh: 3 }).xk).toBe(
      "post",
    );
  });
  it("reconexão espera (não tenta a cada segundo)", async () => {
    const { startYahooStream } = await import("../assets/yahoo-stream.js");
    vi.useFakeTimers();
    let tries = 0;
    class WS {
      constructor() {
        tries++;
        this.readyState = 0;
        setTimeout(() => this.onclose?.(), 10);
      }
      send() {}
      close() {}
    }
    const h = startYahooStream({ syms: () => ["SPY"], quotes: () => ({}), wanted: () => true, onPatch: () => {}, WS }); // prettier-ignore
    await vi.advanceTimersByTimeAsync(30_000);
    h.stop();
    vi.useRealTimers();
    expect(tries).toBeLessThanOrEqual(5); // 0, 2, 4, 8, 16 s ...
  });
  it("aplica o preço assim que chega e mantém no máximo 1 redesenho por flushMs", async () => {
    const { startYahooStream } = await import("../assets/yahoo-stream.js");
    vi.useFakeTimers({ now: 1_797_246_000_000 });
    let sock;
    class WS {
      constructor() {
        sock = this;
        this.readyState = 1;
        setTimeout(() => this.onopen?.(), 1);
      }
      send() {}
      close() {}
    }
    const at = [];
    const h = startYahooStream({ syms: () => ["SPY"], quotes: () => ({ SPY: { p: 699, t: 1 } }), wanted: () => true, onPatch: () => at.push(Date.now()), WS }); // prettier-ignore
    await vi.advanceTimersByTimeAsync(400); // no meio do ciclo fixo de 1,5 s
    const t0 = Date.now();
    sock.onmessage({ data: enc({ id: "SPY", price: 700, time: t0, mh: 1 }) });
    await vi.advanceTimersByTimeAsync(60);
    expect(at.length).toBe(1);
    expect(at[0] - t0).toBeLessThanOrEqual(60); // antes esperava até 1,1 s pelo ciclo
    sock.onmessage({ data: enc({ id: "SPY", price: 701, time: Date.now(), mh: 1 }) });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(at.length).toBe(1); // segura até completar 1,5 s desde a última aplicação
    await vi.advanceTimersByTimeAsync(600);
    expect(at.length).toBe(2);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(1_500);
    h.stop();
    vi.useRealTimers();
  });
  it("intervalo mínimo adaptável (gapMs) substitui o fixo", async () => {
    const { startYahooStream } = await import("../assets/yahoo-stream.js");
    vi.useFakeTimers({ now: 1_797_246_000_000 });
    let sock;
    class WS {
      constructor() {
        sock = this;
        this.readyState = 1;
        setTimeout(() => this.onopen?.(), 1);
      }
      send() {}
      close() {}
    }
    const at = [];
    const h = startYahooStream({
      syms: () => ["SPY"],
      quotes: () => ({ SPY: { p: 699, t: 1 } }),
      wanted: () => true,
      onPatch: () => at.push(Date.now()),
      cfg: {
        flushMs: 1_500,
        burstMs: 50,
        maxSyms: 80,
        maxJump: 0.25,
        resubMs: 10_000,
        gapMs: () => 400,
      },
      WS,
    });
    await vi.advanceTimersByTimeAsync(10);
    for (let k = 0; k < 20; k++) {
      sock.onmessage({ data: enc({ id: "SPY", price: 700 + k / 10, time: Date.now(), mh: 1 }) });
      await vi.advanceTimersByTimeAsync(100);
    }
    h.stop();
    vi.useRealTimers();
    expect(at.length).toBeGreaterThanOrEqual(4); // ~2 s / 400 ms (fixo de 1,5 s daria 2)
    for (let k = 1; k < at.length; k++) expect(at[k] - at[k - 1]).toBeGreaterThanOrEqual(400);
  });
  it("pacote do robô com hora à frente e preço velho não desfaz o negócio do streamer", async () => {
    const { mergeQuotes } = await import("../assets/live-feed.js");
    const prev = { quotes: { SOXL: { p: 32.2778, t: 1000, st: 1000, pc: 31 } } };
    // robô: hora do REST 2 s à frente, mas o último negócio que ele viu era 32,27
    const a = mergeQuotes(prev, { SOXL: { p: 32.27, t: 1002, pc: 31.1, v: 9 } }, "rest").quotes
      .SOXL;
    expect(a).toMatchObject({ p: 32.2778, t: 1000, pc: 31.1, v: 9 });
    // passado o prazo (robô claramente posterior), o robô vale
    const b = mergeQuotes(prev, { SOXL: { p: 32.4, t: 1015 } }, "rest").quotes.SOXL;
    expect(b).toMatchObject({ p: 32.4, t: 1015 });
    // mesmo preço: nada a proteger
    const c = mergeQuotes(prev, { SOXL: { p: 32.2778, t: 1003 } }, "rest").quotes.SOXL;
    expect(c.t).toBe(1003);
    // pós: idem para xp/xt
    const pp = {
      quotes: { SOXL: { p: 32, t: 900, xp: 32.5, xt: 1000, sx: 1000, xk: "post", xc: 0.0156 } },
    };
    const d = mergeQuotes(pp, { SOXL: { p: 32, t: 900, xp: 32.4, xt: 1004, xk: "post" } }, "rest")
      .quotes.SOXL;
    expect(d).toMatchObject({ xp: 32.5, xt: 1000 });
    // negócio novo do próprio streamer passa na hora (não é barrado pela janela)
    const e = mergeQuotes(prev, { SOXL: { p: 32.3, t: 1001, st: 1001, pc: 31 } }).quotes.SOXL;
    expect(e).toMatchObject({ p: 32.3, t: 1001, st: 1001 });
  });
  it("inject: negócio de outra fonte entra na mesma fila e respeita o limite", async () => {
    const { startYahooStream } = await import("../assets/yahoo-stream.js");
    vi.useFakeTimers({ now: 1_797_246_000_000 });
    class WS {
      constructor() {
        this.readyState = 1;
      }
      send() {}
      close() {}
    }
    const at = [];
    const h = startYahooStream({ syms: () => ["SPY"], quotes: () => ({ SPY: { p: 699, t: 1 } }), wanted: () => true, onPatch: (p) => at.push([Date.now(), p.SPY.p]), WS }); // prettier-ignore
    h.inject([{ id: "SPY", price: 700, time: Date.now(), mh: 1 }]);
    await vi.advanceTimersByTimeAsync(60);
    h.inject([{ id: "SPY", price: 701, time: Date.now(), mh: 1 }]);
    await vi.advanceTimersByTimeAsync(600);
    expect(at).toEqual([[1_797_246_000_050, 700]]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(at.at(-1)[1]).toBe(701);
    h.stop();
    vi.useRealTimers();
  });
});
