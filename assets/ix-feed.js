// Motor Intraday V1 — ponte entre os dados do app e o motor (assets/ix-engine.js). Puro.
//
// - Barras de `api/intraday?win=ix` (Yahoo 1 min do dia de hoje com pré e pós desde 15/12/2026): t = INÍCIO da barra → o motor identifica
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

/** As três sessões (pré, pregão, pós) de uma data, calculadas uma vez por data (Intl é caro: ~950 barras/dia). */
const segMemo = new Map();
export function daySegs(date) {
  let v = segMemo.get(date);
  if (!v) {
    v = ["pre", "regular", "post"].map((seg) => sessionOf(date, { seg }));
    if (segMemo.size > 8) segMemo.clear();
    segMemo.set(date, v);
  }
  return v;
}

/**
 * Candles de 1 min FECHADOS (t = fechamento) da série { t, o, h, l, c, v } até nowS − settleS. Barra com início fora
 * do minuto é a vela EM FORMAÇÃO do Yahoo (hora do último negócio) e fica de fora; exceção: a última vela de um trecho
 * (ex. 19:59:58 no fim do pós), que só entra depois do fim do trecho e vai para o início do minuto.
 */
export function closedBars(s, nowS, settleS = SETTLE_S) {
  const out = [];
  if (!s?.t?.length) return out;
  for (let i = 0; i < s.t.length; i++) {
    const off = s.t[i] % 60;
    const start = s.t[i] - off;
    const close = start + 60;
    if (close > nowS - settleS) break;
    if (off && !daySegs(nyDateOf(start)).some((x) => x.closeT === close)) continue;
    if (out.length && close <= out.at(-1).t) continue;
    out.push({ t: close, o: s.o[i], h: s.h[i], l: s.l[i], c: s.c[i], v: s.v?.[i] ?? 0 });
  }
  return out;
}

/** Sessão regular de hoje para a série (pela data do 1º candle). */
export function sessionFor(s, nowS) {
  const t0 = s?.t?.[0];
  return sessionOf(nyDateOf(t0 ?? nowS));
}

/**
 * Trechos do dia da série com candles fechados: [{ ses, bars }] em ordem (pré, pregão, pós), cada um só com os
 * candles dele. O último é o trecho de agora (o do candle fechado mais novo). Barras sem `s` (resposta antiga, só
 * pregão) caem no regular pelo horário, como antes.
 */
export function segmentsFor(s, nowS, settleS = SETTLE_S) {
  const bars = closedBars(s, nowS, settleS);
  if (!bars.length) return [];
  const sess = daySegs(nyDateOf(bars.at(-1).t - 60));
  const by = sess.map(() => []);
  for (const b of bars) {
    const k = sess.findIndex((x) => b.t > x.openT && b.t <= x.closeT);
    if (k >= 0) by[k].push(b);
  }
  return sess.map((ses, k) => ({ ses, bars: by[k] })).filter((x) => x.bars.length);
}

/** Posição para o M3: { qty, avg, limit }. limit = pstop da Alocação ou null; o inverso vem do ativo (UNDERLYING). */
export function positionOf(row, allocSt = null) {
  if (!row || !(row.qty > 0)) return null;
  const limit = Number.isFinite(allocSt?.pstop) && !allocSt?.rescue ? allocSt.pstop : null;
  return { qty: row.qty, avg: row.avg ?? null, limit };
}
