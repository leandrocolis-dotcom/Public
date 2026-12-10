// IFR nas 4 camadas na Watchlist (10/12/2026, pedido do usuário): faixas por camada (1m IFR 9, 5/15/60m IFR 14,
// as mesmas do painel do gráfico e do IFR inteligente) + ícone de bom ponto de entrada (rsiFilter "favorável").
// Puro. Leitura, não ordem: o filtro do IFR inteligente não tem validação estatística aprovada.
import { rsiFilter } from "./rsi-scores.js";

export const RSI4_TF = Object.freeze([
  ["m1", "1m"],
  ["m5", "5m"],
  ["m15", "15m"],
  ["m60", "60m"],
]);
/** Faixas: id → [mín, máx] (mín inclusivo, máx exclusivo; 100 inclusivo). */
export const RSI4_ZONES = Object.freeze({
  lo: { r: [0, 30], label: "< 30 sobrevenda" },
  mlo: { r: [30, 50], label: "30–50" },
  mhi: { r: [50, 70], label: "50–70" },
  hi: { r: [70, 100.01], label: "> 70 sobrecompra" },
  bull: { r: [50, 100.01], label: "≥ 50 (alta)" },
  bear: { r: [0, 50], label: "< 50 (baixa)" },
});
export const RSI4_PREF = Object.freeze({
  m1: "watchR1",
  m5: "watchR5",
  m15: "watchR15",
  m60: "watchR60",
});

export const zoneOf = (v) => (!Number.isFinite(v) ? null : v >= 70 ? "hi" : v < 30 ? "lo" : v < 50 ? "mlo" : "mhi"); // prettier-ignore

/** Escolhas ativas a partir das prefs: { m5: "lo", … } (só as preenchidas e válidas). */
export function rsi4Picks(prefs = {}) {
  const out = {};
  for (const [k] of RSI4_TF) {
    const z = prefs[RSI4_PREF[k]];
    if (z && RSI4_ZONES[z]) out[k] = z;
  }
  return out;
}

/** Passa no filtro? values = { m1: número|null, … }. Camada filtrada sem valor = não passa. */
export function passRsi4(values, picks) {
  for (const [k, z] of Object.entries(picks ?? {})) {
    const v = values?.[k];
    const [a, b] = RSI4_ZONES[z].r;
    if (!Number.isFinite(v) || v < a || v >= b) return false;
  }
  return true;
}

/** Bom ponto de entrada (compra): filtro do IFR inteligente "favorável" e o 5 min fora da sobrecompra. */
export function rsiEntry(read) {
  if (!read?.ok || read.stale) return null;
  const f = rsiFilter(read, 1);
  const v5 = read.values?.m5?.v;
  const ok = f.q === "favorável" && Number.isFinite(v5) && v5 < 70;
  return { ok, q: f.q, why: f.why };
}
