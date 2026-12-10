// IFR 14 da Watchlist (10/12/2026): Wilder nas barras de 5 min do lote `win=trend` (pregão de hoje), só barras fechadas.
import { rsi } from "./chart-ta.js";

/** t em segundos (início da barra), c = fechamentos; nowS = agora em segundos. null se < n+1 barras fechadas. */
export function watchRsi(t, c, nowS, { n = 14, step = 300 } = {}) {
  if (!Array.isArray(t) || !Array.isArray(c)) return null;
  let k = Math.min(t.length, c.length);
  while (k > 0 && t[k - 1] + step > nowS) k--;
  const cl = c.slice(0, k).filter(Number.isFinite);
  if (cl.length < n + 1) return null;
  const v = rsi(cl, n).at(-1);
  if (!Number.isFinite(v)) return null;
  return { v, zone: v >= 70 ? "sobrecompra" : v <= 30 ? "sobrevenda" : "neutra", tone: v >= 70 ? "dn" : v <= 30 ? "up" : "" }; // prettier-ignore
}

/** IFR 14 diário: fechamentos anteriores a hoje + preço ao vivo no lugar do fechamento de hoje. null se faltar histórico. */
export function rsiDaily(prior, price, n = 14) {
  const c = (prior ?? []).filter((x) => Number.isFinite(x) && x > 0);
  if (Number.isFinite(price) && price > 0) c.push(price);
  if (c.length <= n) return null;
  const v = rsi(c, n).at(-1);
  return Number.isFinite(v) ? v : null;
}
