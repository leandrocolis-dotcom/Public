import { describe, expect, it } from "vitest";
import { stopStatus, stopTarget } from "../assets/alloc-view.js";

const row = (o = {}) => ({ sym: "TQQQ", qty: 120.5, price: 60, lv: { cat: 41.234 }, st: {}, ...o });

describe("Stops para digitar no BTG", () => {
  it("sem ação: stop de catástrofe com quantidade inteira", () => {
    expect(stopTarget(row())).toEqual({ qty: 120, price: 41.234, why: "" });
  });
  it("venda pendente: o stop novo é o do protocolo (restop)", () => {
    const acts = [{ sym: "TQQQ", side: "sell", kind: "s2", qty: 40, restopQty: 80, stopPrice: 44 }];
    const t = stopTarget(row(), acts);
    expect(t.qty).toBe(80);
    expect(t.price).toBe(44);
    expect(t.why).toMatch(/vender 40/);
  });
  it("venda total: sem stop, a ordem é vender", () => {
    const acts = [{ sym: "TQQQ", side: "sell", kind: "emergencia", qty: 120, restopQty: 0 }];
    expect(stopTarget(row(), acts)).toMatchObject({ qty: 0, why: "emergência: vender tudo" });
  });
  it("ajuste de stop usa o preço e a quantidade da ação", () => {
    const acts = [{ sym: "TQQQ", side: "stop", kind: "ajustarstop", qty: 120, price: 45 }];
    expect(stopTarget(row(), acts)).toMatchObject({ qty: 120, price: 45 });
  });
  it("sem histórico ou sem posição: nada", () => {
    expect(stopTarget(row({ noData: true }))).toBeNull();
    expect(stopTarget(row({ qty: 0 }))).toBeNull();
  });
  it("situação: no lugar, trocar, digitar e vender", () => {
    const t = { qty: 120, price: 41.23 };
    expect(stopStatus({ state: "ativo", qty: 120, price: 41.23 }, t)).toBe("ok");
    expect(stopStatus({ state: "ativo", qty: 120, price: 41.25 }, t)).toBe("ok"); // diferença de centavos
    expect(stopStatus({ state: "ativo", qty: 100, price: 41.23 }, t)).toBe("trocar");
    expect(stopStatus({ state: "ativo", qty: 120, price: 38 }, t)).toBe("trocar");
    expect(stopStatus({ state: "cancelado", qty: 120, price: 41.23 }, t)).toBe("digitar");
    expect(stopStatus(null, t)).toBe("digitar");
    expect(stopStatus(null, { qty: 0, price: null })).toBe("vender");
  });
});

describe("tabela de stops (tela)", () => {
  it("mostra qtd, disparo, copiar e Digitei; ok sem botão", async () => {
    const { bookHtml } = await import("../assets/alloc-view.js");
    const o = {
      actions: [],
      rows: [
        row(),
        row({
          sym: "QQQ",
          qty: 10,
          price: 500,
          lv: { cat: 400 },
          st: { stop: { state: "ativo", qty: 10, price: 400 } },
        }),
      ],
    };
    const html = bookHtml(o);
    expect(html).toMatch(/Stops para digitar no BTG/);
    expect(html).toMatch(/data-alloc="book" data-asym="TQQQ" data-qty="120" data-px="41.23"/);
    expect(html).toMatch(/data-copy="41.23"/);
    expect(html).toMatch(/✓ no lugar/);
    expect(html).not.toMatch(/data-asym="QQQ" data-qty/);
    expect(html).toMatch(/1 para ajustar/);
  });
});
