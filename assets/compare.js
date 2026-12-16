// Comparação de ativos no gráfico da janela do ativo (16/12/2026, pedido do usuário): até 5 ativos sobre o
// gráfico aberto, todos partindo do MESMO ponto da janela (variação % daquele ponto em diante). Puro.
//
// Regras:
// - Base = 1º ponto da janela em que TODOS os ativos têm preço (mesmo instante para todos; antes dele não desenha).
// - Alinhamento pelo eixo do ativo aberto: cada outro ativo usa o último preço até aquele instante (sem
//   interpolar; ativo sem negócio naquela barra repete o último preço, como o gráfico de cada um faria).
// - Ativo sem nenhum preço na janela fica na lista com aviso ("sem dados"), não some calado.
// - Zoom/arrasto dentro da janela: a base passa a ser o 1º ponto visível (rebaseAt).
import { parseWatchlist } from "./watchlist.js";

export const CMP_MAX = 5;
/** Cores das linhas comparadas (o ativo aberto fica com a cor do texto). */
export const CMP_COLORS = ["#f5a524", "#22c3e6", "#e0559a", "#8bd450", "#a98bff"];

/** Lista de comparação do ativo aberto (prefs.apCmp = { ATIVO: [outros] }). */
export function cmpList(prefs, sym) {
  const l = prefs?.apCmp?.[sym];
  return Array.isArray(l) ? l.filter((s) => typeof s === "string" && s && s !== sym).slice(0, CMP_MAX) : []; // prettier-ignore
}

/**
 * Acrescenta tickers digitados (vários de uma vez, mesmo leitor da Watchlist: VIX → ^VIX, BRK.B → BRK-B).
 * Devolve { list, added, skipped } (skipped = repetido, o próprio ativo ou acima de 5).
 */
export function addCmp(list, text, sym) {
  const out = [...list];
  const added = [];
  const skipped = [];
  for (const { sym: s } of parseWatchlist(String(text ?? "")).items) {
    if (s === sym || out.includes(s)) skipped.push(s);
    else if (out.length >= CMP_MAX) skipped.push(s);
    else {
      out.push(s);
      added.push(s);
    }
  }
  return { list: out, added, skipped };
}

/** prefs.apCmp com a lista nova do ativo (vazia = apaga a chave). */
export function withCmp(prefs, sym, list) {
  const all = { ...(prefs?.apCmp ?? {}) };
  if (list.length) all[sym] = list.slice(0, CMP_MAX);
  else delete all[sym];
  return all;
}

const ok = (v) => Number.isFinite(v) && v > 0;

/**
 * Valores de (t, c) nos instantes `at` (mesma escala: segundos ou datas "AAAA-MM-DD"): último preço com
 * t ≤ instante; null antes do 1º. t e at em ordem crescente.
 */
export function alignTo(at, t, c) {
  const out = new Array(at.length).fill(null);
  if (!t?.length) return out;
  let j = -1;
  let last = null;
  for (let i = 0; i < at.length; i++) {
    while (j + 1 < t.length && t[j + 1] <= at[i]) {
      j++;
      if (ok(c[j])) last = c[j];
    }
    out[i] = last;
  }
  return out;
}

/** Índice do 1º ponto (≥ from) em que todas as séries têm preço; -1 se nenhum. */
export function commonStart(rows, from = 0) {
  const n = rows[0]?.length ?? 0;
  for (let i = Math.max(0, from); i < n; i++) if (rows.every((r) => ok(r[i]))) return i;
  return -1;
}

/** Variação % de cada série desde o índice base (null antes da base ou sem preço). */
export function rebaseAt(rows, base) {
  return rows.map(
    (r) =>
    r.map((v, i) => (base < 0 || i < base || !ok(v) || !ok(r[base]) ? null : (v / r[base] - 1) * 100)), // prettier-ignore
  );
}

/**
 * Monta a comparação: main = { t, c } (eixo do gráfico aberto); others = [{ sym, t, c }].
 * Devolve { rows (preços alinhados: [main, ...outros]), syms, base, pct, missing }.
 * Ativo sem preço na janela sai das linhas e vai para `missing` (a base não espera por ele).
 */
export function buildCompare(mainSym, main, others) {
  const at = main?.t ?? [];
  const rows = [at.map((_, i) => (ok(main.c[i]) ? main.c[i] : null))];
  const syms = [mainSym];
  const missing = [];
  for (const o of others) {
    const r = alignTo(at, o.t, o.c);
    if (r.some(ok)) {
      rows.push(r);
      syms.push(o.sym);
    } else missing.push(o.sym);
  }
  const base = commonStart(rows);
  return { rows, syms, base, pct: rebaseAt(rows, base), missing };
}
