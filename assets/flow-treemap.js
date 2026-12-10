// Mapa de calor (treemap) da aba Fluxo: cores, tamanho das peças, busca e desenho. Extraído de flow-view.js.
import { squarify, OFF_UNI } from "./flow-engine.js";
import { esc, num, signed } from "./format.js";
import { cssVar, hexToRgb, readableOn } from "./theme.js";

export const Z_CLIP = 2.5;

// ───────────── cores: divergente (vende/compra do tema) com neutro do tema; o valor com sinal vai no bloco ─────────────
export function zColor(z) {
  const t = Math.min(Math.abs(z) / Z_CLIP, 1) ** 0.85;
  const neu = hexToRgb(cssVar("--tile-neutral"));
  const end = hexToRgb(cssVar(z >= 0 ? "--buy" : "--sell"));
  const c = neu.map((n, i) => Math.round(n + (end[i] - n) * t));
  return { bg: `rgb(${c.join(",")})`, fg: readableOn(c, "#000000", "#ffffff") };
}
export const fmtVal = (r) =>
  r.unit === "bps"
    ? `${signed(r.value, 0)} bps`
    : `${signed(r.value, r.unit === "%" && Math.abs(r.value) < 100 ? 1 : 0)}%`; // 1 casa até 100%: igual aos botões de janela do painel

export const uniOf = (ctx) => ctx.uni ?? OFF_UNI;

/** Elemento do bloco, só se o bloco estiver aberto: bloco recolhido não é desenhado (menos DOM e CPU). */
export function shown(id) {
  const el = document.getElementById(id);
  return el && !el.closest("details:not([open])") ? el : null;
}

function tileSize(r, mode, fallback) {
  if (mode === "eq") return 1;
  return r.liq ? Math.max(0.6, Math.log10(r.liq) - 5) : fallback;
}

let find = "";
/** Texto da busca do mapa (o campo é redesenhado com ele). */
export const flowFind = () => find;
const prevBoxes = {}; // por universo: posição/cor de cada bloco no desenho anterior (para animar a transição)

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Texto do bloco com fonte proporcional ao tamanho: blocos grandes leem de longe, pequenos mostram só o código. */
function tileBody(r, w, h, hot) {
  const lab = r.label;
  const fs = Math.max(9, Math.min(20, h * 0.3, (w - 6) / (Math.max(lab.length, 3) * 0.62)));
  if (fs < 9.5 && (w < 22 || h < 12)) return { fs, html: "" };
  const val = fmtVal(r);
  const vfs = Math.max(9, fs * 0.82);
  const showVal = h > fs + vfs + 6 && w > val.length * vfs * 0.58 + 4;
  const showHot = hot && h > fs + vfs * 2 + 10;
  return {
    fs,
    html: `<b>${esc(lab)}</b>${showVal ? `<span>${val}</span>` : ""}${showHot ? `<i>◆ ${num(r.relVol, 1)}x</i>` : ""}`,
  };
}

function matches(r, q) {
  return (
    r.sym.toLowerCase().includes(q) ||
    r.label.toLowerCase().includes(q) ||
    (r.name ?? "").toLowerCase().includes(q)
  );
}

/** Apaga o que não bate com a busca / com "só fortes" (sem redesenhar). */
function applyTreemapFocus(ctx) {
  const el = document.getElementById("treemap");
  if (!el) return;
  const q = find.trim().toLowerCase();
  const strong = !!ctx.prefs.flowStrong;
  let hits = 0;
  for (const t of el.querySelectorAll(".tile")) {
    const r = ctx.rowsBySym?.[t.dataset.sym];
    if (!r) continue;
    const hit = q ? matches(r, q) : true;
    const dim = (q && !hit) || (strong && Math.abs(r.z) < 1);
    t.classList.toggle("dim", dim);
    t.classList.toggle("found", !!q && hit);
    if (q && hit) hits++;
  }
  el.classList.toggle("searching", !!q);
  const f = document.getElementById("flowFind");
  if (f) f.classList.toggle("nohit", !!q && hits === 0);
}

