// Tabela de dados customizável (aba IFR, 10/12/2026, pedido do usuário): ordenar pelo cabeçalho, arrastar linha
// sobre linha e coluna sobre coluna (gestos em assets/table-dnd.js), mostrar/esconder colunas. Layout por tabela em
// prefs.tblLay[chave] = { order, hide, sort: { key, dir }, rows } (nuvem com as prefs). HTML em texto, refeito a
// cada render; eventos por delegação no document (initGrid, uma vez).
import { esc } from "./format.js";
import { manualOrder, nextSort, orderCols, sortRows } from "./table-dnd.js";
import { hooks, savePrefs, state } from "./state.js";

const open = new Set(); // chaves com o menu "Colunas" aberto

/**
 * Layout efetivo: ordem das colunas móveis (salva + novas logo após a vizinha da ordem padrão), escondidas e ordenação.
 * cols[0] fica fixa (ativo + alça). Coluna com `hide: true` nasce escondida até o usuário mexer.
 */
/** Coluna nova (fora da ordem salva) vai logo depois da que vem antes dela no padrão, não no fim (15/12/2026). */
export function placeNew(movable, order, saved) {
  if (!saved.length) return order;
  const known = new Set(saved);
  const out = order.filter((id) => known.has(id));
  movable.forEach((id, i) => {
    if (known.has(id)) return;
    const prev = movable.slice(0, i).findLast((x) => out.includes(x));
    out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, id);
  });
  return out;
}

export function gridLayout(cols, lay = {}) {
  const movable = cols.slice(1).map((c) => c.id);
  const order = placeNew(movable, orderCols(movable, lay.order ?? []), lay.order ?? []);
  const hide = new Set(lay.hide ?? cols.filter((c) => c.hide).map((c) => c.id));
  const sort = lay.sort?.key ? lay.sort : { key: "manual", dir: "asc" };
  return { order, hide, sort, rows: lay.rows ?? [] };
}

const vers = {}; // versão do layout padrão por tabela (gridHtml/initGrid): layout salvo de outra versão é descartado
/** Layout salvo vale só se é da mesma versão do padrão (dado persistido é contrato: mudou o padrão, sobe a versão). */
export function validLay(lay, ver = 0) {
  return lay && (lay.v ?? 0) === ver ? lay : {};
}
const layOf = (key) => validLay(state.prefs.tblLay?.[key], vers[key] ?? 0);
function saveLay(key, lay) {
  const v = vers[key] ?? 0;
  state.prefs.tblLay = { ...(state.prefs.tblLay ?? {}), [key]: v ? { ...lay, v } : lay };
  savePrefs();
  hooks.render();
}

/** Linhas na ordem da tela: manual (arrastada; novas no fim, na ordem recebida) ou pela coluna escolhida. */
export function gridRows(cols, rows, lay) {
  const col = cols.find((c) => c.id === lay.sort.key && c.val);
  if (!col) {
    const ids = manualOrder(rows.map((r) => r.id), lay.rows); // prettier-ignore
    const by = new Map(rows.map((r) => [r.id, r]));
    return ids.map((id) => by.get(id));
  }
  return sortRows(rows, col.val, lay.sort.dir);
}

const arrow = (lay, id) => (lay.sort.key === id ? (lay.sort.dir === "asc" ? " ▲" : " ▼") : "");

/**
 * HTML da tabela + barra "Colunas". cols = [{ id, th, tip?, val?(r), td(r), cls?, hide? }] (a 1ª é fixa);
 * rows = [{ id, ... }]. `tools` = HTML extra à esquerda da barra (filtros da tela).
 */
