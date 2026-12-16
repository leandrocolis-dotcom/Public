import { describe, it, expect } from "vitest";
import {
  trigCfg,
  trigSet,
  trigOn,
  trigStep,
  trigAlert,
  TRIG_COOL_MS,
} from "../assets/trig-list.js";
import { rsiPushSyms } from "../assets/rsi-push.js";

describe("lista 🎯 Gatilhos", () => {
  it("normaliza e edita", () => {
    expect(trigCfg({ nvda: "buy", X: "zz", "1A": "sell" })).toEqual({ NVDA: "buy" });
    let c = trigSet({}, "tsla", "sell");
    c = trigSet(c, "NVDA", "buy");
    expect(c).toEqual({ TSLA: "sell", NVDA: "buy" });
    expect(trigSet(c, "TSLA", null)).toEqual({ NVDA: "buy" });
  });
  it("lado decide o tom", () => {
    expect(trigOn("buy", { tone: "buy" })).toBe(true);
    expect(trigOn("buy", { tone: "buy" }, { falling: true })).toBe(false);
    expect(trigOn("buy", { tone: "sell" })).toBe(false);
    expect(trigOn("sell", { tone: "sell" }, { falling: true })).toBe(true);
    expect(trigOn("sell", { tone: "wait" })).toBe(false);
  });
  it("dispara só na passagem de não para sim, com cooldown", () => {
    expect(trigStep(undefined, true, 1e9).fire).toBe(false); // sem memória: não dispara
    const a = trigStep({ on: false, at: 0 }, true, 1e9);
    expect(a.fire).toBe(true);
    expect(trigStep(a.next, true, 1e9 + 1).fire).toBe(false);
    const off = trigStep(a.next, false, 1e9 + 2).next;
    expect(trigStep(off, true, 1e9 + 60_000).fire).toBe(false);
    expect(trigStep(off, true, 1e9 + TRIG_COOL_MS).fire).toBe(true);
  });
  it("texto e push incluem a lista mesmo com avisos gerais desligados", () => {
    expect(trigAlert("NVDA", "buy", { label: "Comprar: recuo na alta", tip: "x. y" }, 10).title).toContain("COMPRAR"); // prettier-ignore
    expect(rsiPushSyms({ rsiWatch: { notify: false }, trig: { NVDA: "sell" } }, [])).toEqual(["NVDA"]); // prettier-ignore
  });
});
