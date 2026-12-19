// Sincronia incremental das edições (19/12/2026, egress do Supabase): planSync + um servidor falso com a mesma
// regra das funções de supabase/settings-delta.sql (entrada ganha "s" do servidor; "at" maior vence).
import { describe, expect, it } from "vitest";
import { CURSOR_SLACK, planSync, stampedKeys } from "../assets/settings-sync.js";

function fakeServer() {
  let clock = 1000;
  const data = {};
  return {
    data,
    pull(since) {
      const out = {};
      let cur = 0;
      for (const [k, v] of Object.entries(data)) {
        cur = Math.max(cur, v.s);
        if (since <= 0 || v.s > since) out[k] = { v: v.v, at: v.at, s: v.s };
      }
      return { cur, data: out };
    },
    put(delta) {
      clock += 10;
      for (const [k, e] of Object.entries(delta))
        if (!data[k] || e.at > data[k].at) data[k] = { ...e, s: clock };
      return clock;
    },
  };
}

/** Um aparelho: pacote local { chave: { v, at } }, chaves sujas e cursor. */
function device(srv) {
  const d = { local: {}, dirty: new Set(), cur: 0, bytes: 0 };
  d.edit = (k, v, at) => {
    d.local[k] = { v, at };
    d.dirty.add(k);
  };
  d.sync = () => {
    const delta = srv.pull(d.cur ? d.cur - CURSOR_SLACK : 0);
    d.bytes += JSON.stringify(delta.data).length;
    const { merged, pull, put } = planSync(d.local, delta.data, {
      full: !d.cur,
      dirty: [...d.dirty],
    });
    for (const k of pull) d.local[k] = { v: merged[k].v, at: merged[k].at };
    const cur = Math.max(d.cur, delta.cur);
    if (Object.keys(put).length) srv.put(put);
    d.onPut?.();
    d.dirty.clear();
    d.cur = cur;
  };
  return d;
}

describe("sincronia incremental das edições", () => {
  it("1ª sincronia lê tudo, sobe o que só existe aqui e adota o que é mais novo na nuvem", () => {
    const local = { a: { v: 1, at: 10 }, b: { v: 2, at: 50 } };
    const remote = { a: { v: 9, at: 20 }, c: { v: 3, at: 5 } };
    const { pull, put } = planSync(local, remote, { full: true });
    expect(pull.sort()).toEqual(["a", "c"]);
    expect(put).toEqual({ b: { v: 2, at: 50 } });
  });

  it("depois do cursor só sobe o que foi editado aqui", () => {
    const local = { a: { v: 1, at: 10 }, b: { v: 2, at: 50 } };
    expect(planSync(local, {}, { dirty: [] }).put).toEqual({});
    expect(planSync(local, {}, { dirty: ["b"] }).put).toEqual({ b: { v: 2, at: 50 } });
  });

  it("edição de outro aparelho mais nova vence a suja daqui; mais velha perde", () => {
    const local = { a: { v: "aqui", at: 30 } };
    const newer = planSync(local, { a: { v: "lá", at: 40 } }, { dirty: ["a"] });
    expect(newer.pull).toEqual(["a"]);
    expect(newer.put).toEqual({});
    const older = planSync(local, { a: { v: "lá", at: 20 } }, { dirty: ["a"] });
    expect(older.pull).toEqual([]);
    expect(older.put).toEqual({ a: { v: "aqui", at: 30 } });
  });

  it("campo apagado aqui sobe como null", () => {
    const { put } = planSync({ a: { v: null, at: 70 } }, {}, { dirty: ["a"] });
    expect(put).toEqual({ a: { v: null, at: 70 } });
  });

  it("gravação de outro aparelho entre a leitura e a gravação não se perde (QA S10)", () => {
    const srv = fakeServer();
    const a = device(srv);
    const b = device(srv);
    a.edit("x", 1, 1);
    a.sync();
    b.sync();
    a.edit("y", 2, 2);
    a.onPut = () => {}; // B grava antes do put de A: simula pela ordem abaixo
    b.edit("raceB", 9, 3);
    const delta = srv.pull(a.cur); // A lê
    b.sync(); // B grava no meio
    const { put } = planSync(a.local, delta.data, { dirty: [...a.dirty] });
    srv.put(put); // A grava (s maior que o de B)
    a.dirty.clear();
    a.cur = Math.max(a.cur, delta.cur); // regra do app: cursor = o que a leitura viu
    a.sync();
    expect(a.local.raceB?.v).toBe(9);
  });

  it("carimbos mudados", () => {
    expect(stampedKeys({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 })).toEqual(["b", "c"]);
  });

  it("dois aparelhos convergem e, parado, a sincronia não baixa nada", () => {
    const srv = fakeServer();
    const pc = device(srv);
    const cel = device(srv);
    const big = "x".repeat(10000);
    pc.edit("pendulo.pnlCurve|d1", big, 1);
    pc.edit("pendulo.prefs|tema", "cofre", 2);
    pc.sync();
    cel.sync();
    expect(cel.local["pendulo.prefs|tema"].v).toBe("cofre");
    cel.edit("pendulo.prefs|tema", "safira", 3);
    cel.sync();
    pc.sync();
    expect(pc.local["pendulo.prefs|tema"].v).toBe("safira");
    // sem edição nova: a sincronia não baixa nada (nem a curva, a última gravada pelo PC)
    const before = pc.bytes;
    for (let i = 0; i < 10; i++) pc.sync();
    expect(pc.bytes - before).toBe(20); // "{}" por leitura
    expect(pc.local["pendulo.pnlCurve|d1"].v).toBe(big);
    expect(srv.data["pendulo.prefs|tema"].v).toBe("safira");
  });
});
