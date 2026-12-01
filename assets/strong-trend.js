// Motor de TENDÊNCIA FORTE de 1–2 h para a Watchlist (puro). Pedido do usuário em 01/12/2026: achar só as
// tendências fortes do pregão para day trade numa janela curta. Desenho e fontes em docs/TENDENCIA-FORTE.md.
// Tudo em barras de 5 min do pregão regular de hoje (9h30–16h NY) + perfil dos 14 pregões anteriores.
//
// Sete partes, cada uma de 0 a 1, com pesos REGISTRADOS antes do estudo (scripts/strong-trend-study.mjs):
//   N  Faixa de ruído (25): Zarattini, Aziz & Barbon (2024, "Beat the Market", SPY intraday momentum). σ(k) = média dos
//      últimos 14 pregões de |fechamento da barra k ÷ abertura do dia − 1|. Faixa = abertura (ou fechamento anterior,
//      o que estiver mais longe, para não contar o gap) × (1 ± σ(k)). Fora da faixa = movimento maior que o ruído
//      normal daquele horário. Parte = (excesso ÷ σ − 1), cheia em 2σ.
//   V  VWAP (15): preço do lado da tendência e VWAP inclinado a favor nas últimas 6 barras (Berkowitz, Logue & Noser
//      1988; uso institucional como referência de execução). Só o lado = meia parte.
//   T  t da inclinação de ln(preço) na última hora (15): MQO; cheia com t ≥ 4 a favor.
//   E  Eficiência de Kaufman na última hora (15): deslocamento ÷ caminho; cheia com 0,6.
//   A  ADX de Wilder (14 barras) com DI a favor (10): cheia com ADX 35.
//   R  Volume relativo (10): volume acumulado de hoje ÷ média dos 14 pregões até a mesma barra ("stocks in play",
//      Zarattini & Aziz 2023); cheia com 2x.
//   M  Três tempos (10): 15 min, 60 min e desde a abertura andando para o mesmo lado.
// Força = 100 × Σ peso × parte. "Forte" = força ≥ 70 E fora da faixa de ruído E do lado certo do VWAP; "formando" =
// força ≥ 50 com a direção definida. Saída sugerida = stop móvel no mais próximo entre VWAP e a borda da faixa (regra
// do artigo), horizonte de até 2 h, nunca segurar além do fechamento. Material educacional; não é recomendação.
import { nyClock } from "./sessions.js";
import { clamp, mean } from "./num-util.js";

export const STRONG = Object.freeze({
  days: 14, // pregões do perfil de ruído e de volume
  hour: 12, // barras de 5 min em 1 h
  adxN: 14,
  w: { N: 25, V: 15, T: 15, E: 15, A: 10, R: 10, M: 10 },
  strong: 70,
  forming: 50,
  minBars: 6, // 30 min de pregão antes de qualquer leitura
  lastEntryMin: 15 * 60, // depois das 15h não há 1 h de tendência pela frente no pregão
});

const OPEN_MIN = 570;
const CLOSE_MIN = 960;

/** Separa barras {t,o,h,l,c,v} (t em s) em pregões regulares por data de NY: [{ date, o,h,l,c,v,t }]. */
export function regularSessions(b) {
  const out = [];
  let cur = null;
  for (let i = 0; i < (b?.t?.length ?? 0); i++) {
    if ((b.s?.[i] ?? "reg") !== "reg" || !(b.c[i] > 0)) continue;
    const { date, min } = nyClock(b.t[i] * 1000);
    if (min < OPEN_MIN || min >= CLOSE_MIN) continue;
    if (cur?.date !== date) out.push((cur = { date, t: [], o: [], h: [], l: [], c: [], v: [] }));
    cur.t.push(b.t[i]);
    cur.o.push(b.o?.[i] ?? b.c[i]);
    cur.h.push(b.h?.[i] ?? b.c[i]);
    cur.l.push(b.l?.[i] ?? b.c[i]);
    cur.c.push(b.c[i]);
    cur.v.push(b.v?.[i] ?? 0);
  }
  return out;
}

/** Índice da barra de 5 min no pregão (0 = 9h30). */
export const barIndex = (tSec) => Math.floor((nyClock(tSec * 1000).min - OPEN_MIN) / 5);

/**
 * Perfil dos pregões anteriores: sig[k] = média de |c[k] ÷ abertura − 1| e vcum[k] = volume acumulado médio até k.
 * Usa as barras pelo horário (índice), então pregão encurtado só entra até onde existe.
 */
