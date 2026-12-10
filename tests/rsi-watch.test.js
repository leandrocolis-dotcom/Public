import { describe, expect, it } from "vitest";
import { rsiActiveSyms, rsiMayNotify, rsiWatchApply, rsiWatchList } from "../assets/rsi-watch.js";

const port = ["TQQQ", "SOXL"];
describe("rsi-watch", () => {
  it("carteira ligada por padrão, nada mais", () => {
    expect(rsiActiveSyms(port, undefined)).toEqual(["TQQQ", "SOXL"]);
  });
  it("desligado manual respeitado e ativo novo da carteira entra ligado", () => {
    const c = rsiWatchApply(undefined, "toggle", "SOXL", port);
    expect(rsiActiveSyms([...port, "NVDA"], c)).toEqual(["TQQQ", "NVDA"]);
  });
  it("extra ligado e removível", () => {
    let c = rsiWatchApply(undefined, "add", "aapl", port);
    expect(rsiActiveSyms(port, c)).toEqual(["TQQQ", "SOXL", "AAPL"]);
    expect(rsiWatchList(port, c).find((x) => x.sym === "AAPL").port).toBe(false);
    c = rsiWatchApply(c, "only-port", null, port);
    expect(rsiActiveSyms(port, c)).toEqual(["TQQQ", "SOXL"]);
    c = rsiWatchApply(c, "all-off", null, port);
    expect(rsiActiveSyms(port, c)).toEqual([]);
  });
  it("filtro do aviso", () => {
    expect(rsiMayNotify("TQQQ", port, undefined)).toBe(true);
    expect(rsiMayNotify("MSFT", port, undefined)).toBe(false);
    expect(rsiMayNotify("TQQQ", port, { notify: false })).toBe(false);
    expect(rsiMayNotify("SOXL", port, { off: ["SOXL"] })).toBe(false);
  });
});

import {
  groupOfEv,
  listGroups,
  listSymMap,
  rsiListApply,
  rsiListMayNotify,
} from "../assets/rsi-watch.js";
describe("avisos do IFR por lista", () => {
  const lists = [
    { id: "a", syms: ["nvda", "AMD"] },
    { id: "b", syms: ["AMD", "TSLA"] },
    { id: "c", syms: ["SPY"] },
  ];
  it("grupos dos eventos", () => {
    expect(groupOfEv("entry")).toBe("entry");
    expect(groupOfEv("divBull")).toBe("reversal");
    expect(groupOfEv("fim")).toBeNull();
  });
  it("aplica e limpa tipos por lista", () => {
    let r = rsiListApply({}, "a", "entry", true);
    r = rsiListApply(r, "a", "reversal", true);
    r = rsiListApply(r, "a", "xx", true);
    expect(listGroups(r, "a")).toEqual(["entry", "reversal"]);
    r = rsiListApply(r, "a", "entry", false);
    r = rsiListApply(r, "a", "reversal", false);
    expect(r).toEqual({});
  });
  it("união por ativo; lista sem tipo não avisa; chave geral silencia", () => {
    const r = { a: ["entry"], b: ["reversal"] };
    const m = listSymMap(lists, r);
    expect([...m.keys()].sort()).toEqual(["AMD", "NVDA", "TSLA"]);
    expect(rsiListMayNotify("AMD", "entry", m)).toBe(true);
    expect(rsiListMayNotify("AMD", "divBear", m)).toBe(true);
    expect(rsiListMayNotify("NVDA", "divBear", m)).toBe(false);
    expect(rsiListMayNotify("SPY", "entry", m)).toBe(false);
    expect(rsiListMayNotify("AMD", "entry", m, false)).toBe(false);
    expect(rsiListMayNotify("AMD", "fim", m)).toBe(false);
  });
});
