import { describe, expect, it } from "vitest";
import { normStreakFilter, passStreak, starsTxt, streakOf, streakRank } from "../assets/streak.js";

// 2 h e meia de barras de 5 min subindo 0,1 a cada barra a partir de 100
const T0 = 1_796_000_000;
const rising = (n = 30, step = 0.1, start = 100) => ({
  t: Array.from({ length: n }, (_, i) => T0 + i * 300),
  c: Array.from({ length: n }, (_, i) => start + i * step),
});

describe("streakOf", () => {
  it("alta contínua = 6 estrelas (com barras de 5 min, 1 min = a última barra)", () => {
    const s = streakOf(rising());
    expect(s.stars).toBe(6);
    expect(s.ch.m1).toBeCloseTo(s.ch.m5, 12);
    expect(s.ch.m5).toBeCloseTo(102.9 / 102.8 - 1, 10);
    expect(s.ch.h2).toBeCloseTo(102.9 / 100.5 - 1, 10);
    expect(s.res).toBeCloseTo(s.ch.m5, 12); // a menor alta é a da janela mais curta
  });
  it("queda nos últimos minutos derruba as janelas curtas", () => {
    const sr = rising();
    sr.c[29] = 102.0; // última barra caiu (abaixo de 5, 15 e 30 min atrás (102,3), acima de 1 h (101,7) e 2 h atrás)
    const s = streakOf(sr);
    expect(s.up).toMatchObject({ m5: false, m15: false, m30: false, h1: true, h2: true });
    expect(s.stars).toBe(2);
  });
  it("cotação ao vivo mais nova que a barra vale como preço agora", () => {
    const sr = rising();
    const last = T0 + 29 * 300 + 300;
    const s = streakOf(sr, [{ price: 90, t: last + 60 }]);
    expect(s.now).toBe(90);
    expect(s.stars).toBe(0);
    const old = streakOf(sr, [{ price: 90, t: last - 600 }]); // cotação velha: ignora
    expect(old.now).toBeCloseTo(102.9, 10);
  });
  it("sem histórico suficiente: janelas longas vazias, não contam como alta", () => {
    const s = streakOf(rising(4));
    expect(s.ch.h2).toBeNull();
    expect(s.up.h2).toBe(false);
    expect(s.stars).toBe(3); // 1, 5 e 15 min
  });
  it("sem barras = null", () => expect(streakOf({ t: [], c: [] })).toBeNull());
});

describe("ranking e filtros", () => {
  const a = { stars: 5, res: 0.001, up: { m5: true, m15: true, m30: true, h1: true, h2: true } };
  const b = { stars: 5, res: 0.003, up: a.up };
  const c = { stars: 2, res: -0.01, up: { m5: false, m15: false, m30: false, h1: true, h2: true } };
  it("estrelas e depois resiliência; sem dado no fim", () => {
    expect([a, null, c, b].sort(streakRank)).toEqual([b, a, c, null]);
  });
  it("estrelas mínimas e janelas obrigatórias", () => {
    const f = normStreakFilter({ min: 3, win: ["h1", "xx"] });
    expect(f).toEqual({ min: 3, win: ["h1"] });
    expect(passStreak(a, f)).toBe(true);
    expect(passStreak(c, f)).toBe(false);
    expect(passStreak(c, normStreakFilter({ win: ["h2", "h1"] }))).toBe(true);
    expect(passStreak(null, f)).toBe(false);
    expect(passStreak(null, normStreakFilter(null))).toBe(true);
  });
  it("texto das estrelas começa pelo número", () => expect(starsTxt(3)).toBe("3★ ★★★☆☆☆☆☆☆"));
});

import { colLayout, moveCol } from "../assets/streak.js";
describe("colunas", () => {
  const ids = ["a", "b", "c", "d"];
  it("ordem salva + coluna nova na posição padrão", () => {
    const l = colLayout(ids, { order: ["c", "a", "x"], hide: ["a"] });
    expect(l.order).toEqual(["c", "d", "a", "b"]); // nova entra logo depois da vizinha da esquerda no padrão
    expect(l.shown).toEqual(["c", "d", "b"]);
  });
  it("sem preferência = padrão", () => expect(colLayout(ids).shown).toEqual(ids));
  it("move uma posição e respeita as pontas", () => {
    expect(moveCol(ids, "b", -1)).toEqual(["b", "a", "c", "d"]);
    expect(moveCol(ids, "a", -1)).toEqual(ids);
  });
});

describe("streakOf: tempo de negócio (pré/pós; noite não conta)", () => {
  it("no começo do pré, 1 h e 2 h olham o pós da véspera, não o vão", () => {
    // pós de sexta: 24 barras subindo de 100 a 102,3 (19:55 é a última); pré de segunda 4:00–4:40 (9 barras)
    const fri = 1796500000;
    const t = [];
    const c = [];
    for (let i = 0; i < 24; i++) {
      t.push(fri + i * 300);
      c.push(100 + i * 0.1);
    }
    const mon = fri + 24 * 300 + 3 * 86400;
    for (let i = 0; i < 9; i++) {
      t.push(mon + i * 300);
      c.push(103 + i * 0.1);
    }
    const s = streakOf({ t, c });
    expect(s.ch.h1).not.toBeCloseTo(s.ch.h2, 6);
    // 2 h de negócio = 24 barras antes da última (9ª barra do pós de sexta, 100,8)
    expect(s.ch.h2).toBeCloseTo(103.8 / 100.8 - 1, 6);
    expect(s.stars).toBe(6);
  });
});

describe("streakOf com barras de 1 min", () => {
  it("1 min olha a barra anterior; queda no último minuto tira só a estrela de 1 min", () => {
    const n = 130;
    const t = Array.from({ length: n }, (_, i) => T0 + i * 60);
    const c = Array.from({ length: n }, (_, i) => 100 + i * 0.01);
    c[n - 1] = c[n - 2] - 0.005; // último minuto devolveu um pouco
    const s = streakOf({ t, c }, [], { bar: 60 });
    expect(s.up.m1).toBe(false);
    expect(s.ch.m1).toBeCloseTo(c[n - 1] / c[n - 2] - 1, 10);
    expect(s.ch.m5).toBeCloseTo(c[n - 1] / c[n - 6] - 1, 10);
    expect(s.ch.h2).toBeCloseTo(c[n - 1] / c[n - 121] - 1, 10);
    expect(s.stars).toBe(5);
  });
});
