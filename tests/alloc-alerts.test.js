import { describe, expect, it } from "vitest";
import { allocAlerts, allocStates, livePrice } from "../assets/alloc-alerts.js";

const NOW = Date.parse("2026-12-09T17:00:00Z"); // 14h de Brasília (pregão)
const st = (over = {}) => ({ lv: { s1: 45, s3: 40, cat: 36 }, stop: null, ...over });
const run = (states, p, over = {}) =>
  allocAlerts({ states, held: { TQQQ: 100 }, quotes: { TQQQ: { p, t: 1 } }, now: NOW, regular: true, today: "2026-12-09", ...over }); // prettier-ignore

describe("avisos da Alocação com o app fechado", () => {
  it("lê os estados da nuvem", () => {
    const s = allocStates({ "pendulo.alloc|a.TQQQ": { v: { x: 1 }, at: 1 }, "pendulo.alloc|cfg": { v: {} }, "pendulo.prefs|tab": { v: 1 } }); // prettier-ignore
    expect(Object.keys(s)).toEqual(["TQQQ"]);
  });
  it("preço estendido só se for mais novo", () => {
    expect(livePrice({ p: 10, t: 5, xp: 9, xt: 6 })).toBe(9);
    expect(livePrice({ p: 10, t: 7, xp: 9, xt: 6 })).toBe(10);
  });
  it("stop cruzado → conferir", () => {
    const a = run({ TQQQ: st({ stop: { price: 38, qty: 100, state: "ativo" } }) }, 37.5);
    expect(a.map((x) => x.key)).toEqual(["alloc|2026-12-09|TQQQ|verificar"]);
  });
  it("sem stop e abaixo da catástrofe → emergência", () => {
    expect(run({ TQQQ: st() }, 35)[0].key).toContain("emergencia");
  });
  it("stop cancelado há mais de 30 min → sem proteção", () => {
    const a = run({ TQQQ: st({ stop: { price: 36, qty: 100, state: "cancelado", at: NOW - 40 * 60_000 } }) }, 44); // prettier-ignore
    expect(a[0].key).toContain("semprotecao");
  });
  it("abaixo de S3 com stop ativo → aviso de S3", () => {
    expect(run({ TQQQ: st({ stop: { price: 36, qty: 100, state: "ativo" } }) }, 39)[0].key).toContain("|s3"); // prettier-ignore
  });
  it("sem stop antes das 20h → lembrete; posição zerada não avisa", () => {
    const late = Date.parse("2026-12-09T22:00:00Z"); // 19h de Brasília
    expect(run({ TQQQ: st() }, 50, { now: late, regular: false })[0].key).toContain("semstop");
    expect(run({ TQQQ: st() }, 35, { held: {} })).toEqual([]);
  });
  it("tudo em ordem → nada", () => {
    expect(run({ TQQQ: st({ stop: { price: 36, qty: 100, state: "ativo" } }) }, 50)).toEqual([]);
  });
});
