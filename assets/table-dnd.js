// Tabela customizável (10/12/2026, pedido do usuário: leitura rápida no computador e no celular): ordenar por
// coluna, arrastar uma LINHA sobre outra para mudar a ordem, arrastar uma COLUNA sobre outra e mostrar/esconder
// colunas. Contas puras (ordem salva, mover, ordenar, ciclo do clique) + gestos por delegação no `document`,
// porque o HTML da tabela é refeito a cada render (nada de ouvinte por elemento).
// Marcação: <table data-dnd="CHAVE">; linha <tr data-row-id="ID"> com a alça <span class="dnd-grip"
// data-dnd-row>⋮⋮</span> (linha só arrasta pela alça); coluna <th data-col-id="ID"> (o th inteiro).
// Mouse: arrasta depois de mover ≥ 6 px. Toque/caneta: segurar ~350 ms sem mover mais de 8 px (não briga com a
// rolagem nem com o toque curto que ordena). Ao soltar num alvo: evento "tabledrop" no documento com
// { table, kind: "row" | "col", from, to, after, order }; quem salva a ordem e redesenha é o app.

const MOUSE_PX = 6;
const HOLD_MS = 350;
const HOLD_PX = 8;

/** Ids de `all` na ordem de `saved`; ids salvos que sumiram são ignorados e os novos entram no fim. */
export function orderCols(all, saved) {
  const have = new Set(all ?? []);
  const seen = new Set();
  const out = [];
  for (const id of [...(saved ?? []), ...(all ?? [])])
    if (have.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  return out;
}

/** Linhas na ordem manual salva; as novas no fim (mesma regra das colunas). */
export const manualOrder = (ids, saved) => orderCols(ids, saved);

/** Nova lista com `fromId` antes (ou depois, se `after`) de `toId`; ids iguais ou ausentes = cópia igual. */
export function moveItem(list, fromId, toId, after = false) {
  const out = [...(list ?? [])];
  if (fromId === toId || !out.includes(fromId) || !out.includes(toId)) return out;
  const rest = out.filter((x) => x !== fromId);
  const i = rest.indexOf(toId);
  rest.splice(after ? i + 1 : i, 0, fromId);
  return rest;
}

const vazio = (v) => v == null || (typeof v === "number" && Number.isNaN(v));

/** Cópia ordenada e estável; sem valor (null/undefined/NaN) sempre no fim; textos em pt-BR. */
export function sortRows(rows, getVal, dir = "desc") {
  const s = dir === "asc" ? 1 : -1;
  return (rows ?? [])
    .map((row, i) => ({ row, i, v: getVal(row) }))
    .sort((a, b) => {
      const na = vazio(a.v);
      const nb = vazio(b.v);
      if (na || nb) return na && nb ? a.i - b.i : na ? 1 : -1;
      const c =
        typeof a.v === "number" && typeof b.v === "number"
          ? a.v - b.v
          : String(a.v).localeCompare(String(b.v), "pt-BR", { numeric: true });
      return c ? c * s : a.i - b.i;
    })
    .map((x) => x.row);
}

/** Clique no cabeçalho: outra coluna → maior primeiro; de novo → menor primeiro; de novo → ordem manual. */
export function nextSort(cur, key) {
  if (!cur || cur.key !== key) return { key, dir: "desc" };
  if (cur.dir === "desc") return { key, dir: "asc" };
  return { key: "manual", dir: "asc" };
}

// ---------- gestos ----------

const BLOCK = "input, button, select, textarea, a, [data-no-dnd]";
const ROW = "tr[data-row-id]";
const COL = "th[data-col-id]";
const iniciados = new WeakSet();
let drag = null; // { kind, key, id, table, src, x0, y0, touch, on, timer, tgt, after, marked, ghost }
let calaClique = false;

/** Arrasto em andamento (o app não redesenha no meio do gesto). */
export const dndBusy = () => Boolean(drag?.on);

const idOf = (el, kind) => el?.getAttribute(kind === "row" ? "data-row-id" : "data-col-id");
const sel = (kind) => (kind === "row" ? ROW : COL);
const mesma = (el, table) => el?.closest("table[data-dnd]") === table;
const indice = (cell) => [...(cell?.parentElement?.children ?? [])].indexOf(cell);

/** Elementos da tabela do tipo pedido, sem os de tabelas aninhadas. */
const itens = (table, kind) =>
  [...table.querySelectorAll(sel(kind))].filter((e) => mesma(e, table));

/** Células da coluna de índice `i` em todas as linhas da tabela. */
const colunaCells = (table, i) =>
  [...table.querySelectorAll("tr")]
    .filter((tr) => mesma(tr, table))
    .map((tr) => tr.children?.[i])
    .filter(Boolean);

/** O render pode ter trocado o DOM: acha de novo a tabela e a origem pelos ids. */
function reacha(doc) {
  const d = drag;
  if (d.table.isConnected !== false && d.src.isConnected !== false) return true;
  const table = [...doc.querySelectorAll("table[data-dnd]")].find(
    (t) => t.getAttribute("data-dnd") === d.key,
  );
  const src = table && itens(table, d.kind).find((e) => idOf(e, d.kind) === d.id);
  if (!src) return false;
  Object.assign(d, { table, src });
  return true;
}

function limpaMarcas() {
  for (const [el, c] of drag?.marked ?? []) el.classList.remove(c);
  if (drag) drag.marked = [];
}

const marca = (el, c) => {
  el.classList.add(c);
  drag.marked.push([el, c]);
};

function comeca(doc) {
  if (!drag || drag.on) return;
  if (!reacha(doc)) return fim(doc, false);
  drag.on = true;
  drag.marked = [];
  drag.src.classList.add("dnd-dragging");
  if (drag.kind === "col")
    for (const c of colunaCells(drag.table, indice(drag.src)))
      if (c !== drag.src) c.classList.add("dnd-dragging");
  doc.body?.classList.add("dnd-active");
  doc.getSelection?.()?.removeAllRanges?.();
  if (drag.touch) globalThis.navigator?.vibrate?.(10);
  if (typeof doc.createElement === "function") {
    const g = doc.createElement("div");
    g.className = "dnd-ghost";
    g.setAttribute("aria-hidden", "true");
    g.textContent =
      drag.kind === "col"
        ? drag.src.textContent?.trim() || drag.id
        : drag.src.getAttribute("data-dnd-label") || drag.id;
    doc.body?.append(g);
    drag.ghost = g;
  }
}

/** Alvo sob o ponteiro: linha (metade de cima/baixo) ou coluna (esquerda/direita) da MESMA tabela. */
function alvo(doc, x, y) {
  const d = drag;
  const el = doc.elementFromPoint?.(x, y);
  let tgt = el?.closest(sel(d.kind));
  if (!tgt && d.kind === "col") {
    // sobre uma célula do corpo: vale o cabeçalho da mesma coluna
    const cell = el?.closest("td, th");
    if (mesma(cell, d.table)) {
      const th = d.src.parentElement?.children?.[indice(cell)];
      if (th?.getAttribute("data-col-id") != null) tgt = th;
    }
  }
  if (!tgt || tgt === d.src || !mesma(tgt, d.table)) return null;
  const r = tgt.getBoundingClientRect();
  const after = d.kind === "row" ? y > r.top + r.height / 2 : x > r.left + r.width / 2;
  return { tgt, after };
}

function move(doc, x, y) {
  const d = drag;
  if (d.ghost) d.ghost.style.transform = `translate(${x + 14}px, ${y + 14}px)`;
  const a = alvo(doc, x, y);
  if (a?.tgt === d.tgt && a?.after === d.after) return;
  limpaMarcas();
  d.tgt = a?.tgt ?? null;
  d.after = a?.after ?? false;
  if (!a) return;
  const c = a.after ? "dnd-after" : "dnd-before";
  if (d.kind === "row") marca(a.tgt, c);
  else for (const cell of colunaCells(d.table, indice(a.tgt))) marca(cell, c);
}

/** Encerra o gesto; `solta` = soltou sobre um alvo (dispara o evento). */
function fim(doc, solta) {
  const d = drag;
  if (!d) return;
  clearTimeout(d.timer);
  drag = null;
  if (!d.on) return;
  for (const [el, c] of d.marked ?? []) el.classList.remove(c);
  d.src.classList.remove("dnd-dragging");
  if (d.kind === "col")
    for (const c of colunaCells(d.table, indice(d.src))) c.classList.remove("dnd-dragging");
  doc.body?.classList.remove("dnd-active");
  d.ghost?.remove?.();
  // depois de um arrasto, o clique que vem a seguir não ordena nem abre a linha
  calaClique = true;
  setTimeout(() => (calaClique = false), 400);
  if (!solta || !d.tgt || d.table.isConnected === false) return;
  const to = idOf(d.tgt, d.kind);
  const ids = itens(d.table, d.kind).map((e) => idOf(e, d.kind));
  const order = moveItem(ids, d.id, to, d.after);
  doc.dispatchEvent(
    new CustomEvent("tabledrop", {
      detail: { table: d.key, kind: d.kind, from: d.id, to, after: d.after, order },
    }),
  );
}

/** Liga os gestos no documento (idempotente). */
export function initTableDnd(doc = globalThis.document) {
  if (!doc || iniciados.has(doc)) return;
  iniciados.add(doc);

  doc.addEventListener(
    "pointerdown",
    (e) => {
      if (drag) fim(doc, false);
      const touch = e.pointerType === "touch" || e.pointerType === "pen";
      if (!touch && e.button !== 0) return;
      const t = e.target;
      if (!t?.closest) return;
      const grip = t.closest("[data-dnd-row]");
      if (!grip && t.closest(BLOCK)) return;
      const kind = grip ? "row" : t.closest(COL) ? "col" : null;
      const src = kind && (grip ? grip.closest(ROW) : t.closest(COL));
      const table = src?.closest("table[data-dnd]");
      if (!table) return;
      drag = {
        kind,
        key: table.getAttribute("data-dnd"),
        id: idOf(src, kind),
        table,
        src,
        x0: e.clientX,
        y0: e.clientY,
        x: e.clientX,
        y: e.clientY,
        touch,
        pid: e.pointerId,
        on: false,
        marked: [],
      };
      if (touch)
        drag.timer = setTimeout(() => {
          if (!drag || drag.on) return;
          comeca(doc);
          if (drag?.on) move(doc, drag.x, drag.y);
        }, HOLD_MS);
    },
    true,
  );

  doc.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || (drag.pid != null && e.pointerId != null && e.pointerId !== drag.pid)) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!drag.on) {
        const dist = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0);
        if (drag.touch) {
          if (dist > HOLD_PX) fim(doc, false); // mexeu antes do tempo: é rolagem, não arrasto
          return;
        }
        if (dist < MOUSE_PX) return;
        comeca(doc);
        if (!drag?.on) return;
      }
      e.preventDefault?.();
      move(doc, e.clientX, e.clientY);
    },
    true,
  );

  doc.addEventListener("pointerup", () => fim(doc, true), true);
  doc.addEventListener("pointercancel", () => fim(doc, false), true);
  doc.addEventListener("keydown", (e) => e.key === "Escape" && drag && fim(doc, false), true);

  // durante o arrasto por toque a página não rola; segurando, o sistema não abre o menu do toque longo
  doc.addEventListener("touchmove", (e) => drag?.on && e.preventDefault(), { passive: false });
  doc.addEventListener("contextmenu", (e) => drag?.touch && e.preventDefault(), true);

  doc.addEventListener(
    "click",
    (e) => {
      if (!calaClique) return;
      calaClique = false;
      e.preventDefault();
      e.stopImmediatePropagation?.();
      e.stopPropagation();
    },
    true,
  );
}
