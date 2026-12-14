// Tabelas largas no celular (10/12/2026, pedido do usuário: nada de tela distorcida ou rolando de lado).
// Tabela de dados dentro de um contêiner com rolagem lateral que não cabe na largura do celular vira
// blocos: cada linha um cartão, o 1º campo como título e os demais com o nome da coluna ao lado.
// Vale em qualquer largura (tablet, janela estreita); tabela que cabe segue igual.

const WRAP = ".tw, .table-wrap, .tbl-scroll, .tbl-wrap";
const SKIP = ".pf-t, .desk-tbl, .al-table, .al-lad-t, .nostk, .tt-cal";

/** Nomes das colunas a partir das linhas do cabeçalho, abrindo `colspan` (a última linha manda). */
export function headerLabels(rows) {
  const out = [];
  for (const row of rows) {
    let i = 0;
    for (const { text, span } of row) {
      for (let k = 0; k < Math.max(1, span || 1); k++) {
        if (text || !out[i]) out[i] = text;
        i++;
      }
    }
  }
  return out.map((t) => t ?? "");
}

/** Texto do cabeçalho sem o "i" das explicações nem setas de ordenação. */
function thText(th) {
  const c = th.cloneNode(true);
  for (const x of c.querySelectorAll(".it, .pd-i, .tt-arrow, button, svg")) x.remove();
  return c.textContent
    .replace(/[▲▼↑↓⇅]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function labelTable(table) {
  const head = table.tHead;
  if (!head) return false;
  const labels = headerLabels(
    [...head.rows].map((r) => [...r.cells].map((th) => ({ text: thText(th), span: th.colSpan }))),
  );
  for (const tb of [...table.tBodies, table.tFoot].filter(Boolean)) {
    for (const tr of tb.rows) {
      let i = 0;
      for (const td of tr.cells) {
        const l = td.colSpan > 1 ? "" : labels[i];
        if (l && td.dataset.l !== l) td.dataset.l = l;
        if (td.colSpan > 1) td.classList.add("tstk-full");
        i += td.colSpan || 1;
      }
    }
  }
  return true;
}

/** Marca as tabelas largas de `root` para virarem blocos no celular. */
export function stackTables(root) {
  if (!root || typeof window === "undefined") return;
  const w = window.innerWidth;
  for (const table of root.querySelectorAll("table")) {
    const wrap = table.closest(WRAP);
    if (!wrap || table.matches(SKIP)) continue;
    // largura escolhida pelo usuário (col-resize.js) no computador: rola de lado, não vira blocos
    if (w > 700 && table.classList.contains("crz-fix")) {
      table.classList.remove("tstk");
      continue;
    }
    if (table.classList.contains("tstk") && +table.dataset.tstkW !== w) {
      table.classList.remove("tstk"); // a janela mudou de largura: mede de novo sem os blocos
    }
    if (table.classList.contains("tstk")) {
      labelTable(table); // linhas novas (filtro, ordenação, atualização) ganham o nome da coluna
      continue;
    }
    if (table.scrollWidth <= wrap.clientWidth + 2) continue;
    if (labelTable(table)) {
      table.classList.add("tstk");
      table.dataset.tstkW = String(w);
      sortPicker(table);
    }
  }
}

/** Tabela ordenável em blocos perde o cabeçalho: um seletor "Ordenar por" faz o mesmo que tocar no título. */
function sortPicker(table) {
  if (!("sortable" in table.dataset)) return;
  const wrap = table.closest(WRAP);
  if (wrap.previousElementSibling?.classList?.contains("tstk-sort")) return;
  const ths = [...(table.tHead?.rows[table.tHead.rows.length - 1]?.cells ?? [])];
  const opts = ths
    .map((th, i) => ({ i, t: thText(th) }))
    .filter((o) => o.t)
    .map((o) => `<option value="${o.i}">${o.t.replace(/</g, "&lt;")}</option>`)
    .join("");
  if (!opts) return;
  wrap.insertAdjacentHTML(
    "beforebegin",
    `<label class="tstk-sort">Ordenar por <select aria-label="Ordenar tabela"><option value="">—</option>${opts}</select></label>`,
  );
  const sel = wrap.previousElementSibling.querySelector("select");
  sel.addEventListener("change", () => {
    const th = ths[+sel.value];
    if (sel.value !== "" && th) th.click(); // tocar de novo inverte a ordem, como no título
  });
}

let obs = null;
let raf = 0;
/** Refaz a marcação quando a tela muda de tamanho ou a aba redesenha uma tabela depois do render. */
export function initTableStack() {
  if (obs || typeof window === "undefined") return;
  const view = document.getElementById("view");
  if (!view) return;
  const run = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => stackTables(view));
  };
  // mudança no DOM: refaz antes da pintura (rAF deixava a tabela aparecer sem os blocos por um quadro = tremia)
  obs = new MutationObserver(() => queueMicrotask(() => stackTables(view)));
  obs.observe(view, { childList: true, subtree: true });
  window.addEventListener("resize", run, { passive: true });
}
