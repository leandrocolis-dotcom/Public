import { describe, expect, it } from "vitest";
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
    expect(tickPatch(cur, { price: 100.5, time: 1001_000, mh: 1 })).toEqual({ p: 100.5, t: 1001 });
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
    expect(out).toEqual({ NVDA: { p: 181, t: 30 } });
  });
  it("só ações/ETFs dos EUA", () => {
    expect(streamable("SOXL")).toBe(true);
    expect(streamable("BRK-B")).toBe(true);
    expect(streamable("^VIX")).toBe(false);
    expect(streamable("ES=F")).toBe(false);
    expect(streamable("PETR4.SA")).toBe(false);
  });
});
