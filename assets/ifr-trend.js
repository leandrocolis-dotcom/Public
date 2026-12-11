// Tendência curta na aba IFR = sinal principal (11/12/2026, pedido do usuário, após docs/ESTUDO-ENTRADA-ALVO.md:
// única leitura com habilidade real sobre o sorteio). Mesma regra de trendRead (trend-id.js): últimas 36 barras de
// 5 min do pregão de HOJE (só regular), |t| ≥ 2 e VR ≥ 1,1 = tendência; VR ≤ 0,9 = vai e volta. Puro.
import { TREND, trendRead } from "./trend-id.js";

/** Fechamentos do último pregão regular (barras contíguas, intervalo ≤ 15 min). */
export function lastRegCloses(s) {
  if (!s?.t?.length) return [];
  const reg = (i) => !s.s || s.s[i] === "reg";
  let j = s.t.length - 1;
  while (j >= 0 && !reg(j)) j--;
  if (j < 0) return [];
  const end = j;
  while (j > 0 && reg(j - 1) && s.t[j] - s.t[j - 1] <= 900) j--;
  return s.c.slice(j, end + 1);
}

/** { key: up|down|rev|none|wait, t, vr, need (barras que faltam) }. */
export function shortTrend(s, p = TREND) {
  const c = lastRegCloses(s);
  if (c.length < p.n + 1) return { key: "wait", need: p.n + 1 - c.length };
  const r = trendRead(c, p);
  if (!r) return { key: "wait", need: 0 };
  const key = r.regime === "tendência" ? (r.t > 0 ? "up" : "down") : r.regime === "reversão" ? "rev" : "none"; // prettier-ignore
  return { key, t: r.t, vr: r.vr };
}

export const TR_OPTS = [
  ["up", "▲ Alta"],
  ["down", "▼ Baixa"],
  ["rev", "↔ Vai e volta"],
  ["none", "– Sem tendência"],
  ["wait", "⏳ Aguardando 3 h de pregão"],
];
export const TR_RANK = { up: 0, down: 1, rev: 2, none: 3, wait: 4 };
