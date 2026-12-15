// Colunas da Watchlist (10/12/2026, pedido do usuário: tela mais leve, menu suspenso agrupado e arrastar o
// cabeçalho para mudar a ordem). Puro: grupos do menu, padrão, migração das preferências antigas, ordem por
// arrasto e quais cargas de dados cada coluna pede (coluna escondida não busca nada).
import { STREAK_WINDOWS } from "./streak.js";

export const COLS_V = 3;

/** Grupos do menu "Colunas": cada grupo é uma linha com as suas opções lado a lado. */
export const COL_GROUPS = Object.freeze([
  { id: "main", label: "Principal", cols: [["surf", "Surf"], ["price", "Preço"], ["day", "Dia %"], ["esc", "Escadinha"], ["needle", "Nota 0–10"]] }, // prettier-ignore
  { id: "up", label: "Subindo", cols: [["stars", "Estrelas"], ...STREAK_WINDOWS.map((w) => [w.id, w.label]), ["res", "Resiliência"]] }, // prettier-ignore
  {
    id: "rsi",
    label: "IFR 14",
    cols: [
      ["rsi", "5 min (motor)"],
      ["rsid", "Diário"],
    ],
  },
  { id: "trend", label: "Tendência do dia", cols: [["acc", "Aceleração"], ["slope", "Inclinação"], ["side", "Lateral"], ["stop", "Stop móvel"], ["sess", "Sessão"]] }, // prettier-ignore
  { id: "an", label: "Análise", cols: [["dec", "Decisão"], ["score", "Nota"], ["conf", "Confiança"], ["corr", "Correl. carteira"], ["sector", "Setor"], ["bench", "Contra"]] }, // prettier-ignore
]);

/** Todas as colunas na ordem padrão. */
export const COL_IDS = Object.freeze(COL_GROUPS.flatMap((g) => g.cols.map((c) => c[0])));

/** Visíveis por padrão: o mínimo que responde "entro ou não" sem pesar a tela. */
export const COL_DEFAULT = Object.freeze(["surf", "price", "day", "esc", "rsi"]);

/**
 * Preferência gravada → { order, hide } atual. v3 = este formato. Mais antiga (v2 ou sem versão): mantém a
 * ordem e volta a visibilidade ao padrão leve (a coluna "IFR 4 camadas" saiu; o IFR 14 virou 5 min + diário).
 */
export function colPrefs(pref) {
  const order = (pref?.order ?? []).filter((id) => COL_IDS.includes(id));
  if (pref?.v === COLS_V) {
    const hide = (pref.hide ?? []).filter((id) => COL_IDS.includes(id));
    return { order, hide };
  }
  return { order, hide: COL_IDS.filter((id) => !COL_DEFAULT.includes(id)) };
}

/** Ordem completa (gravada + colunas novas no lugar padrão), escondidas e visíveis. */
export function colsLayout(pref) {
  const { order: saved, hide } = colPrefs(pref);
  const order = [...saved];
  COL_IDS.forEach((id, i) => {
    if (order.includes(id)) return;
    const prev = COL_IDS.slice(0, i)
      .reverse()
      .find((x) => order.includes(x));
    order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, id);
  });
  const h = new Set(hide);
  return { order, hide: h, shown: order.filter((id) => !h.has(id)) };
}

/** Liga/desliga colunas (uma ou um grupo inteiro). on = true mostra. */
export function setCols(pref, ids, on) {
  const lay = colsLayout(pref);
  for (const id of ids) on ? lay.hide.delete(id) : lay.hide.add(id);
  return { order: lay.order, hide: [...lay.hide], v: COLS_V };
}

/** Arrasto no cabeçalho: põe `id` antes (after = false) ou depois de `target` na ordem completa. */
export function dropCol(pref, id, target, after) {
  const lay = colsLayout(pref);
  if (id === target || !lay.order.includes(id) || !lay.order.includes(target)) return { order: lay.order, hide: [...lay.hide], v: COLS_V }; // prettier-ignore
  const o = lay.order.filter((x) => x !== id);
  o.splice(o.indexOf(target) + (after ? 1 : 0), 0, id);
  return { order: o, hide: [...lay.hide], v: COLS_V };
}

/**
 * Cargas que a tela precisa, pelo que está à vista e pelos filtros ligados. Cada uma é um pedido à API
 * por lote de 40 ativos (ou um por ativo, na análise): coluna escondida e filtro desligado = nada buscado.
 */
export function colNeeds(shown, f = {}) {
  const s = new Set(shown);
  const any = (...ids) => ids.some((id) => s.has(id));
  const streak = any("stars", "res", ...STREAK_WINDOWS.map((w) => w.id)) || !!f.streak;
  const trend = any("surf", "needle", "slope", "side", "stop") || !!f.needle || !!f.flat;
  return {
    trend, // win=trend (5 min do dia + perfil): Surf, nota 0–10, inclinação, lateral, stop
    streak, // win=m1 + win=short: escada de alta
    acc: any("acc") || !!f.acc, // win=hour
    sess: any("sess"), // win=short
    rsi: any("rsi"), // win=rsix (motor do IFR inteligente, com pré/pós)
    esc: any("esc") || !!f.esc, // win=rsix (escadinha, mesma regra da aba IFR)
    // análise por ativo (api/analyze): decisão, nota, setor, IFR diário, contexto do Surf, beta da nota 0–10
    analysis: any("surf", "needle", "rsid", "dec", "score", "conf", "sector", "corr") || !!f.corr,
  };
}
