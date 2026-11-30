// Previsão da direção do Nasdaq (QQQ) na hora seguinte (puro, sem rede): variáveis + regressão logística L2.
// As MESMAS funções servem ao estudo (scripts/pend-forecast-study.mjs, barras de 60 min de 2 anos) e ao app
// (barras de 5 min ao vivo). Barras no formato { t (s, FIM da barra), o, h?, l?, c, v, s ("pre"|"reg"|"post") }.
// Daily = { dates: ["AAAA-MM-DD"], close: { SYM: [...] } }. Material educacional; não é recomendação.
import { nyClock } from "./sessions.js";

const fin = (x) => typeof x === "number" && Number.isFinite(x);

/** Variáveis na ordem do vetor (o estudo e o modelo salvo usam esta ordem). */
export const FEATURES = [
  "score", // nota do pêndulo (1 dia) ÷ 100
  "dScore", // variação da nota na última hora ÷ 100
  "zDay", // QQQ desde o fechamento anterior, em desvios de um dia
  "r1h", // QQQ na última hora, em desvios de um dia
  "gap", // abertura do QQQ contra o fechamento anterior, em desvios
  "fromOpen", // QQQ desde a abertura de hoje, em desvios
  "vwap", // distância do QQQ à VWAP do pregão de hoje, em desvios
  "vixZ", // VIX desde o fechamento anterior, em desvios do VIX
  "vixLvl", // ln(VIX ÷ mediana de 250 pregões)
  "term", // VIX ÷ VIX 3 meses − 1 (positivo = curva invertida)
  "tlt1h", // Treasuries longas (TLT) na última hora, em desvios
  "credit1h", // crédito (HYG ÷ IEF) na última hora, em desvios
  "semis", // semicondutores contra o Nasdaq (SOXX ÷ QQQ) desde o fechamento, em desvios
  "h11", // hora do dia (10:30 é a base)
  "h12",
  "h13",
  "h14",
];

const lastLE = (arr, x) => {
  let lo = 0;
  let hi = arr.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (arr[m] <= x) ((ans = m), (lo = m + 1));
    else hi = m - 1;
  }
  return ans;
};
const at = (b, t) => {
  const i = b?.t ? lastLE(b.t, t) : -1;
  return i >= 0 ? b.c[i] : null;
};

/** Desvio-padrão dos retornos diários dos `n` pregões até idx (inclusive). */
function sdDaily(arr, idx, n = 60) {
  const r = [];
  for (let i = Math.max(1, idx - n + 1); i <= idx; i++) if (arr[i] > 0 && arr[i - 1] > 0) r.push(arr[i] / arr[i - 1] - 1); // prettier-ignore
  if (r.length < 20) return null;
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1));
}
function median(xs) {
  const s = xs.filter(fin).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
}

/**
 * Vetor de variáveis em t (s). H = barras por ativo (QQQ obrigatório); score/scorePrev = nota do pêndulo agora e
 * 1 h antes. null sem dados suficientes.
 */
export function featuresAt({ t, daily, H, score, scorePrev }) {
  const { date, min } = nyClock(t * 1000);
  let idx = lastLE(daily.dates, date);
  if (idx >= 0 && daily.dates[idx] === date) idx--; // fechamento ANTERIOR ao dia de t
  if (idx < 250) return null;
  const q = H.QQQ;
  const pc = daily.close.QQQ?.[idx];
  const sd = sdDaily(daily.close.QQQ ?? [], idx);
  const p = at(q, t);
  const p1 = at(q, t - 3600);
  if (!(pc > 0 && sd > 0 && p > 0 && p1 > 0)) return null;
  // pregão de hoje até t: abertura e VWAP
  let open = null;
  let pv = 0;
  let vol = 0;
  for (let i = lastLE(q.t, t); i >= 0; i--) {
    const d = nyClock(q.t[i] * 1000).date;
    if (d !== date) break;
    if (q.s?.[i] !== "reg") continue;
    open = q.o?.[i] ?? q.c[i];
    const v = q.v?.[i] > 0 ? q.v[i] : 0;
    const typ = ((q.h?.[i] ?? q.c[i]) + (q.l?.[i] ?? q.c[i]) + q.c[i]) / 3;
    pv += typ * v;
    vol += v;
  }
  if (!(open > 0)) return null;
  const vw = vol > 0 ? pv / vol : null;
  const z = (a, b, s) => (a > 0 && b > 0 && s > 0 ? (a / b - 1) / s : 0);
  const vixD = daily.close["^VIX"] ?? [];
  const vix = at(H["^VIX"], t) ?? vixD[idx];
  const vix3 = at(H["^VIX3M"], t) ?? daily.close["^VIX3M"]?.[idx];
  const vixSd = sdDaily(vixD, idx);
  const med = median(vixD.slice(Math.max(0, idx - 249), idx + 1));
  const ratio = (a, b, tt) => {
    const x = at(H[a], tt);
    const y = at(H[b], tt);
    return x > 0 && y > 0 ? x / y : null;
  };
  const cr = ratio("HYG", "IEF", t);
  const cr1 = ratio("HYG", "IEF", t - 3600);
  const crSd = sdDaily((daily.close.HYG ?? []).map((v, i) => (v > 0 && daily.close.IEF?.[i] > 0 ? v / daily.close.IEF[i] : null)), idx); // prettier-ignore
  const sx = ratio("SOXX", "QQQ", t);
  const sx0 = daily.close.SOXX?.[idx] > 0 ? daily.close.SOXX[idx] / pc : null;
  const sxSd = sdDaily((daily.close.SOXX ?? []).map((v, i) => (v > 0 && daily.close.QQQ?.[i] > 0 ? v / daily.close.QQQ[i] : null)), idx); // prettier-ignore
  const hour = Math.floor((min - 30) / 60); // 10:30 → 10, 11:30 → 11 …
  return [
    fin(score) ? score / 100 : 0,
    fin(score) && fin(scorePrev) ? (score - scorePrev) / 100 : 0,
    z(p, pc, sd),
    z(p, p1, sd),
    z(open, pc, sd),
    z(p, open, sd),
    vw ? z(p, vw, sd) : 0,
    z(vix, vixD[idx], vixSd),
    vix > 0 && med > 0 ? Math.log(vix / med) : 0,
    vix > 0 && vix3 > 0 ? vix / vix3 - 1 : 0,
    z(at(H.TLT, t), at(H.TLT, t - 3600), sdDaily(daily.close.TLT ?? [], idx)),
    z(cr, cr1, crSd),
    z(sx, sx0, sxSd),
    hour === 11 ? 1 : 0,
    hour === 12 ? 1 : 0,
    hour === 13 ? 1 : 0,
    hour === 14 ? 1 : 0,
  ];
}

