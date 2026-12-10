// IFR com o preço AO VIVO (10/12/2026, pedido do usuário: "o app indica comprar NVDA por alta confirmada e o ativo
// está caindo no pós"). O motor (rsi-calc/rsi-scores) só usa barras FECHADAS de 5 min; aqui entra o último preço
// (pregão, pré ou pós) para duas coisas: mostrar o preço de agora e travar sinal de compra com o preço caindo.
// Puro (a tela passa a cotação; o estudo silencioso passa o fechamento da barra).
import { rsiTodo } from "./rsi-alerts.js";

export const LIVE_CFG = Object.freeze({
  back: 3, // compara com o fechamento de 3 barras de 5 min atrás (~15–20 min)
  atrK: 0.5, // queda/alta relevante = ≥ 0,5 ATR de 5 min …
  minPct: 0.003, // … e nunca menos que 0,3%
});

/**
 * Preço de agora de uma cotação do canal: no pré/pós (ou noite) o preço estendido `xp` quando existe e é mais
 * novo que o regular; senão `p`. Devolve { px, ses: "pre" | "post" | "reg", at (s) } ou null.
 */
export function quotePx(q) {
  if (!q) return null;
  const xp = Number(q.xp);
  if (
    Number.isFinite(xp) &&
    xp > 0 &&
    q.xk &&
    (!Number.isFinite(q.t) || !Number.isFinite(q.xt) || q.xt >= q.t)
  )
    return { px: xp, ses: q.xk, at: q.xt ?? null };
  const p = Number(q.p);
  return Number.isFinite(p) && p > 0 ? { px: p, ses: "reg", at: q.t ?? null } : null;
}

/**
 * Movimento recente: `px` (preço de agora) contra o fechamento de `back` barras fechadas atrás (`closes` = só
 * fechadas, a última = a mais nova). Caindo/subindo = variação ≥ max(atrK × ATR, minPct × preço).
 * Devolve { px, ref, d (fração), falling, rising } ou null sem barras suficientes.
 */
export function liveMove(px, closes, atr = null, cfg = LIVE_CFG) {
  const n = closes?.length ?? 0;
  if (!Number.isFinite(px) || n < cfg.back) return null;
  const ref = closes[n - cfg.back];
  if (!Number.isFinite(ref) || ref <= 0) return null;
  const step = Math.max(Number.isFinite(atr) && atr > 0 ? cfg.atrK * atr : 0, cfg.minPct * ref);
  const diff = px - ref;
  return { px, ref, d: diff / ref, falling: diff <= -step, rising: diff >= step };
}

/**
 * "O que fazer" da tela do IFR: rsiTodo + divergência altista forte/confirmada (vira "Comprar: alta confirmada")
 * + trava do preço ao vivo: compra com o preço caindo agora vira "Aguardar: preço caindo agora". Venda/proteção
 * nunca é travada (proteger não espera). `live` = liveMove(...) ou null (sem trava).
 */
export function screenTodo(read, st, entry = false, div = null, live = null) {
  let todo = rsiTodo(read, st, entry);
  if (div?.hot && (read?.side ?? 0) >= 0 && todo.tone !== "sell")
    todo = { label: "Comprar: alta confirmada", tone: "buy", tip: `${div.label}: ${div.what}. Compre com stop abaixo do fundo recente.` }; // prettier-ignore
  if (todo.tone === "buy" && live?.falling) {
    const pct = `${(live.d * 100).toFixed(1).replace("-", "−")}%`;
    todo = { label: "Aguardar: preço caindo agora", tone: "wait", tip: `O IFR indica "${todo.label}", mas o preço caiu ${pct} nos últimos ~15 min (agora US$ ${live.px.toFixed(2)}). Espere parar de cair antes de comprar.`, blocked: todo.label }; // prettier-ignore
  }
  return todo;
}
