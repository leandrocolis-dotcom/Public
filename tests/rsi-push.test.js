import { describe, expect, it } from "vitest";
import { rsiPushAlerts, rsiPushSyms } from "../assets/rsi-push.js";

describe("avisos do IFR com o app fechado", () => {
  it("ativos: carteira + extras + listas com tipos; chave geral desligada = nenhum", () => {
    const prefs = { rsiWatch: { extra: ["amd"], off: ["TLT"] }, watchlists: [{ id: "l1", name: "Alav", syms: ["SOXL"] }, { id: "l2", name: "X", syms: ["XLE"] }], rsiLists: { l1: ["entry"] } }; // prettier-ignore
    expect(rsiPushSyms(prefs, ["NVDA", "TLT"]).sort()).toEqual(["AMD", "NVDA", "SOXL"]);
    expect(rsiPushSyms({ ...prefs, rsiWatch: { notify: false } }, ["NVDA"])).toEqual([]);
  });
  it("sem barras não avisa nem quebra", () => {
    expect(rsiPushAlerts({ prefs: {}, held: ["NVDA"], series: {}, nowS: 2e9, regular: true })).toEqual([]); // prettier-ignore
  });
});

import { hasBarAt } from "../api/push-alerts.js";
describe("hasBarAt", () => {
  it("acha a barra recém-fechada em algum lote", () => {
    const bars = [null, { series: { A: { t: [600, 900] } } }];
    expect(hasBarAt(bars, 900)).toBe(true);
    expect(hasBarAt(bars, 1200)).toBe(false);
  });
});
