// Cruzamento EMA20 × EMA50 marcado no gráfico do ativo (29/12/2026, pedido do usuário: "+" onde as curvas se cruzam,
// como no Investing). Descrição, não sinal: a média atrasa, o cruzamento aparece depois da virada do preço.
// Regra: d = rápida − lenta na série MOSTRADA; marca quando o sinal troca entre duas barras FECHADAS (`skip` = barra
// aberta, ao vivo ou estimada). Encostar (d = 0) sem trocar de lado não marca; buraco (null) recomeça.

/** Cruzamentos: { i = barra que confirma, x = posição (fração de barra), y = preço, up }. Pura. */
export function emaCrosses(fast, slow, skip = null) {
  const out = [];
  let j = -1; // última barra com as curvas separadas
  for (let i = 0; i < Math.min(fast.length, slow.length); i++) {
    if (!Number.isFinite(fast[i]) || !Number.isFinite(slow[i])) {
      j = -1;
      continue;
    }
    const d = fast[i] - slow[i];
    if (d === 0) continue;
    const d0 = j < 0 ? 0 : fast[j] - slow[j];
    if (d0 * d < 0 && !skip?.[i]) {
      if (j === i - 1) {
        const f = d0 / (d0 - d); // interseção das duas retas entre as barras
        out.push({ i, x: j + f, y: fast[j] + (fast[i] - fast[j]) * f, up: d > 0 });
      } else out.push({ i, x: j + 1, y: fast[j + 1], up: d > 0 }); // coladas em j+1
    }
    j = i;
  }
  return out;
}

/** Linha do balão na barra que confirma o cruzamento. */
export const crossText = (xs, i) =>
  xs
    .filter((x) => x.i === i)
    .map((x) => (x.up ? "＋▲ EMA20 × EMA50: virou alta" : "＋▼ EMA20 × EMA50: virou baixa"));

/** Desenho: "+" na interseção e seta (▲ embaixo, ▼ em cima; na borda, do outro lado). Setas a < 12 px: só a mais recente. `col` = { text, buy, sell, bg }. */
export function crossPlugin(xs, col) {
  return {
    id: "emaCross",
    afterDatasetsDraw(ch) {
      const { ctx: c, chartArea: a, scales } = ch;
      const drawn = []; // o que foi desenhado (conferência)
      ch.$crosses = drawn;
      if (!a || !scales.x || !scales.y || !xs.length) return;
      c.save();
      c.beginPath();
      c.rect(a.left, a.top, a.right - a.left, a.bottom - a.top);
      c.clip();
      c.lineCap = "round";
      c.lineJoin = "round";
      let last = Infinity; // x da última seta desenhada (da mais recente para trás)
      for (const m of [...xs].reverse()) {
        const i = Math.floor(m.x);
        const p0 = scales.x.getPixelForValue(i);
        const x = p0 + (scales.x.getPixelForValue(i + 1) - p0) * (m.x - i);
        const y = scales.y.getPixelForValue(m.y);
        if (!(x >= a.left && x <= a.right && y >= a.top && y <= a.bottom)) continue;
        const arrow = last - x >= 12;
        drawn.unshift({ i: m.i, x, y, up: m.up, arrow });
        const plus = () => {
          c.beginPath();
          c.moveTo(x - 6, y);
          c.lineTo(x + 6, y);
          c.moveTo(x, y - 6);
          c.lineTo(x, y + 6);
          c.stroke();
        };
        c.strokeStyle = col.bg;
        c.lineWidth = 5;
        plus();
        c.strokeStyle = col.text;
        c.lineWidth = 2.2;
        plus();
        if (!arrow) continue;
        last = x;
        const s = m.up ? 1 : -1; // ▲ aponta para cima, ▼ para baixo
        let below = m.up;
        if (below && y + 20 > a.bottom) below = false;
        else if (!below && y - 20 < a.top) below = true;
        const mid = y + (below ? 14 : -14);
        c.beginPath();
        c.moveTo(x, mid - s * 4);
        c.lineTo(x - 5, mid + s * 4);
        c.lineTo(x + 5, mid + s * 4);
        c.closePath();
        c.strokeStyle = col.bg;
        c.lineWidth = 3;
        c.stroke();
        c.fillStyle = m.up ? col.buy : col.sell;
        c.fill();
      }
      c.restore();
    },
  };
}
