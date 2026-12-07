// Zoom do gráfico do ativo: pinça (dois dedos) ou Ctrl/trackpad + roda SÓ dentro da área do gráfico; o resto da
// tela não amplia. Contas puras (testadas) + ligação ao canvas. O zoom é um recorte de índices do eixo X; o eixo Y
// refaz a escala com o trecho visível (passos redondos menores conforme aproxima), sem mexer em nenhum número.

export const MIN_SPAN = 6; // no mínimo 6 barras na tela

/** Recorte {min,max} de n pontos após ampliar por `factor` (>1 aproxima) em torno de `at` (0..1 da largura). */
export function zoomRange(n, cur, factor, at = 0.5, shift = 0) {
  const lo = cur?.min ?? 0;
  const hi = cur?.max ?? n - 1;
  const span = hi - lo;
  const next = Math.min(n - 1, Math.max(Math.min(MIN_SPAN, n - 1), span / factor));
  const c = lo + span * Math.min(1, Math.max(0, at));
  let min = c - (c - lo) * (span ? next / span : 1) - shift;
  min = Math.min(Math.max(0, min), n - 1 - next);
  return { min: Math.round(min), max: Math.round(min + next) };
}

/** Último trecho contínuo da sessão k ("pre", "reg", "post"); null se não houver. */
export function sessionRun(sess, k) {
  if (!sess?.length) return null;
  let hi = -1;
  for (let i = sess.length - 1; i >= 0; i--)
    if (sess[i] === k) {
      hi = i;
      break;
    }
  if (hi < 0) return null;
  let lo = hi;
  while (lo > 0 && sess[lo - 1] === k) lo--;
  return { min: lo, max: hi };
}

/** Passo redondo (1, 2, 2,5, 5 × 10^k) para ~`count` divisões. */
export function niceStep(range, count = 5) {
  if (!(range > 0)) return 1;
  const raw = range / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

/** Limites do eixo Y do trecho visível de `series` (arrays), arredondados ao passo. */
export function yBounds(series, min, max) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series)
    for (let i = Math.max(0, min); i <= max && i < (s?.length ?? 0); i++) {
      const v = s[i];
      if (Number.isFinite(v)) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
  if (!Number.isFinite(lo)) return null;
  if (hi === lo) {
    const d = Math.abs(lo) * 0.001 || 0.01;
    lo -= d;
    hi += d;
  }
  const step = niceStep(hi - lo);
  return { min: Math.floor(lo / step) * step, max: Math.ceil(hi / step) * step, step };
}

/** Mantém o zoom colado no fim quando a série cresce (preço ao vivo): mesmo tamanho, mesma distância do fim. */
export function carryZoom(z, n) {
  if (!z) return null;
  if (z.n && z.n !== n && z.max >= z.n - 1) {
    const d = n - z.n;
    return { ...z, min: Math.max(0, z.min + d), max: n - 1, n };
  }
  return { ...z, min: Math.min(z.min, n - 1), max: Math.min(z.max, n - 1), n };
}

/**
 * Liga pinça e Ctrl+roda ao canvas. getChart() → Chart; onZoom({min,max}) recebe o novo recorte.
 * Gestos fora da área de plotagem (eixos, laterais) não fazem nada; dentro, o navegador não amplia a página.
 */
export function bindPinch(canvas, getChart, onZoom) {
  if (!canvas || canvas.dataset.pinch) return;
  canvas.dataset.pinch = "1";
  const pts = new Map();
  let start = null;
  const area = () => getChart()?.chartArea;
  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const inside = (p) => {
    const a = area();
    return a && p.x >= a.left && p.x <= a.right && p.y >= a.top && p.y <= a.bottom;
  };
  const frac = (x) => {
    const a = area();
    return a ? (x - a.left) / Math.max(1, a.right - a.left) : 0.5;
  };
  const cur = () => {
    const ch = getChart();
    const n = ch?.data?.labels?.length ?? 0;
    const sx = ch?.scales?.x;
    return { n, z: sx ? { min: Math.round(sx.min), max: Math.round(sx.max) } : null, w: ch ? ch.chartArea.right - ch.chartArea.left : 1 }; // prettier-ignore
  };
  const pair = () => [...pts.values()];
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    const p = local(e);
    if (!inside(p) && pts.size === 0) return;
    pts.set(e.pointerId, p);
    if (pts.size === 2) {
      const [a, b] = pair();
      const { n, z, w } = cur();
      start = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, z, n, w };
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, local(e));
    if (pts.size !== 2 || !start) return;
    e.preventDefault();
    const [a, b] = pair();
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const mx = (a.x + b.x) / 2;
    const span = (start.z?.max ?? start.n - 1) - (start.z?.min ?? 0);
    const shift = ((mx - start.mx) / Math.max(1, start.w)) * span;
    onZoom(zoomRange(start.n, start.z, d / start.d, frac(start.mx), shift));
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) start = null;
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  // Safari (iOS) dispara gesture*: impede o zoom da página quando o gesto começa no gráfico
  for (const t of ["gesturestart", "gesturechange"])
    canvas.addEventListener(t, (e) => e.preventDefault());
  // trackpad (pinça vira Ctrl+roda) e Ctrl+roda do mouse
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey) return;
      const p = local(e);
      if (!inside(p)) return;
      e.preventDefault();
      const { n, z } = cur();
      onZoom(zoomRange(n, z, Math.exp(-e.deltaY / 100), frac(p.x)));
    },
    { passive: false },
  );
}
