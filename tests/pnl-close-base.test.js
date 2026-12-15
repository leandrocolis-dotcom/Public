import { describe, expect, it } from "vitest";
import { closeBefore, prevPhoto, updateDay, dayStatus } from "../assets/pnl.js";

// 14/12/2026: a base do dia é a carteira do fim do dia anterior ao FECHAMENTO, não ao preço da hora da leitura.
const fri = Date.UTC(2026, 11, 11, 21, 0) / 1000; // sexta 16:00 NY
const mon = Date.UTC(2026, 11, 14, 15, 0) / 1000; // segunda 10:00 NY
const photo = { day: "2026-12-11", summary: { offshore: { totalUsd: 9999, cashUsd: 100, positions: [{ sym: "AAA", qty: 10, price: 50 }, { sym: "BBB", qty: 5, price: 20 }] } } }; // prettier-ignore

describe("base do P&L = fechamento anterior", () => {
  it("pré-mercado: usa o último regular (regP), não o pc velho", () => {
    expect(closeBefore({ regP: 60, regT: fri, pc: 55 }, "2026-12-14")).toBe(60);
  });
  it("pregão de hoje: usa o pc", () => {
    expect(closeBefore({ regP: 70, regT: mon, pc: 60 }, "2026-12-14")).toBe(60);
  });
  it("posições da foto anterior a preço de fechamento + caixa da foto", () => {
    const q = { AAA: { regP: 70, regT: mon, pc: 60 }, BBB: { pc: 30 } };
    expect(prevPhoto([photo], "2026-12-14", { quotes: q })).toMatchObject({ usd: 10 * 60 + 5 * 30 + 100, src: "close" }); // prettier-ignore
  });
  it("troca de carteira no dia não muda a base; P&L = agora − fechamento", () => {
    const base = prevPhoto([photo], "2026-12-14", { quotes: { AAA: { pc: 60 }, BBB: { pc: 30 } } });
    const r = updateDay(null, { now: 900 }, {}, Date.now(), base);
    expect(dayStatus(r).pnl).toBe(900 - 850);
  });
  it("sem foto: carteira atual ao fechamento + caixa de agora", () => {
    expect(prevPhoto([], "2026-12-14", { quotes: { AAA: { pc: 60 } }, holdings: [{ sym: "AAA", qty: 2, avg: 1 }], cash: 5 }).usd).toBe(125); // prettier-ignore
  });
});
