import { describe, expect, it } from "vitest";
import {
  COL_DEFAULT,
  COL_IDS,
  colNeeds,
  colsLayout,
  dropCol,
  setCols,
} from "../assets/watch-cols.js";

describe("colunas da Watchlist", () => {
  it("sem preferência: só as do padrão leve", () => {
    expect(colsLayout(null).shown).toEqual(COL_DEFAULT);
    expect(colsLayout(null).order).toEqual(COL_IDS);
  });
  it("preferência v2 (antiga): mantém a ordem, IFR 4 camadas some e volta ao padrão leve", () => {
    const old = { order: ["day", "rsi4", "surf", "price", "rsi"], hide: [], v: 2 };
    const l = colsLayout(old);
    expect(l.order).not.toContain("rsi4");
    expect(l.shown).toEqual(["day", "esc", "surf", "price", "rsi"]);
  });
  it("liga e desliga uma coluna e um grupo inteiro", () => {
    let p = setCols(null, ["m1", "m5"], true);
    expect(colsLayout(p).shown).toEqual([...COL_DEFAULT.slice(0, 4), "m1", "m5", "rsi"].sort((a, b) => COL_IDS.indexOf(a) - COL_IDS.indexOf(b))); // prettier-ignore
    p = setCols(p, ["m1", "m5"], false);
    expect(colsLayout(p).shown).toEqual(COL_DEFAULT);
  });
  it("arrasto: põe antes ou depois do alvo e guarda a ordem completa", () => {
    let p = dropCol(null, "rsi", "surf", false);
    expect(colsLayout(p).shown).toEqual(["rsi", "surf", "price", "day", "esc"]);
    p = dropCol(p, "rsi", "esc", true);
    expect(colsLayout(p).shown).toEqual(["surf", "price", "day", "esc", "rsi"]);
    expect(colsLayout(p).order).toHaveLength(COL_IDS.length);
    expect(dropCol(p, "rsi", "rsi", true).order).toEqual(colsLayout(p).order);
  });
  it("só busca o que está à vista ou filtrado", () => {
    expect(colNeeds(COL_DEFAULT)).toEqual({ trend: true, streak: false, acc: false, sess: false, rsi: true, esc: true, analysis: true }); // prettier-ignore
    expect(colNeeds(["price", "day"])).toEqual({ trend: false, streak: false, acc: false, sess: false, rsi: false, esc: false, analysis: false }); // prettier-ignore
    expect(colNeeds(["price"], { streak: true, acc: true }).streak).toBe(true);
    expect(colNeeds(["m5"]).streak).toBe(true);
  });
});
