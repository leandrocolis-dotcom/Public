import { describe, expect, it } from "vitest";
import { advance, freshAsset, runAlloc, userAction } from "../assets/alloc-engine.js";
import { allocAlerts } from "../assets/alloc-alerts.js";

const NOW = Date.parse("2026-12-09T15:00:00Z");
function daily(n = 80, last = 50) {
  return Array.from({ length: n }, (_, i) => {
    const c = i === n - 1 ? last : 40 + (10 * i) / (n - 2);
    const date = new Date(Date.UTC(2026, 6, 1) + i * 864e5).toISOString().slice(0, 10);
    return { date, o: c, h: c + 0.5, l: c - 0.5, c };
  });
}
const pos = (o = {}) => {
  const d = daily(80, o.close ?? 50);
  const price = o.price ?? 50;
  return { sym: "TQQQ", qty: 100, avg: o.avg ?? 52, price, value: 100 * price, daily: d, h60: Array(30).fill(price), bench: { sym: "QQQ", closes: Array.from({ length: 220 }, (_, i) => 400 + i) }, inverse: false, st: o.st ?? freshAsset(100, price, NOW - 864e5 * 60, "2026-07-01") }; // prettier-ignore
};
const run = (p, params = {}) => runAlloc({ positions: [p], equity: 20000, cash: 15000, history: null, regimeCloses: [], now: NOW, regular: true, params }); // prettier-ignore

describe("limite de perda do principal", () => {
  it("hard stop = o mais alto entre catástrofe e o limite; stop pedido nesse preço", () => {
    const r = run(pos({ avg: 52 }));
    const row = r.rows[0];
    expect(row.loss.stop).toBeGreaterThan(52 * 0.85); // + custo de saída por ação
    expect(row.loss.stop).toBeLessThan(52 * 0.85 + 0.1);
    expect(row.hard).toBeCloseTo(Math.max(row.lv.cat, row.loss.stop), 6);
    const a = r.actions.find((x) => x.kind === "colocarstop");
    expect(a.price).toBeCloseTo(row.hard, 2);
  });
  it("limite por posição vence o da carteira", () => {
    const st = { ...freshAsset(100, 50, NOW - 864e5 * 60, "2026-07-01"), lossMax: 0.3 };
    expect(run(pos({ st })).rows[0].loss.L).toBe(0.3);
    expect(run(pos(), { lossMax: 0.25 }).rows[0].loss.L).toBe(0.25);
  });
  it("preço abaixo do limite → cartão Limite com zerar ou stop de resgate", () => {
    const r = run(pos({ avg: 62, price: 50 }));
    const a = r.actions.find((x) => x.kind === "limite");
    expect(a.side).toBe("sell");
    expect(a.qty).toBe(100);
    expect(a.rescue.price).toBeLessThan(50);
    expect(a.rescue.base).toBe(50);
    expect(r.actions.some((x) => x.kind === "colocarstop")).toBe(false);
  });
  it("stop de resgate: principal vira o preço de hoje e o limite some", () => {
    const p = pos({ avg: 62, price: 50 });
    const a = run(p).actions.find((x) => x.kind === "limite");
    const st = userAction(p.st, "rescue", a.rescue, NOW);
    const r2 = run({ ...p, st });
    expect(r2.rows[0].loss.base).toBe(50);
    expect(r2.rows[0].loss.breached).toBe(false);
    expect(r2.actions.some((x) => x.kind === "limite")).toBe(false);
    const adv = advance(st, r2.rows[0], NOW);
    expect(adv.hard).toBeLessThan(50);
  });
});

describe("avisos com o app fechado", () => {
  const T = Date.parse("2026-12-09T17:00:00Z");
  const go = (s, p) => allocAlerts({ states: { X: s }, held: { X: 10 }, quotes: { X: { p, t: 1 } }, now: T, regular: true, today: "2026-12-09" }); // prettier-ignore
  it("posição sem stop no pregão → aviso diário", () => {
    expect(go({ lv: { cat: 10, s3: 12 }, hard: 20, stop: null }, 30).map((x) => x.key)).toEqual(["alloc|2026-12-09|X|semstop-dia"]); // prettier-ignore
  });
  it("degrau informado conta como protegido", () => {
    expect(go({ lv: { cat: 10, s3: 12 }, lad: { 1: { price: 25, qty: 2, state: "ativo" } } }, 30)).toEqual([]); // prettier-ignore
  });
  it("abaixo do limite de perda → aviso de limite", () => {
    expect(go({ lv: { cat: 10, s3: 12 }, pstop: 28, stop: null }, 27)[0].key).toContain("limite");
  });
});
