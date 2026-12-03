import { describe, expect, it } from "vitest";
import {
  advance,
  bookDiff,
  bookOf,
  series,
  stepGain,
  thin,
  windowOf,
} from "../assets/pnl-curve.js";

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 2, 15, 0); // 02/12/2026 10:00 NY
const book = (q, px) => ({ q, px });
const rd = (t, q, px, cash = 1000, day = "2026-12-02") => ({
  t,
  day,
  cash,
  book: book(q, px),
  eq: Object.entries(q).reduce((a, [s, n]) => a + n * (px[s] ?? 0), 0) + cash,
});

describe("curva do P&L em US$ encadeada", () => {
  it("carteira de leitura: só preço ao vivo", () => {
    const b = bookOf({ rows: [{ sym: "A", qty: 10, price: 5, live: true }, { sym: "B", qty: -2, price: 9, live: false }] }); // prettier-ignore
    expect(b).toEqual({ q: { A: 10, B: -2 }, px: { A: 5 } });
  });
  it("ganho do intervalo = qtd anterior × variação de preço (vendido ganha na queda)", () => {
    expect(stepGain({ q: { A: 10, B: -5 }, px: { A: 100, B: 50 } }, { A: 101, B: 48 })).toBeCloseTo(
      20,
    );
    expect(stepGain({ q: { A: 10 }, px: { A: 100 } }, {})).toBe(0); // sem preço agora: zero
  });
  it("só grava a cada 2 min; a ponta viva sai sempre", () => {
    let s = advance({}, rd(T0, { A: 10 }, { A: 100 })).store;
    const r = advance(s, rd(T0 + MIN, { A: 10 }, { A: 101 }));
    expect(r.saved).toBe(false);
    expect(r.point[1]).toBeCloseTo(10);
    s = advance(s, rd(T0 + 2 * MIN, { A: 10 }, { A: 102 })).store;
    expect(s["2026-12-02"].p.at(-1)[1]).toBeCloseTo(20);
  });
  it("troca de carteira: o salto de patrimônio fica fora do P&L e a nova carteira rende dali", () => {
    let s = advance({}, rd(T0, { A: 10 }, { A: 100 })).store; // eq 2000
    s = advance(s, rd(T0 + 2 * MIN, { A: 10 }, { A: 110 })).store; // +100
    // vende A e compra B; o caixa do BTG não mudou (import do BTG Trader): patrimônio salta para 1000 + 50×40 = 3000
    const r = advance(s, rd(T0 + 3 * MIN, { B: 50 }, { A: 111, B: 40 }));
    expect(r.saved).toBe(true);
    expect(r.point[1]).toBeCloseTo(110); // A andou +1 até a troca; nada do salto
    expect(r.event).toMatchObject({ k: "swap", d: "−A · +B 50" });
    expect(r.event.jump).toBeCloseTo(3000 - 2100 - 10);
    s = advance(r.store, rd(T0 + 5 * MIN, { B: 50 }, { B: 41 })).store; // +50
    expect(s.a.cum).toBeCloseTo(160);
    const w = windowOf(series(s), Infinity, T0 + 5 * MIN);
    expect(w.pnl).toBeCloseTo(160);
    expect(w.ev).toHaveLength(1);
  });
  it("caixa que muda sozinho (foto nova do BTG) também não é lucro", () => {
    let s = advance({}, rd(T0, { A: 10 }, { A: 100 }, 1000)).store;
    const r = advance(s, rd(T0 + MIN, { A: 10 }, { A: 100 }, 5000));
    expect(r.point[1]).toBe(0);
    expect(r.event).toMatchObject({ k: "cash", jump: 4000 });
    s = r.store;
    expect(s.a.cash).toBe(5000);
  });
  it("app fechado: lacuna medida com a carteira anterior e marcada", () => {
    let s = advance({}, rd(T0, { A: 10 }, { A: 100 })).store;
    s = advance(s, rd(T0 + 18 * 3600_000, { A: 10 }, { A: 90 }, 1000, "2026-12-03")).store;
    const p = s["2026-12-03"].p[0];
    expect(p[1]).toBeCloseTo(-100);
    expect(p[3]).toBe(1);
  });
  it("cotação errada que volta se anula", () => {
    let s = advance({}, rd(T0, { A: 10 }, { A: 100 })).store;
    s = advance(s, rd(T0 + 2 * MIN, { A: 10 }, { A: 1 })).store;
    s = advance(s, rd(T0 + 4 * MIN, { A: 10 }, { A: 100 })).store;
    expect(s.a.cum).toBeCloseTo(0);
  });
  it("janela rebaseia em zero no começo", () => {
    let s = {};
    for (let i = 0; i <= 10; i++)
      s = advance(s, rd(T0 + i * 3600_000, { A: 1 }, { A: 100 + i })).store;
    const w = windowOf(series(s), 3 * 3600_000, T0 + 10 * 3600_000);
    expect(w.pnl).toBeCloseTo(3);
    expect(w.pts[0][1]).toBe(0);
  });
  it("diferença de carteira e afinamento dos dias antigos", () => {
    expect(bookDiff({ A: 1, B: 2 }, { B: 3, C: 1 })).toEqual([
      { sym: "A", from: 1, to: 0 },
      { sym: "B", from: 2, to: 3 },
      { sym: "C", from: 0, to: 1 },
    ]);
    const p = Array.from({ length: 60 }, (_, i) => [T0 + i * 2 * MIN, i, 1]);
    const out = thin({ "2026-11-01": { p, ev: [] } }, "2026-12-03")["2026-11-01"].p;
    expect(out.length).toBeLessThan(15);
    expect(out.at(-1)).toEqual(p.at(-1));
  });
});
