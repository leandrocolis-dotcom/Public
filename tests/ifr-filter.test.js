import { describe, expect, it } from "vitest";
import { divKey, ifrActive, ifrPass, normIfrF, toggleIn } from "../assets/ifr-filter.js";

const row = (o = {}) => ({ sym: "TQQQ", todo: { tone: "buy" }, entry: false, div: null, sm: { st: "NORMAL" }, ...o }); // prettier-ignore

describe("filtros da tabela do IFR", () => {
  it("formato antigo { q, tone } vira o novo com padrões (tones = várias escolhas)", () => {
    expect(normIfrF({ q: "tq", tone: "sell" })).toEqual({ q: "tq", tones: ["sell"], list: "track", entry: false, div: [], st: [], tr: [], ix: [], esc: [], liq: [], side: [], m1: [], m5: [], m15: [], m60: [], rng: {},
      spdU: "min" }); // prettier-ignore
    expect(normIfrF(null).tones).toEqual([]);
    expect(normIfrF({ tone: "xx" }).tones).toEqual([]);
    expect(normIfrF({ tones: ["buy", "wait", "xx"] }).tones).toEqual(["buy", "wait"]);
  });
  it("divergência: forte, altista, baixista e em formação", () => {
    expect(divKey({ dir: 1, hot: true })).toBe("hot");
    expect(divKey({ dir: 1 })).toBe("up");
    expect(divKey({ dir: -1 })).toBe("down");
    expect(divKey({ dir: 1, forming: true })).toBe("none");
    expect(divKey(null)).toBe("none");
  });
  it("cada filtro bate com a sua coluna e valem juntos", () => {
    const f = normIfrF({ tone: "buy", entry: true });
    expect(ifrPass(row(), f)).toBe(false); // Comprar sem ✅ não passa no filtro ✅ Entrada
    expect(ifrPass(row({ entry: true }), f)).toBe(true);
    expect(ifrPass(row({ entry: true }), f, "entry")).toBe(true);
    const g = toggleIn(normIfrF({}), "div", "hot");
    expect(ifrPass(row({ div: { dir: 1, hot: true } }), g)).toBe(true);
    expect(ifrPass(row({ div: { dir: -1 } }), g)).toBe(false);
    const h = toggleIn(normIfrF({}), "st", "EXAUSTAO");
    expect(ifrPass(row(), h)).toBe(false);
    expect(ifrPass(row({ sm: { st: "EXAUSTAO" } }), h)).toBe(true);
    expect(toggleIn(h, "st", "EXAUSTAO").st).toEqual([]);
    expect(ifrActive({ ...g, tones: ["sell", "buy"], entry: true })).toBe(4);
    const m = normIfrF({ tones: ["buy", "sell"] });
    expect(ifrPass(row(), m)).toBe(true);
    expect(ifrPass(row({ todo: { tone: "wait" } }), m)).toBe(false);
    expect(ifrPass(row(), toggleIn(normIfrF({}), "div", "none"))).toBe(true); // "Sem divergência"
  });
  it("busca por ticker", () => {
    expect(ifrPass(row(), normIfrF({ q: "tq" }))).toBe(true);
    expect(ifrPass(row(), normIfrF({ q: "spy" }))).toBe(false);
  });
});