export function drawTreemap(ctx, rows) {
  const el = shown("treemap");
  if (!el) return;
  const U = uniOf(ctx);
  const prevBox = prevBoxes[U.id] ?? new Map();
  const W = el.clientWidth;
  // No celular, com todos os grupos, cada grupo vira uma faixa própria (empilhadas): 274 blocos num só retângulo de 390px ficam ilegíveis.
  const stacked = W < 640 && ctx.prefs.flowGroup === "all";
  let H = W < 640 ? 980 : Math.max(560, Math.min(900, Math.round(W * 0.62)));
  const sized = rows.filter((r) => r.liq).map((r) => Math.max(0.6, Math.log10(r.liq) - 5));
  const fallback = sized.length
    ? sized.sort((a, b) => a - b)[Math.floor(sized.length / 2)] * 0.8
    : 1;
  const byGroup = {};
  for (const r of rows)
    (byGroup[r.group] ??= []).push({ ...r, size: tileSize(r, ctx.prefs.flowSize, fallback) });
  const gItems = U.groups
    .filter((g) => byGroup[g.id])
    .map((g) => ({
      g,
      members: byGroup[g.id],
      size: byGroup[g.id].reduce((a, b) => a + b.size, 0),
    }));
  const GAP = 2;
  // altura reservada ao título do grupo = altura real do .tm-head (temas Cofre: alvo de 28 px), senão o título cobre os nomes
  const HEAD =
    typeof document !== "undefined" &&
    /^(cofre|marfim|onix|safira)$/.test(document.documentElement.dataset.theme ?? "")
      ? 28
      : 18;
  const zoomed = ctx.prefs.flowGroup !== "all";
  let html = "";
  const boxes = new Map();
  let layout;
  if (stacked) {
    let y = 0;
    const perRow = Math.max(3, Math.floor(W / 92));
    layout = gItems.map((item) => {
      const h = HEAD + 6 + Math.ceil(item.members.length / perRow) * 54;
      const r = { item, x: 0, y, w: W, h };
      y += h;
      return r;
    });
    H = y;
  } else layout = squarify(gItems, { x: 0, y: 0, w: W, h: H });
  el.style.height = `${H}px`;
  for (const gr of layout) {
    const { g, members } = gr.item;
    const showHead = gr.h > 44 && gr.w > 60;
    const gw = gr.w - GAP;
    const gh = gr.h - GAP;
    html += `<div class="tm-group" style="left:${gr.x}px;top:${gr.y}px;width:${gw}px;height:${gh}px">${showHead ? `<button class="tm-head${gw < 240 ? " tm-narrow" : ""}" data-group="${g.id}" title="${zoomed ? "Voltar a todos os grupos" : `Ampliar ${esc(g.label)}`}"><i class="tm-l">${esc(g.label)}</i> <span>${members.length}</span></button>` : ""}</div>`;
    const inner = {
      x: gr.x + 1,
      y: gr.y + (showHead ? HEAD : 1),
      w: gr.w - GAP - 2,
      h: gr.h - GAP - (showHead ? HEAD : 1) - 1,
    };
    for (const t of squarify(members, inner)) {
      const r = t.item;
      const { bg, fg } = zColor(r.z);
      const w = Math.max(0, t.w - GAP);
      const h = Math.max(0, t.h - GAP);
      const late = ctx.late?.has(r.sym);
      const hot = r.relVol >= 1.5;
      const { fs, html: body } = tileBody(r, w, h, hot);
      boxes.set(r.sym, { x: t.x, y: t.y, w, h, bg });
      html += `<div class="tile ${late ? "late" : ""} ${hot ? "hot" : ""}" data-sym="${esc(r.sym)}" tabindex="0" style="left:${t.x}px;top:${t.y}px;width:${w}px;height:${h}px;background:${bg};color:${fg};--tfs:${fs.toFixed(1)}px" aria-label="${esc(r.name)} ${fmtVal(r)}">${body}</div>`;
    }
  }
  el.innerHTML = html;
  // FLIP: cada bloco nasce onde estava no desenho anterior e desliza até a nova posição/cor.
  if (prevBox.size && !reducedMotion()) {
    const moved = [];
    for (const t of el.querySelectorAll(".tile")) {
      const a = prevBox.get(t.dataset.sym);
      const b = boxes.get(t.dataset.sym);
      if (!a || !b) {
        t.classList.add("pop");
        continue;
      }
      if (a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.bg === b.bg) continue;
      t.style.transition = "none";
      t.style.transform = `translate(${a.x - b.x}px,${a.y - b.y}px) scale(${b.w ? a.w / b.w : 1},${b.h ? a.h / b.h : 1})`;
      t.style.transformOrigin = "0 0";
      t.style.background = a.bg;
      moved.push([t, b.bg]);
    }
    if (moved.length) {
      void el.offsetWidth;
      requestAnimationFrame(() => {
        for (const [t, bg] of moved) {
          t.style.transition = "";
          t.style.transform = "";
          t.style.background = bg;
        }
      });
    }
  }
  prevBoxes[U.id] = boxes;
  applyTreemapFocus(ctx);
  const f = document.getElementById("flowFind");
  if (f)
    f.oninput = () => {
      find = f.value;
      applyTreemapFocus(ctx);
    };
}
