import { describe, expect, it } from "vitest";
import { addOf, bookStatus, ladderOf, splitQty } from "../assets/alloc-ladder.js";
import { params } from "../assets/alloc-engine.js";
import { stopCells } from "../assets/alloc-view.js";

const P = params();
const row = (o = {}) => ({ sym: "TQQQ", qty: 100, price: 60, peak: 62, atr: 2, lv: { cat: 52 }, st: {}, stage: 0, mma50: 50, lastClose: 60, beta: { beta: 3 }, ...o }); // prettier-ignore

describe("escada de stops", () => {
  it("divide 20/30/50 em inteiros com o resto no último", () => {
    expect(splitQty(100, [0.2, 0.3, 0.5])).toEqual([20, 30, 50]);
    expect(splitQty(7.6, [0.2, 0.3, 0.5])).toEqual([1, 2, 4]);
  });
  it("degraus seguem a máxima em ATR e armam só acima do preço médio + custos", () => {
    const L = ladderOf(row(), 40, P);
    expect(L.steps.map((s) => s.price)).toEqual([59, 57, 55]);
    expect(L.steps.every((s) => s.armed)).toBe(true);
    expect(L.hard.qty).toBe(0);
    // máxima sobe 10% → escada sobe junto
    const up = ladderOf(row({ peak: 68.2, price: 68 }), 40, P);
    expect(up.steps[0].price).toBeCloseTo(65.2, 2);
  });
  it("perto do preço médio: degrau não arma, quantidade vai para o hard stop e mostra onde arma", () => {
    const L = ladderOf(row(), 58, P);
    expect(L.steps[0].armed).toBe(true); // 59 > 58 + custo
    expect(L.steps[1].armed).toBe(false);
    expect(L.steps[1].armAt).toBeGreaterThan(62);
    expect(L.hard.qty).toBe(80);
    expect(L.armedQty + L.hard.qty).toBe(100);
  });
  it("degrau nunca desce (usa o maior já calculado)", () => {
    const L = ladderOf(row({ st: { ld: { 1: 59.5 } } }), 40, P);
    expect(L.steps[0].price).toBe(59.5);
  });
  it("preço abaixo do degrau armado = passed (vender, não stop)", () => {
    const L = ladderOf(row({ price: 58.5 }), 40, P);
    expect(L.steps[0].passed).toBe(true);
  });
  it("situação: ok, subir, digitar, conferir, cancelar", () => {
    const t = { qty: 20, price: 59 };
    expect(bookStatus({ qty: 20, price: 59, state: "ativo" }, t, 60, 1)).toBe("ok");
    expect(bookStatus({ qty: 20, price: 58.5, state: "ativo" }, t, 60, 1)).toBe("ok");
    expect(bookStatus({ qty: 20, price: 57, state: "ativo" }, t, 60, 1)).toBe("trocar");
    expect(bookStatus(null, t, 60, 1)).toBe("digitar");
    expect(bookStatus({ qty: 20, price: 59, state: "ativo" }, t, 58, 1)).toBe("conferir");
    expect(bookStatus({ qty: 20, price: 59, state: "ativo" }, { qty: 0 }, 60, 1)).toBe("cancelar");
  });
});

describe("comprar mais", () => {
  const exp = { E: 1, Estar: 2.5, band: 0.15, reg: { f: 1 } };
  it("limitada no recuo de 1 ATR com folga, risco e caixa", () => {
    const a = addOf(row(), { exp, equity: 100000, cash: 20000, P, avg: 40 });
    expect(a.ok).toBe(true);
    expect(a.price).toBe(60);
    expect(a.qty).toBe(333); // caixa 20000 / 60 (folga 750, risco 500)
    expect(a.newAvg).toBeGreaterThan(40);
  });
  it("abaixo do lote mínimo de custo não compra", () => {
    expect(addOf(row(), { exp, equity: 1e5, cash: 5000, P, avg: 40 }).why[0]).toMatch(
      /lote mínimo/,
    );
  });
  it("não compra com estágio ativo ou sem caixa", () => {
    expect(addOf(row({ stage: 2 }), { exp, equity: 1e5, cash: 5000, P, avg: 40 }).ok).toBe(false);
    const b = addOf(row(), { exp, equity: 1e5, cash: 0, P, avg: 40 });
    expect(b.why).toContain("sem caixa");
  });
});

describe("quadro da posição", () => {
  it("mostra degraus, hard stop e a caixa 'na corretora' com os números", () => {
    const r = row();
    r.ladder = ladderOf(r, 58, P);
    r.add = { ok: false, price: 60, qty: 0, why: ["sem caixa"] };
    const c = stopCells(r, { actions: [], params: P });
    const h = [c.d1, c.d2, c.d3, c.hard, c.add].join("");
    expect(h).toContain('data-alloc-ck data-asym="TQQQ" data-n="1" data-qty="20" data-px="59"');
    expect(h).toContain('data-n="hard" data-qty="80" data-px="52"');
    expect(h).toContain("na corretora");
    expect(h).not.toContain("GTC");
    expect(h).toContain("arma em");
    expect(h).toContain("Não agora: sem caixa");
  });
});
