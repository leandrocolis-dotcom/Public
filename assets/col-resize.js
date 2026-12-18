// Largura das colunas como no Excel (14/12/2026, pedido do usuário): em TODA tabela do app, arrastar a borda
// direita do título da coluna muda a largura; duplo clique na borda volta a coluna ao automático.
// A borda (puxador .crz-g) fica dentro do <th>, na direita; o resto do título segue ordenando (clique) e trocando a
// ordem das colunas (arrasto, tabelas data-dnd). Larguras salvas em prefs.colW[tabela] = { coluna: px } (nuvem com
// as prefs). Tabela com largura salva passa a layout fixo (texto que não cabe corta com …).
// O HTML das abas é refeito a cada render: puxadores e larguras são reaplicados depois de cada render e por um
// MutationObserver (janela do ativo, tabelas desenhadas depois). Tabela que virou blocos no celular (.tstk) ou
// grade (display ≠ table) fica sem puxador.

import { state, savePrefs } from "./state.js";

export const MIN_W = 32;
export const MAX_W = 900;
const MAX_TABLES = 300;

export const clampW = (w) => Math.round(Math.min(MAX_W, Math.max(MIN_W, Number(w) || MIN_W)));

/** Hash curto e estável de um texto (chave da tabela sem id). */
export function hashStr(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Chave de cada coluna: id da coluna, senão o título; vazio vira "#i" e repetido ganha "~2", "~3". */
export function colKeys(cols) {
  const seen = new Map();
  return cols.map(({ id, label }, i) => {
    const base = id || label || `#${i}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n > 1 ? `${base}~${n}` : base;
  });
}

/** Chave da tabela: data-dnd, senão id, senão contexto (aba) + hash dos títulos. */
export const tableKey = ({ dnd, id, ctx, keys }) =>
  dnd ? `d:${dnd}` : id ? `i:${id}` : `${ctx || "?"}:${hashStr(keys.join("|"))}`;

/** Larguras a usar: salva quando há, senão a medida; null = tabela sem nada salvo (layout automático). */
export function planWidths(keys, saved, measured) {
  if (!keys.some((k) => saved?.[k] > 0)) return null;
  return keys.map((k, i) => (saved?.[k] > 0 ? clampW(saved[k]) : clampW(measured?.[i] ?? MIN_W)));
}

/** Novo mapa com as larguras da tabela trocadas por `cols` ({ coluna: px }); `null` numa coluna = apaga. */
export function withWidths(all, key, cols) {
  const cur = { ...(all?.[key] ?? {}) };
  for (const [k, v] of Object.entries(cols)) {
    if (v == null) delete cur[k];
    else cur[k] = clampW(v);
  }
  const out = { ...(all ?? {}) };
  delete out[key];
  if (Object.keys(cur).length) out[key] = cur; // a mais recente vai para o fim (as velhas saem primeiro)
  const ks = Object.keys(out);
  for (const k of ks.slice(0, Math.max(0, ks.length - MAX_TABLES))) delete out[k];
  return out;
}

// ---------- DOM ----------

const SKIP = "table.tstk, table.nocrz, .crz-off table";

/** Texto do título sem balões "i", setas de ordenação, botões e o próprio puxador. */
function thLabel(th) {
  const c = th.cloneNode(true);
  for (const x of c.querySelectorAll(".it, .pd-i, .tt-arrow, button, svg, .crz-g, .ifr-fmenu"))
    x.remove();
  return c.textContent
    .replace(/[▲▼↑↓⇅▾]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

/** Linha de títulos que manda nas larguras: thead de uma linha só, ou 1ª linha toda de <th>; sem colspan. */
function headerCells(table) {
  const head = table.tHead;
  let row = null;
  if (head) {
    if (head.rows.length !== 1) return null;
    row = head.rows[0];
  } else {
    row = table.rows?.[0];
    if (!row || [...row.cells].some((c) => c.tagName !== "TH")) return null;
  }
  const cells = [...row.cells];
  if (cells.length < 2 || cells.some((c) => c.colSpan > 1)) return null;
  return cells;
}

const visible = (el) => el.getClientRects().length > 0;

function ctxOf(table) {
  if (table.closest("#drawer")) return "drawer";
  if (table.closest("dialog, .modal, [aria-modal='true']")) return "modal";
  return state.prefs?.tab ?? "";
}

function infoOf(table) {
  const cells = headerCells(table);
  if (!cells) return null;
  const keys = colKeys(
    cells.map((c) => ({ id: c.getAttribute("data-col-id"), label: thLabel(c) })),
  );
  const key = tableKey({
    dnd: table.getAttribute("data-dnd"),
    id: table.id,
    ctx: ctxOf(table),
    keys,
  });
  return { cells, keys, key };
}

/** Tira o layout fixo (volta ao automático). */
function unfix(table, cells) {
  if (!table.classList.contains("crz-fix") && !table.style.tableLayout) return;
  table.classList.remove("crz-fix");
  table.style.removeProperty("table-layout");
  table.style.removeProperty("width");
  table.style.removeProperty("min-width");
  for (const c of cells ?? [])
    for (const k of ["width", "min-width", "max-width"]) c.style.removeProperty(k);
  delete table.dataset.crz;
}

/** Largura exata da célula (vence min/max-width das folhas, ex. IFR com máx. de 120 px no título). */
function setW(c, w) {
  c.style.width = c.style.minWidth = c.style.maxWidth = `${w}px`;
}

/** Fixa as larguras dadas (colunas escondidas ficam fora da soma). */
function fix(table, cells, widths) {
  let sum = 0;
  cells.forEach((c, i) => {
    if (!visible(c)) return;
    setW(c, widths[i]);
    sum += widths[i];
  });
  table.classList.add("crz-fix");
  table.style.tableLayout = "fixed";
  table.style.width = `max(${sum}px, 100%)`; // nunca mais estreita que o quadro: a sobra se reparte
  table.style.minWidth = `${sum}px`;
}

const tableOk = (table) => !table.matches(SKIP) && getComputedStyle(table).display === "table";

function grip(doc) {
  const g = doc.createElement("span");
  g.className = "crz-g";
  g.setAttribute("aria-hidden", "true");
  g.setAttribute("data-no-dnd", "");
  g.setAttribute("data-no-swipe", "");
  g.title = "Arraste para mudar a largura · duplo clique volta ao automático";
  return g;
}

/** Puxadores + larguras salvas em uma tabela. */
function sizeTable(table) {
  const info = infoOf(table);
  if (!info) return;
  const { cells, keys, key } = info;
  if (!tableOk(table)) {
    unfix(table, cells);
    for (const c of cells) c.querySelector(":scope > .crz-g")?.remove();
    return;
  }
  for (const c of cells)
    if (!c.lastElementChild?.classList.contains("crz-g")) c.append(grip(table.ownerDocument));
  const saved = state.prefs?.colW?.[key];
  const sig = `${keys.join("|")}=${keys.map((k) => saved?.[k] ?? "").join(",")}`;
  if (!saved || !keys.some((k) => saved[k] > 0)) return unfix(table, cells);
  if (table.dataset.crz === sig && table.style.tableLayout === "fixed") return;
  const partial = keys.some((k) => !(saved[k] > 0));
  unfix(table, cells);
  const measured = partial ? cells.map((c) => c.getBoundingClientRect().width) : [];
  fix(table, cells, planWidths(keys, saved, measured));
  table.dataset.crz = sig;
}

let drag = null; // { table, cells, keys, key, i, x0, widths, moved, pid }

/** Aplica puxadores e larguras em todas as tabelas de `root`. */
export function sizeColumns(root = globalThis.document?.body) {
  if (!root?.querySelectorAll || drag) return;
  for (const t of root.querySelectorAll("table")) sizeTable(t);
}

let calaClique = false;
const iniciados = new WeakSet();

function start(doc, e, g) {
  const th = g.parentElement;
  const table = th?.closest("table");
  const info = table && infoOf(table);
  if (!info) return;
  const i = info.cells.indexOf(th);
  if (i < 0) return;
  e.preventDefault();
  e.stopPropagation();
  // congela a largura de TODAS as colunas como estão agora (só a arrastada muda)
  const widths = info.cells.map((c) => (visible(c) ? clampW(c.getBoundingClientRect().width) : 0));
  fix(table, info.cells, widths);
  drag = { ...info, table, i, x0: e.clientX, widths, moved: false, pid: e.pointerId };
  g.setPointerCapture?.(e.pointerId);
  g.classList.add("on");
  doc.body?.classList.add("crz-active");
}

function moveTo(x) {
  const d = drag;
  const w = clampW(d.widths[d.i] + (x - d.x0));
  if (!d.moved && Math.abs(x - d.x0) < 2) return;
  d.moved = true;
  setW(d.cells[d.i], w);
  const sum = d.widths.reduce((s, v, k) => s + (k === d.i ? w : v), 0);
  d.table.style.width = `max(${sum}px, 100%)`;
  d.table.style.minWidth = `${sum}px`;
  d.cur = w;
}

function end(doc, ok) {
  const d = drag;
  drag = null;
  if (!d) return;
  d.cells[d.i]?.querySelector(":scope > .crz-g")?.classList.remove("on");
  doc.body?.classList.remove("crz-active");
  calaClique = true;
  setTimeout(() => (calaClique = false), 400);
  if (!ok || !d.moved) {
    delete d.table.dataset.crz;
    sizeTable(d.table); // volta ao que estava salvo
    return;
  }
  const cols = {};
  d.keys.forEach((k, j) => {
    const w = j === d.i ? d.cur : d.widths[j];
    if (w > 0) cols[k] = w;
  });
  state.prefs.colW = withWidths(state.prefs.colW, d.key, cols);
  savePrefs();
  sizeTable(d.table);
}

/** Duplo clique na borda: a coluna volta à largura automática (as outras ficam como estão). */
function autoFit(g) {
  const th = g.parentElement;
  const table = th?.closest("table");
  const info = table && infoOf(table);
  if (!info) return;
  const k = info.keys[info.cells.indexOf(th)];
  if (k == null) return;
  state.prefs.colW = withWidths(state.prefs.colW, info.key, { [k]: null });
  savePrefs();
  delete table.dataset.crz;
  sizeTable(table);
}

/** Liga os gestos e a vigia das tabelas (idempotente). */
export function initColResize(doc = globalThis.document) {
  if (!doc || iniciados.has(doc)) return;
  iniciados.add(doc);

  doc.addEventListener(
    "pointerdown",
    (e) => {
      const g = e.target?.closest?.(".crz-g");
      if (!g) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      start(doc, e, g);
    },
    true,
  );
  doc.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || (drag.pid != null && e.pointerId !== drag.pid)) return;
      e.preventDefault();
      moveTo(e.clientX);
    },
    true,
  );
  doc.addEventListener("pointerup", () => end(doc, true), true);
  doc.addEventListener("pointercancel", () => end(doc, false), true);
  doc.addEventListener("keydown", (e) => e.key === "Escape" && drag && end(doc, false), true);
  // o clique que fecha o gesto (ou um toque na borda) não ordena a tabela
  doc.addEventListener(
    "click",
    (e) => {
      if (!calaClique && !e.target?.closest?.(".crz-g")) return;
      calaClique = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  doc.addEventListener(
    "dblclick",
    (e) => {
      const g = e.target?.closest?.(".crz-g");
      if (!g) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      autoFit(g);
    },
    true,
  );

  if (typeof MutationObserver === "undefined" || !doc.body) return;
  let raf = 0;
  const run = () => {
    raf = 0;
    sizeColumns(doc.body);
  };
  const ask = () => {
    if (!raf) raf = requestAnimationFrame(run);
  };
  const now = () => {
    if (!raf) ((raf = 1), queueMicrotask(run)); // antes da pintura: sem quadro com a tabela sem larguras
  };
  new MutationObserver((recs) => {
    for (const r of recs) {
      const t = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (
        t?.closest?.("table") ||
        [...r.addedNodes].some((n) => n.querySelector?.("table") || n.nodeName === "TABLE")
      )
        return now();
    }
  }).observe(doc.body, { childList: true, subtree: true });
  globalThis.addEventListener?.("resize", ask, { passive: true });
}
