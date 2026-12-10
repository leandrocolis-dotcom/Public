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
