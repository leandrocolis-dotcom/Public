// Fluxo › Rotação relativa: desenho sobre o gráfico (quadrantes, anéis de velocidade, setas e rótulos).
// Plugin do Chart.js montado com o estado do gráfico; extraído de flow-view.js.
import { pal } from "./theme.js";

/** Rótulos sem sobreposição: os em foco primeiro; um rótulo que bateria em outro tenta 4 posições e, se não couber, some. */
export function placeLabels(c, items, area, dots = []) {
  const boxes = dots.map(({ x, y }) => ({ x: x - 4, y: y - 4, w: 8, h: 8 }));
  const hit = (b) =>
    boxes.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
  for (const it of items) {
    const w = c.measureText(it.text).width + 4;
    const h = 13;
    const tries = [
      [it.x + 8, it.y - h - 2],
      [it.x - w - 8, it.y - h - 2],
      [it.x + 8, it.y + 3],
      [it.x - w - 8, it.y + 3],
    ];
    for (const [x, y] of tries) {
      const b = { x, y, w, h };
      if (x < area.left || x + w > area.right || y < area.top || y + h > area.bottom) continue;
      if (hit(b)) continue;
      boxes.push(b);
      it.at = b;
      break;
    }
  }
}

/**
 * Plugin dos quadrantes: s = { data, quadNow, many, inten, offs, focusOf, spdTag, color, speed() }
 * (speed devolve o quadro de velocidade atual, refeito a cada quadro do play).
 */
export function rotQuadPlugin(s) {
  const { data, quadNow, many, inten, offs, focusOf, spdTag, color, speed } = s;
  return {
    id: "quads",
    beforeDatasetsDraw(chart) {
      const { ctx: c, chartArea: a, scales } = chart;
      const cx = scales.x.getPixelForValue(100);
      const cy = scales.y.getPixelForValue(100);
      const rects = [
        ["Liderando", cx, a.top, a.right - cx, cy - a.top],
        ["Perdendo força", cx, cy, a.right - cx, a.bottom - cy],
        ["Atrasado", a.left, cy, cx - a.left, a.bottom - cy],
        ["Ganhando força", a.left, a.top, cx - a.left, cy - a.top],
      ];
      c.save();
      for (const [q, x, y, w, h] of rects) {
        c.fillStyle = `${color(q)}18`;
        c.fillRect(x, y, w, h);
        c.fillStyle = color(q);
        c.font = `600 ${a.right - a.left < 420 ? 10 : 12}px ${pal().ui}`;
        c.textAlign = x === cx ? "right" : "left";
        c.textBaseline = y === a.top ? "top" : "bottom";
        const cnt = quadNow.filter((x, i) => x === q && chart.data.datasets[i]?.data.length).length;
        c.fillText(
          `${q.toUpperCase()} · ${cnt}`,
          x === cx ? a.right - 6 : a.left + 6,
          y === a.top ? a.top + 6 : a.bottom - 6,
        );
      }
      c.restore();
    },
    afterDatasetsDraw(chart) {
      const { ctx: c, chartArea } = chart;
      c.save();
      // anel de velocidade na cabeça (rápido = 1 anel, muito rápido = 2): quanto maior, mais rápido o giro
      chart.data.datasets.forEach((ds, i) => {
        const sp = speed()[data[i]?.sym];
        const f = focusOf(i);
        const pts = chart.getDatasetMeta(i).data;
        if (!sp || f === 0 || !pts.length || (sp.level.id !== "fast" && sp.level.id !== "vfast"))
          return;
        const h = pts.at(-1);
        const r0 = f === 2 ? 7 : 5;
        const col = color(quadNow[i]);
        const rings = sp.level.id === "vfast" ? 2 : 1;
        c.lineWidth = f === 2 ? 2 : 1.5;
        for (let k = 0; k < rings; k++) {
          c.strokeStyle = `${col}${k ? "55" : f === 2 ? "cc" : "99"}`;
          c.beginPath();
          c.arc(h.x, h.y, r0 + 4 + Math.min(10, 2.2 * sp.rel) + k * 5, 0, Math.PI * 2);
          c.stroke();
        }
      });
      // seta na cabeça: direção do último trecho, tamanho pela força dele
      chart.data.datasets.forEach((ds, i) => {
        const f = focusOf(i);
        const pts = chart.getDatasetMeta(i).data;
        if (f === 0 || pts.length < 2) return;
        const h = pts.at(-1);
        const b = pts.at(-2);
        const ang = Math.atan2(h.y - b.y, h.x - b.x);
        if (!Number.isFinite(ang) || Math.hypot(h.x - b.x, h.y - b.y) < 2) return;
        const sz =
          (f === 2 ? 9 : many ? 6 : 7.5) *
          (1 + 0.6 * (inten[i]?.[offs[i] + ds.data.length - 2] ?? 0));
        const r = f === 2 ? 7 : 5; // sai da borda do ponto da cabeça
        const tx = h.x + Math.cos(ang) * (r + sz);
        const ty = h.y + Math.sin(ang) * (r + sz);
        c.fillStyle = `${color(quadNow[i])}${f === 2 ? "" : many ? "99" : "cc"}`;
        c.beginPath();
        c.moveTo(tx, ty);
        c.lineTo(tx - Math.cos(ang - 0.45) * sz, ty - Math.sin(ang - 0.45) * sz);
        c.lineTo(tx - Math.cos(ang + 0.45) * sz, ty - Math.sin(ang + 0.45) * sz);
        c.closePath();
        c.fill();
      });
      c.font = `600 11px ${pal().mono}`;
      c.textBaseline = "top";
      const items = chart.data.datasets
        .map((ds, i) => {
          const meta = chart.getDatasetMeta(i);
          const head = meta.data[meta.data.length - 1];
          return head && !meta.hidden
            ? {
                text: `${ds.label}${spdTag(i)}${ds.data.at(-1)?.out ? " ›" : ""}`,
                x: head.x,
                y: head.y,
                f: focusOf(i),
              }
            : null;
        })
        .filter(Boolean);
      const dots = items.filter((it) => it.f > 0);
      const labeled = dots.slice().sort((a, b) => b.f - a.f);
      placeLabels(c, labeled, chartArea, dots);
      const p = pal();
      c.lineJoin = "round";
      c.lineWidth = 3;
      c.strokeStyle = p.surface;
      for (const it of labeled) {
        if (!it.at) continue;
        c.strokeText(it.text, it.at.x + 2, it.at.y + 1);
        c.fillStyle = it.f === 2 ? p.text : p.text2;
        c.fillText(it.text, it.at.x + 2, it.at.y + 1);
      }
      c.restore();
    },
  };
}
