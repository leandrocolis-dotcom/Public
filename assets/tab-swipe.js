// Deslizar o dedo para o lado troca de aba (portado do VetorX, src/components/tab-swipe.tsx, 08/12/2026).
// Só entre as SEÇÕES do dock (Início → Mercados → Carteira → Gatilhos); sub-abas só pelo toque no botão
// (pedido do usuário, 08/12/2026). Cada seção abre na última sub-aba visitada, como o botão do dock. A tela
// segue o dedo, o nome da vizinha aparece na borda e, ao soltar além de 28% da largura (ou com um gesto
// rápido), a seção nova entra pelo lado oposto. Só no toque; não dispara de campos, controles,
// tabelas/gráficos com rolagem ou arrasto próprio (touch-action none/pan-y, como o pêndulo da Início), janela
// do ativo aberta, das bordas da tela (gesto de voltar do sistema) nem de [data-no-swipe].
import { visibleTabs } from "./state.js";

export const EDGE_GUARD = 18;
export const LOCK_PX = 10;
export const COMMIT_RATIO = 0.28;
export const COMMIT_VELOCITY = 0.45; // px/ms

/** Faixa das seções: [{ id: sub-aba que abre, label, tabs }], com o mesmo destino do botão do dock. */
export function swipeStrip(groups, current, prefs = {}) {
  return groups.map((g) => {
    const vis = visibleTabs(g.tabs);
    const last = prefs.groupLast?.[g.id];
    const id = g.tabs.includes(current) ? current : vis.includes(last) ? last : vis[0];
    return { id, label: g.label, tabs: g.tabs };
  });
}

/** Seção vizinha no sentido do arrasto: dedo para a esquerda (dx < 0) = próxima; para a direita = anterior. */
export function swipeNeighbor(strip, current, dx) {
  const i = strip.findIndex((t) => t.tabs.includes(current));
  if (i < 0 || !dx) return null;
  const dir = dx < 0 ? "next" : "prev";
  const t = strip[i + (dir === "next" ? 1 : -1)];
  return t ? { ...t, dir } : null;
}

/** Soltou: troca se passou do limite ou se foi um gesto rápido no mesmo sentido (até 600 ms). */
export function swipeCommits({ dx, velocity, elapsed, width }) {
  const far = Math.abs(dx) > width * COMMIT_RATIO;
  const quick =
    Math.abs(velocity) > COMMIT_VELOCITY &&
    Math.abs(dx) > 40 &&
    Math.sign(velocity) === Math.sign(dx) &&
    elapsed < 600;
  return far || quick;
}

const BLOCK =
  'input, textarea, select, button.subtab, [contenteditable="true"], [role="slider"], [data-no-swipe], canvas, dialog, [aria-modal="true"], .toast, #pendFloat, #drawer';

/** Algum ancestral rola de lado ou cuida do próprio arrasto horizontal. */
function ownsSideways(start) {
  for (let el = start; el && el !== document.body; el = el.parentElement) {
    const cs = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(cs.overflowX)) return true;
    if (/^(none|pan-y)/.test(cs.touchAction)) return true;
  }
  return false;
}

/** Gráfico em tela cheia (`html.ap-full-on`, assets/chart-full.js): o gesto fica só no gráfico até fechar. */
export const chartFullOpen = (doc = globalThis.document) =>
  Boolean(doc?.documentElement?.classList?.contains("ap-full-on"));

const modalOpen = () =>
  chartFullOpen() ||
  Boolean(document.querySelector('[aria-modal="true"]:not([hidden]), dialog[open]')) ||
  (document.getElementById("drawer") && !document.getElementById("drawer").hidden);

/**
 * Liga o gesto. strip(): faixa atual; current(): aba aberta; go(id): abre a aba (o app desenha).
 * Devolve a função que desliga.
 */