export function noiseProfile(prior, days = STRONG.days) {
  const use = prior.slice(-days);
  const sig = [];
  const vcum = [];
  for (let k = 0; k < 78; k++) {
    const mv = [];
    const vv = [];
    for (const d of use) {
      const i = d.t.findIndex((t) => barIndex(t) === k);
      if (i < 0 || !(d.o[0] > 0)) continue;
      mv.push(Math.abs(d.c[i] / d.o[0] - 1));
      vv.push(d.v.slice(0, i + 1).reduce((a, x) => a + x, 0));
    }
    sig.push(mv.length >= 3 ? mean(mv) : null);
    vcum.push(vv.length >= 3 ? mean(vv) : null);
  }
  return { sig, vcum, n: use.length };
}

/** t da inclinação de ln(preço) contra o tempo (MQO). */
export function slopeT(c) {
  const y = c.map((x) => Math.log(x));
  const n = y.length;
  if (n < 4) return null;
  const mx = (n - 1) / 2;
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) ((sxy += (i - mx) * (y[i] - my)), (sxx += (i - mx) ** 2));
  const b = sxy / sxx;
  const s2 = y.reduce((a, v, i) => a + (v - (my + b * (i - mx))) ** 2, 0) / (n - 2);
  const se = Math.sqrt(s2 / sxx);
  return se > 0 ? b / se : b === 0 ? 0 : Math.sign(b) * 99;
}

/** Eficiência de Kaufman: |deslocamento| ÷ caminho percorrido. */
export function efficiency(c) {
  let path = 0;
  for (let i = 1; i < c.length; i++) path += Math.abs(c[i] - c[i - 1]);
  return path > 0 ? Math.abs(c.at(-1) - c[0]) / path : 0;
}

/** ADX de Wilder com +DI/−DI (alisamento de Wilder). null com menos de 2n barras. */
export function adx(h, l, c, n = STRONG.adxN) {
  const len = c.length;
  if (len < 2 * n + 1) return null;
  const tr = [];
  const pdm = [];
  const ndm = [];
  for (let i = 1; i < len; i++) {
    const up = h[i] - h[i - 1];
    const dn = l[i - 1] - l[i];
    pdm.push(up > dn && up > 0 ? up : 0);
    ndm.push(dn > up && dn > 0 ? dn : 0);
    tr.push(Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])));
  }
  let atr = tr.slice(0, n).reduce((a, x) => a + x, 0);
  let sp = pdm.slice(0, n).reduce((a, x) => a + x, 0);
  let sn = ndm.slice(0, n).reduce((a, x) => a + x, 0);
  const dx = [];
  let pdi = 0;
  let ndi = 0;
  for (let i = n; i <= tr.length; i++) {
    if (i > n) {
      atr = atr - atr / n + tr[i - 1];
      sp = sp - sp / n + pdm[i - 1];
      sn = sn - sn / n + ndm[i - 1];
    }
    pdi = atr > 0 ? (100 * sp) / atr : 0;
    ndi = atr > 0 ? (100 * sn) / atr : 0;
    dx.push(pdi + ndi > 0 ? (100 * Math.abs(pdi - ndi)) / (pdi + ndi) : 0);
  }
  let a = dx.slice(0, n).reduce((x, y) => x + y, 0) / n;
  for (let i = n; i < dx.length; i++) a = (a * (n - 1) + dx[i]) / n;
  return { adx: a, pdi, ndi };
}

/** VWAP acumulado do pregão (preço típico × volume); sem volume, média do preço típico. */
export function vwapSeries(h, l, c, v) {
  const out = [];
  let pv = 0;
  let vv = 0;
  let tp = 0;
  for (let i = 0; i < c.length; i++) {
    const p = (h[i] + l[i] + c[i]) / 3;
    pv += p * (v[i] || 0);
    vv += v[i] || 0;
    tp += p;
    out.push(vv > 0 ? pv / vv : tp / (i + 1));
  }
  return out;
}

const sideOf = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);

/**
 * Leitura na última barra de `day` (pregão regular de hoje: { t, o, h, l, c, v }) com o perfil `prof`
 * (noiseProfile dos pregões anteriores) e o fechamento anterior `pc`. Devolve null com poucos dados ou
 * { dir, score, level: "forte"|"formando"|"sem", parts, band, vwap, stop, exc, rvol, adx, t, er, late, k }.
 */