export function gridHtml({
  key,
  cols,
  rows,
  tools = "",
  empty = "Nada para mostrar.",
  cap = "",
  thExtra = null,
  after = "",
  ver = 0,
}) {
  vers[key] = ver;
  // prettier-ignore
  const lay = gridLayout(cols, layOf(key));
  const byId = new Map(cols.map((c) => [c.id, c]));
  const shown = [cols[0], ...lay.order.filter((id) => !lay.hide.has(id)).map((id) => byId.get(id))];
  const list = gridRows(cols, rows, lay);
  const th = (c, i) => {
    const sort = c.val ? ` data-dg-sort="${esc(c.id)}" aria-sort="${lay.sort.key === c.id ? (lay.sort.dir === "asc" ? "ascending" : "descending") : "none"}"` : ""; // prettier-ignore
    return `<th class="${c.num ? "num" : ""}${i === 0 ? " dg-fix" : ""}"${i ? ` data-col-id="${esc(c.id)}"` : ""}${sort}${c.tip ? ` title="${esc(c.tip)}"` : ""}>${c.th}${arrow(lay, c.id)}${thExtra?.(c.id) ?? ""}</th>`; // prettier-ignore
  };
  const tr = (r) =>
    `<tr data-row-id="${esc(r.id)}"${r.tone ? ` class="${r.tone}"` : ""}>${shown.map((c, i) => `<td class="${[c.num ? "num" : "", i === 0 ? "dg-fix" : "", c.cls?.(r) ?? ""].filter(Boolean).join(" ")}">${i === 0 ? '<span class="dnd-grip" data-dnd-row aria-label="Arrastar linha" title="Arraste para mudar a ordem">⋮⋮</span>' : ""}${c.td(r)}</td>`).join("")}</tr>`; // prettier-ignore
  const n = lay.order.length - [...lay.hide].filter((id) => lay.order.includes(id)).length;
  const menu = open.has(key)
    ? `<div class="dg-menu" role="group" aria-label="Colunas visíveis">${lay.order.map((id) => `<label><input type="checkbox" data-dg-hide="${esc(key)}" value="${esc(id)}"${lay.hide.has(id) ? "" : " checked"}> ${byId.get(id).th}</label>`).join("")}<button class="btn small ghost" data-dg-reset="${esc(key)}">Voltar ao padrão</button><small class="dim">Arraste o cabeçalho para mudar a ordem; arraste ⋮⋮ para mover a linha.</small></div>` // prettier-ignore
    : "";
  const ord = lay.sort.key === "manual" ? (lay.rows.length ? "ordem arrastada" : "ordem padrão") : `por ${byId.get(lay.sort.key)?.th ?? lay.sort.key}`; // prettier-ignore
  return `<div class="dg-bar">${tools}<span class="dg-ord dim">${esc(ord.replace(/<[^>]+>/g, ""))}</span>${lay.rows.length || lay.sort.key !== "manual" ? `<button class="btn small ghost" data-dg-unsort="${esc(key)}" title="Volta à ordem padrão (prioridade)">↺</button>` : ""}<button class="btn small${open.has(key) ? " on" : ""}" data-dg-cols="${esc(key)}" aria-expanded="${open.has(key)}">⚙ Colunas (${n} de ${lay.order.length})</button></div>${menu}${after}
  <div class="dg-scroll" data-no-swipe><table class="dg nostk" data-dnd="${esc(key)}">${cap ? `<caption class="dim">${cap}</caption>` : ""}<thead><tr>${shown.map(th).join("")}</tr></thead>
  <tbody>${list.length ? list.map(tr).join("") : `<tr><td colspan="${shown.length}" class="dim">${esc(empty)}</td></tr>`}</tbody></table></div>`; // prettier-ignore
}

/** Nova ordem completa das colunas: as visíveis na ordem arrastada, as escondidas no mesmo lugar de antes. */
export function mergeColOrder(full, hidden, visibleOrder) {
  const q = [...visibleOrder];
  return full.map((id) => (hidden.has(id) ? id : (q.shift() ?? id)));
}

let bound = false;
/** Eventos (uma vez): ordenar, colunas, voltar ao padrão e o soltar do arrasto (evento "tabledrop"). */
export function initGrid(cols, ver = {}) {
  Object.assign(vers, ver);
  // cols: { chave: lista de colunas } para conhecer a ordem completa ao soltar uma coluna
  initGrid.cols = { ...(initGrid.cols ?? {}), ...cols };
  if (bound || typeof document === "undefined") return;
  bound = true;
  document.addEventListener("click", (e) => {
    const s = e.target.closest?.("th[data-dg-sort]");
    if (s && !e.target.closest("[data-no-sort]")) {
      const key = s.closest("table")?.dataset.dnd;
      const lay = layOf(key);
      return saveLay(key, { ...lay, sort: nextSort(lay.sort?.key === "manual" ? null : lay.sort, s.dataset.dgSort) }); // prettier-ignore
    }
    const b = e.target.closest?.("[data-dg-cols],[data-dg-reset],[data-dg-unsort]");
    if (!b) return;
    if (b.dataset.dgCols) {
      const k = b.dataset.dgCols;
      open.has(k) ? open.delete(k) : open.add(k);
      return hooks.render();
    }
    if (b.dataset.dgReset) return saveLay(b.dataset.dgReset, {});
    const k = b.dataset.dgUnsort;
    saveLay(k, { ...layOf(k), sort: null, rows: [] });
  });
  document.addEventListener("change", (e) => {
    const c = e.target.closest?.("input[data-dg-hide]");
    if (!c) return;
    const key = c.dataset.dgHide;
    const lay = gridLayout(initGrid.cols[key] ?? [], layOf(key));
    c.checked ? lay.hide.delete(c.value) : lay.hide.add(c.value);
    saveLay(key, { ...layOf(key), hide: [...lay.hide] });
  });
  document.addEventListener("tabledrop", (e) => {
    const { table: key, kind, order } = e.detail ?? {};
    const cols = initGrid.cols[key];
    if (!cols || !Array.isArray(order)) return;
    const saved = layOf(key);
    if (kind === "row") return saveLay(key, { ...saved, rows: order, sort: null });
    const lay = gridLayout(cols, saved);
    saveLay(key, { ...saved, order: mergeColOrder(lay.order, lay.hide, order) });
  });
}
