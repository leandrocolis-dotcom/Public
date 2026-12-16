// Gráficos (Chart.js) e painel lateral: criação, limpeza e tema.
import { applyChartTheme, pal } from "./theme.js";
import { watchDrawer } from "./fold.js";
import { initDrawerDrag } from "./drawer-drag.js";
import { state } from "./state.js";

/**
 * Destrói o gráfico e libera a memória do canvas. No iOS o Safari tem um teto de memória somado de todos os
 * canvas: canvases esquecidos (painel reaberto, janela trocada) fazem os gráficos seguintes saírem em branco.
 */
function kill(c) {
  try {
    const el = c.canvas;
    c.destroy();
    if (el) el.width = el.height = 0;
  } catch {
    /* já destruído */
  }
}

export const destroyCharts = () => {
  state.charts.forEach(kill);
  state.charts = [];
};

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = () => matchMedia("(pointer: coarse)").matches;

/**
 * Ponto escolhido na curva: linha vertical na data tocada/clicada e um marcador em cada série, junto com a dica
 * (data e valores daquele ponto). Vale para todos os gráficos de linha e barra; o de dispersão já marca o ponto.
 */
const pickPlugin = {
  id: "pickLine",
  afterDatasetsDraw(chart) {
    const act = chart.tooltip?.getActiveElements?.() ?? [];
    if (!act.length || chart.config.type === "scatter") return;
    const { ctx, chartArea: a } = chart;
    const x = act[0].element?.x;
    if (!Number.isFinite(x) || x < a.left || x > a.right) return;
    const p = pal();
    ctx.save();
    ctx.strokeStyle = p.text3;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, a.top);
    ctx.lineTo(x, a.bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const it of act) {
      const ds = chart.data.datasets[it.datasetIndex];
      const y = it.element?.y;
      if (!Number.isFinite(y) || (ds?.type ?? chart.config.type) === "bar") continue;
      ctx.beginPath();
      ctx.arc(it.element.x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = typeof ds?.borderColor === "string" ? ds.borderColor : p.text;
      ctx.strokeStyle = p.surface;
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  },
};

/** Zoom do app (Aparência − 100% +): html { zoom }; 1 sem zoom ou fora do navegador. */
const appZoom = () => parseFloat(globalThis.document?.documentElement?.style?.zoom) || 1;

export function mkChart(el, cfg) {
  if (typeof Chart === "undefined" || !el) return null;
  applyChartTheme(Chart);
  cfg.plugins = [...(cfg.plugins ?? []), pickPlugin];
  cfg.options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: reduced() ? false : undefined,
    // tela 3x do iPhone: 2x já é nítido e gasta menos da metade da memória de canvas
    // × zoom do app (html { zoom }): o canvas é ampliado na tela e ficava borrado a 125%/150%
    devicePixelRatio: Math.min(2, (globalThis.devicePixelRatio || 1) * appZoom()),
    // tocar/clicar em qualquer altura da curva escolhe a data mais próxima (não precisa acertar o ponto)
    ...(cfg.type === "scatter"
      ? {}
      : { interaction: { mode: "index", intersect: false, axis: "x" } }),
    // tela de toque: o navegador manda um "mouseout" ao levantar o dedo e a dica sumia na hora; fica até o próximo toque
    ...(coarse() ? { events: ["mousemove", "click", "touchstart", "touchmove"] } : {}),
    ...cfg.options,
  };
  const c = new Chart(el, cfg);
  fixZoomResize(c);
  state.charts.push(c);
  return c;
}

/**
 * Tamanho do quadro do gráfico em px de CSS, sem o zoom do app (html { zoom }): clientWidth/Height menos o
 * preenchimento. null = quadro escondido (sem medida). Puro sobre o elemento.
 */
export function boxSize(box) {
  if (!box || !(box.clientWidth > 0) || !(box.clientHeight > 0)) return null;
  const cs = getComputedStyle(box);
  const px = (v) => parseFloat(v) || 0;
  return {
    w: box.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight),
    h: box.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom),
  };
}

/**
 * Zoom do app (Aparência − 100% +, CSS zoom no html): o Chart.js mede o quadro por getBoundingClientRect, que
 * já vem multiplicado pelo zoom, e o gráfico nascia z vezes mais largo (vazava do quadro a 125%, encolhia a 90%).
 * resize() sem medida passa a usar o tamanho real do quadro; com medida (observador do Chart.js) segue igual.
 */