/** Média e desvio de cada coluna (do treino) e a função que padroniza um vetor. */
export function standardize(X) {
  const k = X[0]?.length ?? 0;
  const mean = Array(k).fill(0);
  const sd = Array(k).fill(0);
  for (const x of X) x.forEach((v, j) => (mean[j] += v / X.length));
  for (const x of X) x.forEach((v, j) => (sd[j] += (v - mean[j]) ** 2 / Math.max(1, X.length - 1)));
  for (let j = 0; j < k; j++) sd[j] = Math.sqrt(sd[j]) || 1;
  return { mean, sd, z: (x) => x.map((v, j) => (v - mean[j]) / sd[j]) };
}

const sig = (u) => 1 / (1 + Math.exp(-u));

/** Probabilidade de alta: w = [intercepto, …pesos] sobre o vetor padronizado. */
export function predict(w, xz) {
  let u = w[0];
  for (let j = 0; j < xz.length; j++) u += w[j + 1] * xz[j];
  return sig(u);
}

/** Resolve A·x = b (eliminação de Gauss com pivô). */
function solve(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / (r[i] || 1e-12));
}

/** Regressão logística com penalidade L2 (λ, sem penalizar o intercepto) por Newton (IRLS). */
export function fitLogit(X, y, { lambda = 1, iters = 25 } = {}) {
  const k = (X[0]?.length ?? 0) + 1;
  let w = Array(k).fill(0);
  for (let it = 0; it < iters; it++) {
    const g = Array(k).fill(0);
    const Hm = Array.from({ length: k }, () => Array(k).fill(0));
    for (let i = 0; i < X.length; i++) {
      const xi = [1, ...X[i]];
      const p = predict(w, X[i]);
      const r = y[i] - p;
      const s = p * (1 - p);
      for (let a = 0; a < k; a++) {
        g[a] += r * xi[a];
        for (let b = a; b < k; b++) Hm[a][b] += s * xi[a] * xi[b];
      }
    }
    for (let a = 0; a < k; a++) for (let b = 0; b < a; b++) Hm[a][b] = Hm[b][a];
    for (let a = 1; a < k; a++) {
      g[a] -= lambda * w[a];
      Hm[a][a] += lambda;
    }
    const step = solve(Hm, g);
    w = w.map((v, j) => v + step[j]);
    if (Math.max(...step.map(Math.abs)) < 1e-7) break;
  }
  return w;
}

/**
 * Leitura ao vivo para a próxima hora (Início, modo sombra), com o modelo enxuto salvo em
 * data/pend-forecast-model.json (`small`: nota, variação da nota em 1 h, QQQ no dia, VIX no dia, curva do VIX).
 * q/vix/vix3 = cotações { p, pc }; closeQQQ/closeVIX = fechamentos diários (para o desvio de um dia).
 * Devolve { dir (+1/−1), p (probabilidade de alta), strong (entre os 20% mais confiantes), rule } ou null.
 */
export function nextHour(model, { score, move1h, q, vix, vix3, closeQQQ, closeVIX }) {
  const m = model?.small;
  if (!m || !fin(score) || !(q?.p > 0 && q?.pc > 0)) return null;
  const sdq = sdDaily(closeQQQ ?? [], (closeQQQ?.length ?? 0) - 1);
  const sdv = sdDaily(closeVIX ?? [], (closeVIX?.length ?? 0) - 1);
  if (!(sdq > 0)) return null;
  const raw = {
    score: score / 100,
    dScore: fin(move1h) ? move1h / 100 : 0,
    zDay: (q.p / q.pc - 1) / sdq,
    vixZ: vix?.p > 0 && vix?.pc > 0 && sdv > 0 ? (vix.p / vix.pc - 1) / sdv : 0,
    term: vix?.p > 0 && vix3?.p > 0 ? vix.p / vix3.p - 1 : 0,
  };
  const xz = m.features.map((f, j) => ((raw[f] ?? 0) - m.mean[j]) / (m.sd[j] || 1));
  const p = predict(m.w, xz);
  const strong = Math.abs(p - 0.5) >= m.cut;
  // direção: o modelo quando confiante (R5); senão o sinal da nota (R1), que acertou mais no geral
  const dir = strong ? (p >= 0.5 ? 1 : -1) : score === 0 ? 0 : Math.sign(score);
  return { dir, p, strong, rule: strong ? "R5" : "R1" };
}
