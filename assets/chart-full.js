// Gráfico do ativo em tela cheia ("Borda Viva", docs/design/GRAFICO-CHEIO.md).
// Um toque (sem arrasto, 1 dedo) no gráfico acende o convite "⤢ Tela cheia" por 3 s; aceitar põe o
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

/** Liga o convite de tela cheia ao canvas principal (uma vez por canvas). */
export function bindChartFull(canvas) {
  if (!canvas || canvas.dataset.full) return;
  canvas.dataset.full = "1";
  const box = canvas.closest(".ap-charts");
  const main = canvas.closest(".ap-main");
  if (!box || !main) return;
  let down = null;
  let fingers = 0;
  let timer = 0;
  canvas.addEventListener("pointerdown", (e) => {
    fingers++;
    down = fingers === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
  });
  const lift = () => (fingers = Math.max(0, fingers - 1));
  canvas.addEventListener("pointercancel", () => {
    lift();
    down = null;
  });
  canvas.addEventListener("pointerup", (e) => {
    lift();
    if (openBox || !isTap(down, { x: e.clientX, y: e.clientY, t: e.timeStamp })) return;
    down = null;
    let b = main.querySelector(".ap-fs-offer");
    if (!b) {
      b = document.createElement("button");
      b.type = "button";
      b.className = "ap-fs-offer";
      b.textContent = "⤢ Tela cheia";
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        b.classList.remove("on");
        enterFull(box);
      });
      main.append(b);
    }
    b.classList.add("on");
    clearTimeout(timer);
    timer = setTimeout(() => b.classList.remove("on"), 3000);
  });
}
