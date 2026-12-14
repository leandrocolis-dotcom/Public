// Largura das colunas como no Excel: contas puras (chaves, limites, plano de larguras, mapa salvo).
// O gesto de arrastar é conferido no navegador (Playwright), porque depende de layout real.
import { describe, expect, it } from "vitest";
import {
  clampW,
  colKeys,
  hashStr,
  MAX_W,
  MIN_W,
  planWidths,
  tableKey,
  withWidths,
} from "../assets/col-resize.js";

describe("clampW", () => {
  it("limita entre o mínimo e o máximo e arredonda", () => {
    expect(clampW(10)).toBe(MIN_W);
    expect(clampW(5000)).toBe(MAX_W);
    expect(clampW(120.6)).toBe(121);
    expect(clampW("x")).toBe(MIN_W);
  });
});

describe("colKeys", () => {
  it("usa o id da coluna, senão o título; vazio vira #i; repetido ganha ~n", () => {
    expect(
      colKeys([
        { id: "sym", label: "Ativo" },
        { label: "Preço" },
        { label: "" },
        { label: "Preço" },
      ]),
    ).toEqual(["sym", "Preço", "#2", "Preço~2"]);
  });
});

describe("tableKey", () => {
  it("data-dnd vence id, que vence aba + hash dos títulos", () => {
    expect(tableKey({ dnd: "ifr", id: "x", ctx: "alloc", keys: ["a"] })).toBe("d:ifr");
    expect(tableKey({ id: "x", ctx: "alloc", keys: ["a"] })).toBe("i:x");
    const k = tableKey({ ctx: "dash", keys: ["Ativo", "Preço"] });
    expect(k).toBe(`dash:${hashStr("Ativo|Preço")}`);
    expect(k).not.toBe(tableKey({ ctx: "dash", keys: ["Ativo", "Dia %"] }));
  });
  it("hash estável", () => {
    expect(hashStr("abc")).toBe(hashStr("abc"));
    expect(hashStr("abc")).not.toBe(hashStr("abd"));
  });
});

describe("planWidths", () => {
  it("sem nada salvo = automático (null)", () => {
    expect(planWidths(["a", "b"], null, [80, 90])).toBeNull();
    expect(planWidths(["a", "b"], { c: 100 }, [80, 90])).toBeNull();
  });
  it("salva vence a medida; a medida cobre o resto", () => {
    expect(planWidths(["a", "b", "c"], { b: 200 }, [80.4, 90, 10])).toEqual([80, 200, MIN_W]);
  });
});

describe("withWidths", () => {
  it("grava, apaga coluna e apaga a tabela quando fica vazia", () => {
    let m = withWidths({}, "t1", { a: 100, b: 2000 });
    expect(m).toEqual({ t1: { a: 100, b: MAX_W } });
    m = withWidths(m, "t1", { a: null });
    expect(m).toEqual({ t1: { b: MAX_W } });
    m = withWidths(m, "t1", { b: null });
    expect(m).toEqual({});
  });
  it("não muda o mapa de entrada e a mais recente vai para o fim", () => {
    const m0 = { t1: { a: 50 }, t2: { a: 60 } };
    const m1 = withWidths(m0, "t1", { a: 70 });
    expect(m0.t1.a).toBe(50);
    expect(Object.keys(m1)).toEqual(["t2", "t1"]);
  });
  it("guarda no máximo 300 tabelas (as mais antigas saem)", () => {
    let m = {};
    for (let i = 0; i < 305; i++) m = withWidths(m, `t${i}`, { a: 50 });
    expect(Object.keys(m).length).toBe(300);
    expect(m.t0).toBeUndefined();
    expect(m.t304).toEqual({ a: 50 });
  });
});
