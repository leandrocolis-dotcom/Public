// Gráfico do ativo em tela cheia ("Borda Viva", docs/design/GRAFICO-CHEIO.md).
// Botão ⤢ sempre à vista no canto do gráfico; tocar põe o
// bloco dos gráficos (.ap-charts) fixo sobre a tela inteira, em pé ou deitado. × / Esc / voltar fecham.

/** Toque curto e parado? (puro) */
export function isTap(down, up, maxMs = 350, maxMove = 10) {
  if (!down || !up) return false;
  return up.t - down.t <= maxMs && Math.hypot(up.x - down.x, up.y - down.y) <= maxMove;
}

let openBox = null;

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