function fixZoomResize(c) {
  const orig = c.resize.bind(c);
  c.resize = (w, h) => {
    const s = w === undefined && h === undefined ? boxSize(c.canvas?.parentNode) : null;
    return s ? orig(s.w, s.h) : orig(w, h);
  };
  c.resize();
}

export const seriesOf = (code) => state.prices.series[code];

export const sma = (s, k) =>
  s.map((_, i) => (i < k - 1 ? null : s.slice(i - k + 1, i + 1).reduce((a, b) => a + b, 0) / k));

export function openDrawer(html, after) {
  watchDrawer();
  const d = document.getElementById("drawer");
  destroyDrawerCharts(); // o conteúdo antigo sai: seus canvases também
  document.getElementById("drawerBody").innerHTML = html;
  d.hidden = false;
  initDrawerDrag();
  document.documentElement.classList.add("drawer-open"); // trava a rolagem da página por trás (iOS)
  d.querySelector(".drawer-box").scrollTop = 0;
  d.querySelector(".x").focus({ preventScroll: true });
  // gráficos só depois que a janela tem tamanho (no iOS o canvas criado antes do layout fica em branco)
  if (after) requestAnimationFrame(() => requestAnimationFrame(after));
}

export function closeDrawer() {
  document.getElementById("drawer").hidden = true;
  document.documentElement.classList.remove("drawer-open");
  destroyDrawerCharts();
}

let drawerCharts = [];

/** Redesenha todos os gráficos vivos (tela e painel), sem animação. */
export function refreshCharts() {
  drawerCharts = drawerCharts.filter((c) => c.canvas);
  for (const c of [...state.charts, ...drawerCharts]) {
    try {
      c.resize();
      c.update("none");
    } catch {
      /* gráfico já destruído */
    }
  }
}

function destroyDrawerCharts() {
  drawerCharts.forEach(kill);
  drawerCharts = [];
}

/**
 * Mouse/dedo na régua de preço (à direita) ou na margem esquerda, na altura do gráfico: conta como a borda da
 * área. Sem isto o Chart.js ignora o evento fora da área e o balão/mira ficavam presos alguns pontos antes do
 * último (a última barra fica colada na régua). Cliques não mudam (desenho não nasce na régua). Puro.
 */
export function edgeX(e, a) {
  if (!a || !e || !["mousemove", "touchstart", "touchmove"].includes(e.type)) return null;
  if (!(e.y >= a.top && e.y <= a.bottom)) return null;
  if (e.x > a.right) return a.right;
  if (e.x < a.left) return a.left;
  return null;
}
const edgeSnap = {
  id: "edgeSnap",
  beforeEvent(chart, args) {
    const x = edgeX(args.event, chart.chartArea);
    if (x == null) return;
    args.event.x = x;
    args.inChartArea = true;
  },
};

/**
 * O gráfico do ativo é refeito a cada atualização (15 s); o novo nascia sem balão e ele sumia com o mouse
 * parado em cima. Guarda a última posição do mouse no canvas e repete o movimento no gráfico novo.
 */
function keepHover(el, c) {
  if (!el) return;
  if (!el.dataset.keepHover) {
    el.dataset.keepHover = "1";
    el.addEventListener("mousemove", (e) => (el._hov = { x: e.clientX, y: e.clientY }));
    el.addEventListener("mouseleave", () => (el._hov = null));
  }
  const h = el._hov;
  if (!c || !h) return;
  requestAnimationFrame(() => {
    if (el._hov === h)
      el.dispatchEvent(new MouseEvent("mousemove", { clientX: h.x, clientY: h.y, bubbles: true }));
  });
}

export function drawerChart(id, cfg) {
  cfg.plugins = [edgeSnap, ...(cfg.plugins ?? [])];
  const el = document.getElementById(id);
  // um gráfico por canvas: o anterior (troca de janela) sai e libera memória
  const old = el && typeof Chart !== "undefined" ? Chart.getChart?.(el) : null;
  if (old) {
    drawerCharts = drawerCharts.filter((x) => x !== old);
    old.destroy();
  }
  // sem animação no painel: ele entra deslizando e o iOS às vezes não termina o primeiro quadro
  cfg.options = { animation: false, ...cfg.options };
  const c = mkChart(el, cfg);
  keepHover(el, c);
  if (c) {
    state.charts.pop();
    drawerCharts.push(c);
    // depois da animação de entrada da janela (0,3 s), mede de novo o tamanho real
    setTimeout(() => {
      if (c.canvas) {
        c.resize();
        c.update("none");
      }
    }, 450);
  }
  return c;
}