export function strongTrend(day, prof, pc = null, p = STRONG) {
  const c = day?.c ?? [];
  const n = c.length;
  if (n < p.minBars || !prof?.sig) return null;
  const k = barIndex(day.t[n - 1]);
  const sig = prof.sig[Math.min(77, Math.max(0, k))];
  if (!(sig > 0)) return null;
  const open = day.o[0];
  const px = c[n - 1];
  const hi0 = pc > 0 ? Math.max(open, pc) : open;
  const lo0 = pc > 0 ? Math.min(open, pc) : open;
  const upper = hi0 * (1 + sig);
  const lower = lo0 * (1 - sig);
  const fromOpen = px / open - 1;
  const dir = px > upper ? 1 : px < lower ? -1 : sideOf(fromOpen);
  if (!dir) return null;
  const out = px > upper || px < lower;
  const exc = Math.abs(fromOpen) / sig; // quantos σ do horário o preço andou desde a abertura
  const vw = vwapSeries(day.h, day.l, c, day.v);
  const vwap = vw[n - 1];
  const vwSlope = n > 6 ? vw[n - 1] - vw[n - 7] : 0;
  const w = c.slice(-Math.min(p.hour + 1, n));
  const t = slopeT(w);
  const er = efficiency(w);
  const A = adx(day.h, day.l, c, p.adxN);
  const vNow = day.v.reduce((a, x) => a + (x || 0), 0);
  const vRef = prof.vcum?.[Math.min(77, Math.max(0, k))];
  const rvol = vRef > 0 && vNow > 0 ? vNow / vRef : null;
  const m15 = sideOf(px - c[Math.max(0, n - 4)]);
  const m60 = sideOf(px - c[Math.max(0, n - 1 - p.hour)]);
  const parts = {
    N: out ? clamp(exc - 1, 0, 1) : 0,
    V: sideOf(px - vwap) === dir ? (sideOf(vwSlope) === dir ? 1 : 0.5) : 0,
    T: t == null ? 0 : clamp((t * dir) / 4, 0, 1),
    E: clamp(er / 0.6, 0, 1) * (sideOf(w.at(-1) - w[0]) === dir ? 1 : 0),
    A: A && sideOf(A.pdi - A.ndi) === dir ? clamp((A.adx - 15) / 20, 0, 1) : 0,
    R: rvol == null ? 0 : clamp((rvol - 0.8) / 1.2, 0, 1),
    M: [m15, m60, sideOf(fromOpen)].filter((x) => x === dir).length / 3,
  };
  const score = Object.entries(p.w).reduce((a, [key, wt]) => a + wt * parts[key], 0);
  const vwSide = sideOf(px - vwap) === dir;
  const level = score >= p.strong && out && vwSide ? "forte" : score >= p.forming ? "formando" : "sem"; // prettier-ignore
  // stop móvel do artigo: o mais próximo do preço entre a borda da faixa e o VWAP (do lado de dentro)
  const edge = dir > 0 ? upper : lower;
  const stop = dir > 0 ? Math.max(edge, vwap) : Math.min(edge, vwap);
  return {
    dir,
    score,
    level,
    parts,
    zab: out && vwSide, // regra pura do artigo (sem a nota): fora da faixa de ruído e do lado do VWAP
    band: { upper, lower, sig },
    vwap,
    stop: (dir > 0 && stop < px) || (dir < 0 && stop > px) ? stop : null,
    exc,
    rvol,
    adx: A?.adx ?? null,
    t,
    er,
    k,
    late: nyClock(day.t[n - 1] * 1000).min >= p.lastEntryMin,
  };
}

/** Atalho: série crua {t,o,h,l,c,v,s} de vários pregões → leitura do último pregão (o resto vira perfil). */
export function strongTrendFromBars(b, pc = null, p = STRONG) {
  const ss = regularSessions(b);
  if (ss.length < 4) return null;
  const day = ss.at(-1);
  const prior = ss.slice(0, -1);
  const prevClose = pc ?? prior.at(-1)?.c.at(-1) ?? null;
  return strongTrend(day, noiseProfile(prior, p.days), prevClose, p);
}

/** Resumo para o servidor: só o pregão de hoje + perfil (resposta leve para listas grandes). */
export function compactForTrend(b) {
  const ss = regularSessions(b);
  if (!ss.length) return null;
  const day = ss.at(-1);
  const prior = ss.slice(0, -1);
  const prof = noiseProfile(prior);
  const r7 = (x) => (x == null ? null : Number(x.toPrecision(7)));
  return {
    date: day.date,
    t: day.t,
    o: day.o.map(r7),
    h: day.h.map(r7),
    l: day.l.map(r7),
    c: day.c.map(r7),
    v: day.v,
    pc: r7(prior.at(-1)?.c.at(-1) ?? null),
    sig: prof.sig.map((x) => (x == null ? null : Number(x.toPrecision(4)))),
    vcum: prof.vcum.map((x) => (x == null ? null : Math.round(x))),
    n: prof.n,
  };
}
