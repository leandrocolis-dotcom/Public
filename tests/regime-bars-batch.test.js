import { describe, expect, it } from "vitest";
import { MAX_BATCH, parseSymbols } from "../api/intraday.js";
import { REGIME_SYMS } from "../assets/regime-history.js";
import { barsKey } from "../assets/bars-hub.js";

// 02/12/2026: o pêndulo pedia 42 símbolos num lote de até 40; em ordem alfabética, ^VIX e ^VIX3M ficavam de fora
describe("lote de barras do pêndulo", () => {
  it("cabe no limite da API, VIX incluído", () => {
    expect(REGIME_SYMS.length).toBeLessThanOrEqual(MAX_BATCH);
    const raw = decodeURIComponent(
      barsKey({ symbols: REGIME_SYMS, win: "short" }).split("symbols=")[1].split("&")[0],
    );
    const got = parseSymbols(raw);
    expect(got).toContain("^VIX");
    expect(got).toContain("^VIX3M");
    expect(got.length).toBe(REGIME_SYMS.length);
  });
});