export function initTabSwipe({ strip, current, go }) {
  if (typeof window === "undefined" || !matchMedia("(pointer: coarse)").matches) return () => {};
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const peek = document.createElement("div");
  peek.className = "tab-peek";
  peek.setAttribute("aria-hidden", "true");
  document.body.append(peek);

  let startX = 0;
  let startY = 0;
  let startT = 0;
  let lastX = 0;
  let lastT = 0;
  let velocity = 0;
  let axis = null;
  let tracking = false;
  let view = null;
  let list = [];
  let neighbor = null;

  function setOffset(dx) {
    const width = innerWidth;
    if (view) view.style.transform = dx ? `translate3d(${dx}px,0,0)` : "";
    const p = Math.min(1, Math.abs(dx) / (width * COMMIT_RATIO));
    peek.style.opacity = String(neighbor ? p : 0);
    peek.style.setProperty("--peek-p", String(neighbor ? p : 0));
    peek.toggleAttribute("data-ready", p >= 1);
  }

  function release() {
    const v = view;
    if (v && !reduced()) {
      v.style.transition = "transform 320ms cubic-bezier(.2,.8,.2,1)";
      v.addEventListener("transitionend", () => (v.style.transition = ""), { once: true });
    }
    root.removeAttribute("data-swiping");
    neighbor = null;
    setOffset(0);
  }

  function onStart(e) {
    tracking = false;
    if (e.touches.length !== 1 || modalOpen()) return;
    const t = e.touches[0];
    if (t.clientX < EDGE_GUARD || t.clientX > innerWidth - EDGE_GUARD) return;
    const target = e.target;
    if (target?.closest?.(BLOCK) || ownsSideways(target)) return;
    view = document.getElementById("view");
    if (!view || !view.contains(target)) return;
    list = strip();
    if (!list.some((x) => x.tabs.includes(current()))) return;
    startX = lastX = t.clientX;
    startY = t.clientY;
    startT = lastT = e.timeStamp;
    velocity = 0;
    axis = null;
    neighbor = null;
    tracking = true;
  }

  function onMove(e) {
    if (!tracking) return;
    const t = e.touches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    if (!axis) {
      if (Math.abs(dx) < LOCK_PX && Math.abs(dy) < LOCK_PX) return;
      axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
      if (axis === "y") {
        tracking = false;
        return;
      }
      root.setAttribute("data-swiping", "");
      if (view) view.style.transition = "";
    }
    e.preventDefault();
    const dt = e.timeStamp - lastT;
    if (dt > 0) velocity = 0.7 * ((t.clientX - lastX) / dt) + 0.3 * velocity;
    lastX = t.clientX;
    lastT = e.timeStamp;
    const found = swipeNeighbor(list, current(), dx);
    if (found?.id !== neighbor?.id) {
      peek.textContent = found
        ? found.dir === "next"
          ? `${found.label} ›`
          : `‹ ${found.label}`
        : "";
      peek.dataset.side = found?.dir === "next" ? "right" : "left";
    }
    neighbor = found;
    // sem vizinha naquele lado: resistência elástica, a faixa acaba ali
    setOffset(found ? dx : dx * 0.22);
  }

  function onEnd(e) {
    if (!tracking || axis !== "x") {
      tracking = false;
      return;
    }
    tracking = false;
    const dx = lastX - startX;
    const ok =
      neighbor && swipeCommits({ dx, velocity, elapsed: e.timeStamp - startT, width: innerWidth });
    if (!ok) return release();
    const to = neighbor;
    root.removeAttribute("data-swiping");
    neighbor = null;
    setOffset(0);
    if (view) {
      view.style.transition = "";
      view.dataset.swipeIn = to.dir === "next" ? "right" : "left";
      view.addEventListener("animationend", () => delete view.dataset.swipeIn, { once: true });
      setTimeout(() => view && delete view.dataset.swipeIn, 400);
    }
    go(to.id);
  }

  function onCancel() {
    if (tracking && axis === "x") release();
    tracking = false;
  }

  document.addEventListener("touchstart", onStart, { passive: true });
  document.addEventListener("touchmove", onMove, { passive: false });
  document.addEventListener("touchend", onEnd);
  document.addEventListener("touchcancel", onCancel);
  return () => {
    document.removeEventListener("touchstart", onStart);
    document.removeEventListener("touchmove", onMove);
    document.removeEventListener("touchend", onEnd);
    document.removeEventListener("touchcancel", onCancel);
    peek.remove();
  };
}
