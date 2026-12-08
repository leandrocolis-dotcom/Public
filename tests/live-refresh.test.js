import { describe, it, expect, beforeEach } from "vitest";
import { injectQuotes } from "../assets/live-refresh.js";
import { hubQuote } from "../assets/quote-hub.js";
import { state } from "../assets/state.js";

describe("injectQuotes", () => {
  beforeEach(() => {
    state.liveRaw = { quotes: { AAA: { p: 10, t: 100 } }, count: 1 };
  });
  it("cotação mais nova entra na base e na central", () => {
    expect(injectQuotes({ AAA: { p: 11, t: 200 } })).toBe(true);
    expect(state.liveRaw.quotes.AAA.p).toBe(11);
    expect(hubQuote("AAA").p).toBe(11);
  });
  it("cotação mais velha não muda a base", () => {
    const before = state.liveRaw;
    expect(injectQuotes({ AAA: { p: 9, t: 50 } })).toBe(false);
    expect(state.liveRaw).toBe(before);
  });
  it("sem base ao vivo só guarda na central", () => {
    state.liveRaw = null;
    expect(injectQuotes({ BBB: { p: 5, t: 1 } })).toBe(false);
    expect(hubQuote("BBB").p).toBe(5);
  });
});
