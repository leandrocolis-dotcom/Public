// Motor Intraday V1 — ponte entre os dados do app e o motor (assets/ix-engine.js). Puro.
//
// - Barras de `api/intraday?win=ix` (Yahoo 1 min do pregão regular de hoje): t = INÍCIO da barra → o motor identifica
//   pelo FECHAMENTO (t + 60). A barra cujo fechamento ainda não passou de `settleS` segundos é provisória (o Yahoo
//   ainda mexe nela) e fica de fora: candle provisório nunca entra em regra (seção 0).
// - Minuto que o Yahoo não traz não é preenchido. O Yahoo não distingue "sem negócio" de "dado ausente": o motivo fica
//   "desconhecido" no CoverageLog [NE].
// - Limite do M3 = limite de perda do principal já usado na Alocação (`pstop`, assets/alloc-alerts.js), quando houver.
import { sessionOf } from "./ix-clock.js";

export const SETTLE_S = 20; // mesma espera do push do IFR para o Yahoo publicar a barra recém-fechada

/** Data de NY (AAAA-MM-DD) de um epoch (s). */
export const nyDateOf = (t) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(t * 1000));

/** Candles de 1 min FECHADOS (t = fechamento) da série { t, o, h, l, c, v } até nowS − settleS. */
export function closedBars(s, nowS, settleS = SETTLE_S) {
  const out = [];
  if (!s?.t?.length) return out;
  for (let i = 0; i < s.t.length; i++) {
    const close = s.t[i] + 60;
    if (close > nowS - settleS) break;
    out.push({ t: close, o: s.o[i], h: s.h[i], l: s.l[i], c: s.c[i], v: s.v?.[i] ?? 0 });
  }
  return out;
}

/** Sessão de hoje para a série (pela data do 1º candle) ou null sem barras. */
export function sessionFor(s, nowS) {
  const t0 = s?.t?.[0];
  return sessionOf(nyDateOf(t0 ?? nowS));
}

/** Posição para o M3: { qty, avg, limit }. limit = pstop da Alocação ou null; o inverso vem do ativo (UNDERLYING). */
export function positionOf(row, allocSt = null) {
  if (!row || !(row.qty > 0)) return null;
  const limit = Number.isFinite(allocSt?.pstop) && !allocSt?.rescue ? allocSt.pstop : null;
  return { qty: row.qty, avg: row.avg ?? null, limit };
}
