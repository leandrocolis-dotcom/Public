import { describe, expect, it } from "vitest";
import { gridLayout, validLay } from "../assets/data-grid.js";
import { IFR_COLS, IFR_LAY_V, toneSum } from "../assets/rsi-view.js";

describe("layout padrão da tabela IFR (v2)", () => {
  it("mostra as 12 colunas principais (com o Motor intraday, Escadinha, Velocidade e Liquidez), na ordem pedida", () => {
    const lay = gridLayout(IFR_COLS, validLay({}, IFR_LAY_V));
    const shown = ["sym", ...lay.order.filter((id) => !lay.hide.has(id))];
    expect(shown).toEqual([
      "sym",
      "todo",
      "ix",
      "rank",
      "tr",
      "esc",
      "spd",
      "liq",
      "entry",
      "div",
      "px",
      "m5",
    ]);
    expect(lay.order).toContain("swing");
  });
  it("layout salvo antigo (sem versão) volta ao padrão uma vez; o da versão nova vale", () => {
    const old = {
      order: ["tr", "todo", "band"],
      hide: ["comp"],
      sort: { key: "rank", dir: "desc" },
    };
    expect(validLay(old, IFR_LAY_V)).toEqual({});
    const novo = { ...old, v: IFR_LAY_V };
    expect(validLay(novo, IFR_LAY_V)).toBe(novo);
    expect(validLay(undefined, IFR_LAY_V)).toEqual({});
    expect(validLay(old, 0)).toBe(old);
  });
  it("resumo conta os tons do O que fazer", () => {
    const rows = [
      { todo: { tone: "sell" } },
      { todo: { tone: "buy" } },
      { todo: { tone: "buy" } },
      { todo: { tone: "hold" } },
    ];
    const s = toneSum(rows);
    expect(s).toContain("1 proteger");
    expect(s).toContain("2 comprar");
    expect(s).toContain("0 aguardar");
    expect(s).toContain("1 manter");
  });
});
