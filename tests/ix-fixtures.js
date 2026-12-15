// Motor Intraday V1 — cenários compartilhados pelos testes de integração (tests/ix-engine.test.js). Mesmos números
// dos testes de módulo (T1 em tests/ix-m1.test.js; T31/T45 em tests/ix-m2.test.js).
import { addMin, bar } from "./ix-helpers.js";

const r4 = (x) => +x.toFixed(4);

/** Candles neutros de from a to (inclusive): o = c = px, h = px + w, l = px − w. */
export function neutral(from, to, px, w = 0.05) {
  const out = [];
  for (let hm = from; ; hm = addMin(hm, 1)) {
    out.push(bar(hm, px, r4(px + w), r4(px - w), px));
    if (hm === to) break;
  }
  return out;
}

/** 5 candles de 1 min de um bloco de 5 min que não disparam regra de 1 min (ver tests/ix-m2.test.js). */
export function quiet5(closeHM, { o, h, l, c }, skip = []) {
  const lo = Math.min(o, c);
  const hi = Math.max(o, c);
  const ks = [
    bar(addMin(closeHM, -4), o, h, lo, o),
    bar(addMin(closeHM, -3), o, hi, lo, o),
    bar(addMin(closeHM, -2), o, hi, l, o),
    bar(addMin(closeHM, -1), o, hi, lo, c),
    bar(closeHM, c, c, c, c),
  ];
  return ks.filter((_, i) => !skip.includes(i));
}

// T1 (M1): choque de 2,07% no 1º candle, mínima 24,00 às 09:38, A às 09:39.
export const BASE_T1 = [
  bar("09:31", 29.0, 29.0, 28.4, 28.5),
  bar("09:32", 28.5, 28.6, 28.1, 28.2),
  bar("09:33", 28.2, 28.3, 27.9, 28.0),
  bar("09:34", 28.0, 28.0, 26.9, 27.0),
  bar("09:35", 26.8, 26.8, 25.2, 25.3),
  bar("09:36", 25.1, 25.1, 24.6, 24.7),
  bar("09:37", 24.7, 24.95, 24.5, 24.9),
  bar("09:38", 24.9, 25.05, 24.0, 24.4),
];
export const T1 = [...BASE_T1, bar("09:39", 24.4, 25.3, 24.3, 25.2)];

// T31 (M2): escada 11:05/11:10/11:15 → CONFIRMADA de alta às 11:15, protegido 40,00.
const T31_ROWS = [
  ["11:05", { o: 40.1, h: 40.2, l: 40.0, c: 40.15 }],
  ["11:10", { o: 40.15, h: 40.3, l: 40.08, c: 40.25 }],
  ["11:15", { o: 40.25, h: 40.4, l: 40.15, c: 40.35 }],
];
export const T31_BARS = () => [
  ...neutral("09:31", "11:00", 40.1),
  ...T31_ROWS.flatMap(([hm, c]) => quiet5(hm, c)),
];
// T45: o 5 min de 11:20 fecha 39,95 < protegido 40,00 → INVALIDADA às 11:20.
export const T45_BARS = () => [
  ...T31_BARS(),
  bar("11:16", 40.35, 40.34, 40.25, 40.3),
  bar("11:17", 40.3, 40.34, 40.25, 40.3),
  bar("11:18", 40.3, 40.34, 40.25, 40.3),
  bar("11:19", 40.3, 40.34, 40.25, 40.3),
  bar("11:20", 40.3, 40.31, 39.9, 39.95),
];
