import { describe, expect, it } from "vitest";
import { ifrPass, normIfrF, setRng } from "../assets/ifr-filter.js";

const row = (exh, reg) => ({
  sym: "X",
  read: { exh: { score: exh }, reg: { score: reg } },
  todo: {},
});

describe("faixa numérica do IFR", () => {
  it("combina várias faixas e ignora vazio", () => {
    let f = normIfrF({});
    f = setRng(f, "reg", 0, "40");
    f = setRng(f, "exh", 1, "30");
    expect(ifrPass(row(20, 50), f)).toBe(true);
    expect(ifrPass(row(35, 50), f)).toBe(false);
    expect(ifrPass(row(20, 10), f)).toBe(false);
    expect(ifrPass({ sym: "X", read: {}, todo: {} }, f)).toBe(false);
    f = setRng(setRng(f, "exh", 1, ""), "reg", 0, "");
    expect(f.rng).toEqual({});
  });
  it("descarta coluna desconhecida", () =>
    expect(normIfrF({ rng: { zz: [1, 2] } }).rng).toEqual({}));
});
