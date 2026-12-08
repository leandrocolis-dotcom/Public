// Gráfico do ativo em tela cheia ("Borda Viva", docs/design/GRAFICO-CHEIO.md).
// Botão ⤢ sempre à vista no canto do gráfico; tocar põe o
// bloco dos gráficos (.ap-charts) fixo sobre a tela inteira, em pé ou deitado. × / Esc / voltar fecham.

/** Toque curto e parado? (puro) */
export function isTap(down, up, maxMs = 350, maxMove = 10) {
  if (!down || !up) return false;
  return up.t - down.t <= maxMs && Math.hypot(up.x - down.x, up.y - down.y) <= maxMove;
}

let openBox = null;

/** Ancestrais do gráfico (até o body), marcados com .ap-full-host enquanto a tela cheia está aberta:
 * sem transform/filtro/rolagem, o `position: fixed` passa a valer para a TELA (a janela do ativo usa
 * transform para centralizar e arrastar, o que prendia o gráfico dentro dela e deixava o fundo rolar). */
export function hostChain(box) {
  const out = [];
  for (
    let el = box?.parentElement;
    el && el.tagName !== "BODY" && el.tagName !== "HTML";
    el = el.parentElement
  ) {
    out.push(el);
  }
  return out;
}

/** Em tela cheia nada rola por trás: só o gráfico recebe o gesto. */
function onTouchMove(e) {
  if (openBox && e.cancelable) e.preventDefault();
}

function resizeCharts(box) {
  for (const c of box.querySelectorAll("canvas")) {
    const ch = globalThis.Chart?.getChart?.(c);
    if (ch) {
      ch.resize();
      ch.update("none");
    }
  }
}

function onKey(e) {
  if (e.key === "Escape" && openBox) {
    e.stopPropagation();
    exitFull();
  }
}
function onPop() {
  if (openBox) exitFull(true);
}
function onTurn() {
  if (openBox) setTimeout(() => openBox && resizeCharts(openBox), 120);
}

export function enterFull(box) {
  if (!box || openBox) return;
  openBox = box;
  box.classList.add("ap-full");
  document.documentElement.classList.add("ap-full-on");
  for (const el of hostChain(box)) el.classList.add("ap-full-host");
  document.addEventListener("touchmove", onTouchMove, { passive: false, capture: true });
  let x = box.querySelector(".ap-fs-x");
  if (!x) {
    x = document.createElement("button");
    x.className = "ap-fs-x";
    x.type = "button";
    x.setAttribute("aria-label", "Sair da tela cheia");
    x.textContent = "×";
    x.addEventListener("click", () => exitFull());
    box.prepend(x);
  }
  document.addEventListener("keydown", onKey, true);
  addEventListener("resize", onTurn);
  try {
    history.pushState({ apFull: 1 }, "");
    addEventListener("popstate", onPop);
  } catch {
    /* sem histórico */
  }
  requestAnimationFrame(() => resizeCharts(box));
}

export function exitFull(fromPop = false) {
  const box = openBox;
  if (!box) return;
  openBox = null;
  box.classList.remove("ap-full");
  document.documentElement.classList.remove("ap-full-on");
  for (const el of document.querySelectorAll(".ap-full-host")) el.classList.remove("ap-full-host");
  document.removeEventListener("touchmove", onTouchMove, { capture: true });
  box.querySelector(".ap-fs-x")?.remove();
  document.removeEventListener("keydown", onKey, true);
  removeEventListener("resize", onTurn);
  removeEventListener("popstate", onPop);
  if (!fromPop && history.state?.apFull) history.back();
  requestAnimationFrame(() => resizeCharts(box));
}

/** Botão ⤢ fixo no canto do gráfico (só o ícone), sempre à vista; toque = tela cheia. */
export function bindChartFull(canvas) {
  const box = canvas?.closest(".ap-charts");
  const main = canvas?.closest(".ap-main");
  if (!box || !main || main.querySelector(".ap-fs-offer")) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "ap-fs-offer";
  b.textContent = "⤢";
  b.title = "Tela cheia";
  b.setAttribute("aria-label", "Abrir o gráfico em tela cheia");
  b.addEventListener("click", (ev) => {
    ev.stopPropagation();
    enterFull(box);
  });
  main.append(b);
}
