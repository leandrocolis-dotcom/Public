// Inclinação do dia (07/12/2026, pedido do usuário): regressão linear do log do preço contra o tempo nas barras
// de 5 min do pregão de hoje (pontos a cada 5 min, bem mais denso que o mínimo de 30 min pedido). Devolve a
// inclinação em % por hora e a confiança da reta (R²: quanto da curva do dia a reta explica). Alta confiança =
// ativo subindo ou caindo quase em linha reta. Puro; modo sombra, não gera ordem nem aviso.
export const SLOPE = { minBars: 6, hi: 0.8, mid: 0.5 };

/** t em segundos, c em preço; hours > 0 = só as últimas N horas (3, 4, 5 h). null sem barras suficientes. */
export const SLOPE_WINS = [3, 4, 5];
export function slopeOf(t, c, hours = 0) {
  const pts = [];
  const from = hours > 0 && t?.length ? t[t.length - 1] - hours * 3600 : -Infinity;
  for (let i = 0; i < (t?.length ?? 0); i++)
    if (t[i] >= from && c[i] > 0 && Number.isFinite(t[i])) pts.push([t[i] / 3600, Math.log(c[i])]);
  const n = pts.length;
  if (n < SLOPE.minBars) return null;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n;
  const my = pts.reduce((a, p) => a + p[1], 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const [x, y] of pts) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
  }
  if (!sxx) return null;
  const b = sxy / sxx;
  const r2 = syy ? (sxy * sxy) / (sxx * syy) : 0;
  const pctH = (Math.exp(b) - 1) * 100;
  const level = r2 >= SLOPE.hi ? "alta" : r2 >= SLOPE.mid ? "média" : "baixa";
  const span = pts[n - 1][0] - pts[0][0];
  // janela de N h: precisa cobrir ao menos 90% dela (antes disso o pregão de hoje ainda é curto)
  if (hours > 0 && span < hours * 0.9 - 5 / 60) return { short: true, need: hours, span };
  return { pctH, r2, level, n, hours: span };
}
