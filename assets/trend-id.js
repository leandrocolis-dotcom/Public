// Identificador de tendência curta (intraday) para a Watchlist (puro). Pedido do usuário em 30/11/2026.
// Métodos clássicos para séries estocásticas de preço (todos sobre os log-retornos das últimas `n` barras de 5 min):
//   • Razão de variância de Lo & MacKinlay (1988): VR(q) = Var(retorno de q barras) ÷ (q × Var(retorno de 1 barra)).
//     VR > 1 = retornos com autocorrelação positiva (persistência, tendência); VR < 1 = reversão à média; ≈ 1 = passeio
//     aleatório. Estatística z homocedástica: z = (VR − 1) ÷ √(2(2q − 1)(q − 1) ÷ (3q·n)).
//   • Hurst por R/S (Hurst 1951; Mandelbrot): H > 0,5 persistente, < 0,5 antipersistente (aqui só exibido).
//   • Estatística t da inclinação de ln(preço) (MQO contra o tempo): direção e força da tendência.
//   • Eficiência de Kaufman (deslocamento ÷ caminho).
// Regime: "tendência" se |t| ≥ 2 e VR ≥ 1,1; "reversão" se VR ≤ 0,9; senão "aleatório". Limites REGISTRADOS antes do
// estudo (scripts/trend-study.mjs). Material educacional; não é recomendação de investimento.

export const TREND = Object.freeze({ n: 36, q: 6, tMin: 2, vrUp: 1.1, vrDown: 0.9 });

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const vari = (a) => {
  const m = mean(a);
  return a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1);
};

/** Razão de variância com retornos sobrepostos de q barras. { vr, z } ou null. */
export function varianceRatio(r, q) {
  const n = r.length;
  if (n < q * 4) return null;
  const v1 = vari(r);
  if (!(v1 > 0)) return null;
  const rq = [];
  for (let i = q - 1; i < n; i++) {
    let s = 0;
    for (let k = i - q + 1; k <= i; k++) s += r[k];
    rq.push(s);
  }
  const vr = vari(rq) / (q * v1);
  const z = (vr - 1) / Math.sqrt((2 * (2 * q - 1) * (q - 1)) / (3 * q * n));
  return { vr, z };
}

/** Expoente de Hurst por R/S em blocos (tamanhos 6, 9, 12, 18 barras). null com poucos dados. */
export function hurstRS(r) {
  const sizes = [6, 9, 12, 18].filter((s) => r.length >= s * 2);
  if (sizes.length < 3) return null;
  const pts = sizes
    .map((s) => {
      const rs = [];
      for (let a = 0; a + s <= r.length; a += s) {
        const seg = r.slice(a, a + s);
        const m = mean(seg);
        let cum = 0;
        let mx = -Infinity;
        let mn = Infinity;
        for (const x of seg) ((cum += x - m), (mx = Math.max(mx, cum)), (mn = Math.min(mn, cum)));
        const sd = Math.sqrt(vari(seg));
        if (sd > 0) rs.push((mx - mn) / sd);
      }
      return rs.length ? [Math.log(s), Math.log(mean(rs))] : null;
    })
    .filter(Boolean);
  if (pts.length < 3) return null;
  const mx = mean(pts.map((p) => p[0]));
  const my = mean(pts.map((p) => p[1]));
  const num = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0);
  const den = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  return den > 0 ? num / den : null;
}

/** t da inclinação de ln(preço) contra o tempo (MQO). */
export function trendT(c) {
  const y = c.map((x) => Math.log(x));
  const n = y.length;
  if (n < 6) return null;
  const mx = (n - 1) / 2;
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) ((sxy += (i - mx) * (y[i] - my)), (sxx += (i - mx) ** 2));
  const b = sxy / sxx;
  const res = y.map((v, i) => v - (my + b * (i - mx)));
  const s2 = res.reduce((a, v) => a + v * v, 0) / (n - 2);
  const se = Math.sqrt(s2 / sxx);
  return se > 0 ? b / se : null;
}

/**
 * Leitura no fim da série de fechamentos `c` (últimas n + 1 barras). Devolve
 * { regime: "tendência" | "reversão" | "aleatório", dir (+1/−1/0), t, vr, vrZ, hurst, er } ou null.
 */
export function trendRead(c, p = TREND) {
  const w = c.filter((x) => x > 0).slice(-(p.n + 1));
  if (w.length < p.n + 1) return null;
  const r = [];
  for (let i = 1; i < w.length; i++) r.push(Math.log(w[i] / w[i - 1]));
  const V = varianceRatio(r, p.q);
  const t = trendT(w);
  if (!V || t == null) return null;
  let path = 0;
  for (let i = 1; i < w.length; i++) path += Math.abs(w[i] - w[i - 1]);
  const er = path > 0 ? Math.abs(w.at(-1) - w[0]) / path : 0;
  const regime =
    Math.abs(t) >= p.tMin && V.vr >= p.vrUp
      ? "tendência"
      : V.vr <= p.vrDown
        ? "reversão"
        : "aleatório";
  return {
    regime,
    dir: regime === "tendência" ? Math.sign(t) : 0,
    t,
    vr: V.vr,
    vrZ: V.z,
    hurst: hurstRS(r),
    er,
  };
}
