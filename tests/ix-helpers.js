// Ajudantes das fixtures do Motor Intraday V1 (horário = FECHAMENTO do candle, relógio de Nova York, tick 0,01).
// Não é teste (não termina em .test.js). Sessão padrão: 14/12/2026 (segunda, pregão normal, EST).
import { nyEpoch, sessionOf } from "../assets/ix-clock.js";

export const DATE = "2026-12-14";
export const SES = sessionOf(DATE);

/** Epoch (s) do fechamento "HH:MM" em NY. */
export const T = (hm, date = DATE) => {
  const [h, m] = hm.split(":").map(Number);
  return nyEpoch(date, h, m);
};

/** Minuto da sessão do fechamento "HH:MM" (09:31 = 1). */
export const M = (hm) => (T(hm) - SES.openT) / 60;

/** "HH:MM" somando n minutos. */
export function addMin(hm, n) {
  const [h, m] = hm.split(":").map(Number);
  const x = h * 60 + m + n;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
}

/** Candle de 1 min fechando em hm. */
export const bar = (hm, o, h, l, c, v = 1000) => ({ t: T(hm), o, h, l, c, v });

/** Candles de 1 min "neutros" de from a to (inclusive), todos em torno de px (faixa ± w). */
export function flat(from, to, px, w = 0.05) {
  const out = [];
  for (let hm = from; ; hm = addMin(hm, 1)) {
    out.push(bar(hm, px, px + w, px - w, px));
    if (hm === to) break;
  }
  return out;
}

/**
 * Os 5 candles de 1 min de um candle de 5 min que FECHA em closeHM com { o, h, l, c } (o 2º faz a máxima, o 3º a
 * mínima, o último fecha em c). skip = índices (0..4) a omitir (candle de 5 min incompleto).
 */
export function fiveBars(closeHM, { o, h, l, c }, skip = []) {
  const mid = (a, b) => +((a + b) / 2).toFixed(4);
  const ks = [
    bar(addMin(closeHM, -4), o, Math.max(o, mid(o, h)), Math.min(o, mid(o, h)), mid(o, h)),
    bar(addMin(closeHM, -3), mid(o, h), h, Math.min(mid(o, h), mid(h, l)), mid(h, l)),
    bar(addMin(closeHM, -2), mid(h, l), Math.max(mid(h, l), mid(l, c)), l, mid(l, c)),
    bar(addMin(closeHM, -1), mid(l, c), Math.max(mid(l, c), c), Math.min(mid(l, c), c), c),
    bar(closeHM, c, c, c, c),
  ];
  return ks.filter((_, i) => !skip.includes(i));
}
