// Janela de detalhe central e móvel ("Janela Suspensa", docs/design/JANELA-ATIVO.md): arrasta pelo puxador ou
// pelo título; a posição fica até recarregar a página; duplo clique no puxador volta ao centro.

/** Deslocamento limitado para a janela não sair da tela (sobra `keep` px visíveis). Pura. */
export function clampOffset(dx, dy, box, view, keep = 96) {
  // box = { w, h } da janela; view = { w, h } da tela; a janela parte centralizada
  const maxX = Math.max(0, (view.w + box.w) / 2 - keep);
  const minY = -Math.max(0, (view.h - box.h) / 2); // o topo nunca passa do topo da tela (o × fica alcançável)
  const maxY = Math.max(0, (view.h + box.h) / 2 - keep);
  return {
    dx: Math.round(Math.min(maxX, Math.max(-maxX, dx))),
    dy: Math.round(Math.min(maxY, Math.max(minY, dy))),
  };
}

let pos = { dx: 0, dy: 0 };

/** No celular (≤ 700 px) a janela fica parada: sem arrasto e sem deslocamento (10/12/2026, pedido do usuário). */
const fixedWin = () => typeof matchMedia === "function" && matchMedia("(max-width: 700px)").matches;

function apply(box) {
  if (fixedWin()) pos = { dx: 0, dy: 0 };
  box.style.setProperty("--dx", `${pos.dx}px`);
  box.style.setProperty("--dy", `${pos.dy}px`);
}

/** Liga o arrasto (uma vez). Reaplica a última posição a cada abertura. */
export function initDrawerDrag() {
  const box = document.querySelector("#drawer .drawer-box");
  if (!box) return;
  apply(box);
  if (box.dataset.drag) return;
  box.dataset.drag = "1";
  const HANDLE = ".drawer-grip, #drawerBody > h2, .ap-head";
  let start = null;
  box.addEventListener("pointerdown", (e) => {
    const h = e.target.closest(HANDLE);
    if (!h || e.button > 0 || e.target.closest("button, a, input, select, [role=button], .hq, .it")) return; // prettier-ignore
    // toque nunca move a janela (só o mouse arrasta); tela estreita também não
    if (e.pointerType === "touch" || e.pointerType === "pen" || fixedWin()) return;
    start = { x: e.clientX, y: e.clientY, ...pos };
    box.setPointerCapture(e.pointerId);
    box.classList.add("dragging");
    e.preventDefault();
  });
  box.addEventListener("pointermove", (e) => {
    if (!start) return;
    const r = box.getBoundingClientRect();
    pos = clampOffset(
      start.dx + e.clientX - start.x,
      start.dy + e.clientY - start.y,
      { w: r.width, h: r.height },
      { w: innerWidth, h: innerHeight },
    );
    apply(box);
  });
  const end = () => {
    start = null;
    box.classList.remove("dragging");
  };
  box.addEventListener("pointerup", end);
  box.addEventListener("pointercancel", end);
  box.addEventListener("dblclick", (e) => {
    if (!e.target.closest(".drawer-grip")) return;
    pos = { dx: 0, dy: 0 };
    apply(box);
  });
  addEventListener("resize", () => {
    const r = box.getBoundingClientRect();
    pos = clampOffset(pos.dx, pos.dy, { w: r.width, h: r.height }, { w: innerWidth, h: innerHeight }); // prettier-ignore
    apply(box);
  });
}
