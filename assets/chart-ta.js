// Análise técnica no gráfico da janela do ativo ("Janela Suspensa", docs/design/JANELA-ATIVO.md):
// indicadores (MM20/50/200, Bollinger 20,2, IFR 14), régua lateral de preço (último preço e mira etiquetados),
// mira com data e preço e ferramentas de desenho (linha horizontal, tendência, régua de variação, Fibonacci).
// As contas são puras (testadas); a camada de desenho é um plugin do Chart.js.
import { num, pct } from "./format.js";

/** Fonte mono do app (Geist Mono do tema) nos rótulos desenhados no canvas; fora do navegador cai na do sistema. */
const SYS_MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";
function monoFam() {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue("--mono").trim();
    return v ? `${v}, ${SYS_MONO}` : SYS_MONO;
  } catch {
    return SYS_MONO;
  }
}
const SYS_UI = "ui-sans-serif, system-ui, sans-serif";
function uiFam() {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue("--ui").trim();
    return v ? `${v}, ${SYS_UI}` : SYS_UI;
  } catch {
    return SYS_UI;
  }
}

// ───────────── contas (puras) ─────────────

/** Média móvel simples (null até ter k pontos). */
export const smaOf = (c, k) => {
  const out = new Array(c.length).fill(null);
  let s = 0;
  for (let i = 0; i < c.length; i++) {
    s += c[i];
    if (i >= k) s -= c[i - k];
    if (i >= k - 1) out[i] = s / k;
  }
  return out;
};

/** Bandas de Bollinger (média de k, ± m desvios padrão populacionais). */
export function bollinger(c, k = 20, m = 2) {
  const mid = smaOf(c, k);
  const up = mid.map(() => null);
  const dn = mid.map(() => null);
  for (let i = k - 1; i < c.length; i++) {
    let v = 0;
    for (let j = i - k + 1; j <= i; j++) v += (c[j] - mid[i]) ** 2;
    const sd = Math.sqrt(v / k);
    up[i] = mid[i] + m * sd;
    dn[i] = mid[i] - m * sd;
  }
  return { mid, up, dn };
}

/** IFR (RSI) de Wilder, n períodos; null nos n primeiros pontos. */
export function rsi(c, n = 14) {
  const out = new Array(c.length).fill(null);
  if (c.length <= n) return out;
  let g = 0;
  let l = 0;
  for (let i = 1; i <= n; i++) {
    const ch = c[i] - c[i - 1];
    if (ch > 0) g += ch;
    else l -= ch;
  }
  g /= n;
  l /= n;
  const val = () => (l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l));
  out[n] = val();
  for (let i = n + 1; i < c.length; i++) {
    const ch = c[i] - c[i - 1];
    g = (g * (n - 1) + Math.max(ch, 0)) / n;
    l = (l * (n - 1) + Math.max(-ch, 0)) / n;
    out[i] = val();
  }
  return out;
}

/**
 * VWAP do dia (pura): Σ preço típico (máx + mín + fech.) ÷ 3 × volume ÷ Σ volume, reiniciando a cada dia
 * (`dayOf(t)`, ex. o dia de NY: pré, pregão e pós entram no mesmo dia, como a VWAP de sessão com horário estendido).
 * Barra sem volume não entra na conta (barra estimada); até a 1ª barra com volume do dia, null. Sem máxima/mínima,
 * usa o fechamento.
 */
export function vwapDay(t, h, l, c, v, dayOf) {
  const out = new Array(c.length).fill(null);
  let cur = null;
  let pv = 0;
  let vv = 0;
  for (let i = 0; i < c.length; i++) {
    const d = dayOf(t[i]);
    if (d !== cur) {
      cur = d;
      pv = vv = 0;
    }
    const ci = c[i];
    const w = v?.[i];
    if (Number.isFinite(ci) && Number.isFinite(w) && w > 0) {
      const hi = Number.isFinite(h?.[i]) ? h[i] : ci;
      const lo = Number.isFinite(l?.[i]) ? l[i] : ci;
      pv += ((hi + lo + ci) / 3) * w;
      vv += w;
    }
    if (vv > 0) out[i] = pv / vv;
  }
  return out;
}

export const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

/** Níveis de Fibonacci do movimento a → b (0% = b, o fim do movimento; 100% = a, a origem). */
export const fibLevels = (a, b) => FIB.map((lv) => ({ lv, v: b - (b - a) * lv }));

/** Régua: variação de p0 até p1 em % e em preço, e quantas barras. */
export const measure = (p0, p1, i0, i1) => ({
  chg: p0 > 0 ? p1 / p0 - 1 : null,
  diff: p1 - p0,
  bars: Math.abs(i1 - i0),
});

/**
 * Leitura em português do último IFR (pura): zona e uma frase curta para quem não lê o número.
 * ≥ 70 sobrecompra · 50–70 neutro com viés de alta · 30–50 neutro com viés de baixa · ≤ 30 sobrevenda.
 */
export function rsiReading(v) {
  if (!Number.isFinite(v)) return { zone: null, text: "" };
  const r = Math.round(v); // a zona segue o número mostrado (69,6 aparece "70" → sobrecompra)
  const n = `IFR ${num(r, 0)}`;
  if (r >= 70)
    return { zone: "sobrecompra", text: `${n}: sobrecompra — alta forte, mas esticada; risco maior de pausa/correção.` }; // prettier-ignore
  if (r <= 30)
    return { zone: "sobrevenda", text: `${n}: sobrevenda — queda forte, mas esticada; pode haver repique.` }; // prettier-ignore
  if (r >= 50)
    return { zone: "alta", text: `${n}: neutro com viés de alta — compradores no controle.` };
  return { zone: "baixa", text: `${n}: neutro com viés de baixa — vendedores no controle.` };
}

/**
 * Linha ÚNICA do IFR embaixo do painel: índice + tempo gráfico + valor + leitura curta e, se houver leitura do
 * IFR inteligente (multitempo), o contexto de 60 min e o estado em linguagem simples. `tf` = "1 min", "5 min",
 * "diário"; `ctx` = { m60, label, prov } (opcional). Ex.: "IFR 14 (5 min) = 57: compradores no curto prazo;
 * tendência de 60 min ainda vendedora — repique a confirmar."
 */
export function rsiLine(v, tf, ctx = null) {
  const rd = rsiReading(v);
  if (!rd.zone) return rd;
  const r = Math.round(v);
  const hz = /^(diário|semanal|mensal)$/.test(tf) ? "" : " no curto prazo";
  const short = { sobrecompra: "sobrecompra, alta esticada", sobrevenda: "sobrevenda, queda esticada", alta: `compradores${hz}`, baixa: `vendedores${hz}` }[rd.zone]; // prettier-ignore
  let text = `IFR 14 (${tf}) = ${num(r, 0)}: ${short}`;
  const up = r >= 50;
  const m60 = Number.isFinite(ctx?.m60) ? ctx.m60 : null;
  if (m60 != null) {
    const t = m60 >= 55 ? 1 : m60 <= 45 ? -1 : 0;
    const opp = (t < 0 && up) || (t > 0 && !up);
    const word = t > 0 ? "compradora" : t < 0 ? "vendedora" : "neutra";
    text += `; tendência de 60 min ${opp ? "ainda " : ""}${word}`;
    if (opp) text += ` — ${up ? "repique" : "correção"} a confirmar`;
  }
  if (ctx?.label && ctx.label !== "Normal")
    text += `${m60 != null ? "" : ";"} (${ctx.label.toLowerCase()}${ctx.prov ? ", a confirmar" : ""})`;
  return { zone: rd.zone, text: `${text}.` };
}

/** Indicadores que existem e os ligados por padrão. */
export const INDICATORS = [
  ["ma20", "MM20"],
  ["ma50", "MM50"],
  ["ma200", "MM200"],
  ["ema20", "EMA20"],
  ["ema50", "EMA50"],
  ["vwap", "VWAP"],
  ["bb", "Bollinger"],
  ["rsi", "IFR 14"],
];
// Curvas desligadas por padrão; painel do IFR (com as marcas) ligado: o usuário liga no menu "Curvas" (21/12/2026, pedido do usuário)
export const IND_DEFAULT = { ma20: false, ma50: false, ma200: false, ema20: false, ema50: false, vwap: false, bb: false, rsi: true }; // prettier-ignore
export const indOn = (prefs) => ({ ...IND_DEFAULT, ...(prefs?.apInd ?? {}) });

export const TOOLS = [
  ["cross", "Mira", "Mira: data e preço na régua lateral (toque ou passe o mouse)"],
  [
    "h",
    "Linha horizontal",
    "Linha horizontal: 1 clique no preço (suporte, resistência, alvo, stop)",
  ],
  ["t", "Tendência", "Linha de tendência: clique no 1º ponto e no 2º; ela segue até a borda"],
  [
    "r",
    "Régua",
    "Régua: clique no início e no fim para medir a variação em % e em barras (não fica salva)",
  ],
  ["f", "Fibonacci", "Fibonacci: clique na origem e no fim do movimento (retrações 23,6% a 78,6%)"],
];

const CAP = 40; // desenhos por ativo

/**
 * Inclui um desenho na lista do ativo (pura). Linha horizontal vale para todas as janelas (m = "*");
 * as outras ficam presas ao tipo de eixo em que foram feitas ("d" = diário; "1D"/"5D" = intraday).
 */
export function addDrawing(all, sym, dr) {
  const list = [...(all?.[sym] ?? []), dr].slice(-CAP);
  return { ...(all ?? {}), [sym]: list };
}

/** Desenhos visíveis na janela atual. */
export const drawingsFor = (all, sym, mode) =>
  (all?.[sym] ?? []).filter((d) => d.m === "*" || d.m === mode);

/** Índice (fracionário) de um rótulo; fora da janela → null. Linha horizontal não precisa. */
export const idxOf = (labels, x) => {
  const i = labels.indexOf(x);
  return i < 0 ? null : i;
};

/** Data ISO → dd/mm/aa (o mesmo formato do eixo); outros rótulos ficam como estão. */
export const shortLab = (l) => {
  const t = String(l ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(2, 4)}` : t;
};

// ───────────── camada de desenho (Chart.js) ─────────────

/**
 * Plugin da janela do ativo. ctx (mutável) = { labels, close, decimals, mode, drawings(), tool(), onDone(dr),
 * onRuler(r), ruler, colors: () => paleta }.
 */
export function taPlugin(ctx) {
  let ptr = null; // ponteiro em px
  let pend = null; // 1º ponto de um desenho de 2 cliques: { i, y }
  const fmt = (v) => num(v, ctx.decimals);
  const tag = (c, a, y, text, bg, fg) => {
    c.font = `600 11px ${monoFam()}`;
    const w = Math.max(c.measureText(text).width + 12, a.w);
    const yy = Math.min(Math.max(y, a.top + 9), a.bottom - 9);
    // régua estreita (celular, 50 px): a etiqueta encosta na borda direita em vez de sair cortada
    const x = Math.min(a.x, a.x + a.w + 1 - w);
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect?.(x, yy - 9, w, 18, 4);
    if (!c.roundRect) c.rect(x, yy - 9, w, 18);
    c.fill();
    c.fillStyle = fg;
    c.textBaseline = "middle";
    c.textAlign = "left";
    c.fillText(text, x + 6, yy + 0.5);
  };
  const toData = (chart, x, y) => {
    const { x: sx, y: sy } = chart.scales;
    const i = Math.round(sx.getValueForPixel(x));
    return { i: Math.min(ctx.labels.length - 1, Math.max(0, i)), y: sy.getValueForPixel(y) };
  };
  const inArea = (chart, e) => {
    const a = chart.chartArea;
    return e.x >= a.left && e.x <= a.right && e.y >= a.top && e.y <= a.bottom;
  };
  return {
    id: "taOverlay",
    afterEvent(chart, args) {
      const e = args.event;
      if (e.type === "mouseout") {
        ptr = null;
        args.changed = true;
        return;
      }
      if (!inArea(chart, e)) return;
      ptr = { x: e.x, y: e.y };
      args.changed = true;
      // o Chart.js repete o último evento a cada atualização (replay): um clique só pode contar uma vez
      if (e.type !== "click" || args.replay) return;
      const tool = ctx.tool();
      const p = toData(chart, e.x, e.y);
      if (tool === "h") {
        ctx.onDone({ t: "h", m: "*", y: p.y });
        return;
      }
      if (tool === "t" || tool === "f" || tool === "r") {
        if (!pend) {
          pend = p;
          if (tool === "r") ctx.ruler = null;
          return;
        }
        const a = pend;
        pend = null;
        if (a.i === p.i && a.y === p.y) return;
        if (tool === "r") {
          ctx.ruler = { a, b: p };
          return;
        }
        ctx.onDone({ t: tool, m: ctx.mode, a: { x: ctx.labels[a.i], y: a.y }, b: { x: ctx.labels[p.i], y: p.y } }); // prettier-ignore
      }
    },
    afterDraw(chart) {
      const c = chart.ctx;
      const a = chart.chartArea;
      const { x: sx, y: sy } = chart.scales;
      const col = ctx.colors();
      const ax = { x: a.right + 3, w: chart.width - a.right - 4, top: a.top, bottom: a.bottom };
      const X = (i) => sx.getPixelForValue(i);
      const Y = (v) => sy.getPixelForValue(v);
      c.save();
      // desenhos salvos (recortados à área do gráfico)
      c.save();
      c.beginPath();
      c.rect(a.left, a.top, a.right - a.left, a.bottom - a.top);
      c.clip();
      // linha de custo (preço médio da carteira): véu entre o custo e o preço, tracejado em platina
      const avg = ctx.avg?.();
      const avgIn = Number.isFinite(avg) && avg >= sy.min && avg <= sy.max;
      if (avgIn) {
        const ya = Y(avg);
        // véu só no gráfico de linha (nas velas cobriria os corpos)
        for (let i = 0; ctx.veil !== false && i < ctx.close.length - 1; i++) {
          const v0 = ctx.close[i];
          const v1 = ctx.close[i + 1];
          if (!Number.isFinite(v0) || !Number.isFinite(v1)) continue;
          c.fillStyle = (v0 + v1) / 2 >= avg ? col.buyVeil : col.sellVeil;
          c.beginPath();
          c.moveTo(X(i), ya);
          c.lineTo(X(i), Y(v0));
          c.lineTo(X(i + 1), Y(v1));
          c.lineTo(X(i + 1), ya);
          c.fill();
        }
        c.strokeStyle = col.cost;
        c.lineWidth = 1.4;
        c.setLineDash([7, 5]);
        c.beginPath();
        c.moveTo(a.left, ya);
        c.lineTo(a.right, ya);
        c.stroke();
        c.setLineDash([]);
      }
      const hTags = [];
      for (const d of ctx.drawings()) {
        if (d.t === "h") {
          c.strokeStyle = col.sell;
          c.lineWidth = 1.2;
          c.beginPath();
          c.moveTo(a.left, Y(d.y));
          c.lineTo(a.right, Y(d.y));
          c.stroke();
          hTags.push(d.y);
          continue;
        }
        const i0 = idxOf(ctx.labels, d.a.x);
        const i1 = idxOf(ctx.labels, d.b.x);
        if (i0 === null || i1 === null) continue;
        if (d.t === "t") lineTrend(c, a, X(i0), Y(d.a.y), X(i1), Y(d.b.y), col.touch);
        if (d.t === "f") fib(c, a, X(Math.min(i0, i1)), d.a.y, d.b.y, Y, col.touch);
      }
      // prévia do 2º clique e régua
      const tool = ctx.tool();
      if (pend && ptr) {
        const p = toData(chart, ptr.x, ptr.y);
        if (tool === "t") lineTrend(c, a, X(pend.i), Y(pend.y), X(p.i), Y(p.y), col.touch, true);
        if (tool === "f") fib(c, a, X(Math.min(pend.i, p.i)), pend.y, p.y, Y, col.touch);
        if (tool === "r") ruler(c, a, { a: pend, b: p }, X, Y, col, ctx.labels);
      } else if (ctx.ruler) ruler(c, a, ctx.ruler, X, Y, col, ctx.labels);
      c.restore();
      // régua lateral: último preço, linhas horizontais e mira etiquetados
      const last = ctx.close.at(-1);
      if (Number.isFinite(last)) {
        const up = ctx.close.at(-1) >= (ctx.ref ?? ctx.close[0]);
        tag(c, ax, Y(last), fmt(last), up ? col.buy : col.sell, col.bg);
      }
      for (const v of hTags)
        if (v >= sy.min && v <= sy.max) tag(c, ax, Y(v), fmt(v), col.sell, col.bg);
      if (Number.isFinite(avg))
        costChip(c, a, avg, last, avgIn ? Y(avg) : null, avg > sy.max, fmt, col, ax);
      if (ptr && tool !== "none") {
        const p = toData(chart, ptr.x, ptr.y);
        c.strokeStyle = col.cross;
        c.lineWidth = 1;
        c.setLineDash([3, 4]);
        c.beginPath();
        c.moveTo(a.left, ptr.y);
        c.lineTo(a.right, ptr.y);
        c.stroke();
        c.setLineDash([]);
        tag(c, ax, ptr.y, fmt(p.y), col.text, col.bg);
        // data na base (a linha vertical já vem do "pickLine")
        const lab = shortLab(ctx.labels[p.i]);
        c.font = `600 11px ${monoFam()}`;
        const w = c.measureText(lab).width + 12;
        const x = Math.min(Math.max(X(p.i) - w / 2, a.left), a.right - w);
        c.fillStyle = col.text;
        c.beginPath();
        c.roundRect?.(x, a.bottom + 3, w, 18, 4);
        if (!c.roundRect) c.rect(x, a.bottom + 3, w, 18);
        c.fill();
        c.fillStyle = col.bg;
        c.textAlign = "left";
        c.textBaseline = "middle";
        c.fillText(lab, x + 6, a.bottom + 12.5);
      }
      c.restore();
    },
    /** Cancela o desenho pela metade (troca de ferramenta, Esc). */
    reset() {
      pend = null;
    },
  };
}

/** "PM 104.20 · +6,1%": etiqueta contornada na régua + chip à esquerda; fora da janela, seta na borda. */
export function costLabel(avg, last, fmt) {
  const ch = Number.isFinite(last) && avg > 0 ? last / avg - 1 : null;
  return `PM ${fmt(avg)}${ch == null ? "" : ` · ${ch >= 0 ? "+" : "−"}${num(Math.abs(ch) * 100, 1)}%`}`;
}
function costChip(c, a, avg, last, y, above, fmt, col, ax) {
  const text = costLabel(avg, last, fmt);
  c.font = `500 11px ${monoFam()}`;
  const chip = (x, yy, label) => {
    const w = c.measureText(label).width + 14;
    c.fillStyle = col.surface;
    c.strokeStyle = col.cost;
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect?.(x, yy - 10, w, 20, 5);
    if (!c.roundRect) c.rect(x, yy - 10, w, 20);
    c.fill();
    c.stroke();
    c.fillStyle = col.cost;
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(label, x + 7, yy + 0.5);
  };
  if (y != null) {
    chip(a.left + 8, y, text);
    // régua lateral: contornada (o último preço é preenchido; o custo sussurra)
    c.font = `600 11px ${monoFam()}`;
    // régua estreita (celular): sem o "PM" para não passar da borda; o chip à esquerda já diz que é o custo
    const lab = c.measureText(`PM ${fmt(avg)}`).width + 12 <= ax.w ? `PM ${fmt(avg)}` : fmt(avg);
    const tw = Math.max(c.measureText(lab).width + 12, ax.w);
    const yy = Math.min(Math.max(y, ax.top + 9), ax.bottom - 9);
    c.fillStyle = col.bg;
    c.strokeStyle = col.cost;
    const tx = Math.min(ax.x, ax.x + ax.w + 1 - tw); // encosta na borda direita se não couber
    c.beginPath();
    c.roundRect?.(tx, yy - 9, tw, 18, 4);
    if (!c.roundRect) c.rect(tx, yy - 9, tw, 18);
    c.fill();
    c.stroke();
    c.fillStyle = col.cost;
    c.fillText(lab, tx + 6, yy + 0.5);
    return;
  }
  const label = `${above ? "▲" : "▼"} ${text}`;
  c.font = `500 11px ${monoFam()}`;
  const lw = c.measureText(label).width + 14;
  chip(a.right - lw - 8, above ? a.top + 14 : a.bottom - 14, label);
}

function lineTrend(c, a, x0, y0, x1, y1, color, preview = false) {
  c.strokeStyle = color;
  c.lineWidth = 1.8;
  if (preview) c.setLineDash([5, 4]);
  // segue até a borda direita (semirreta), como no TradingView
  const k = x1 !== x0 ? (y1 - y0) / (x1 - x0) : 0;
  const xe = x1 >= x0 ? a.right : a.left;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1 === x0 ? x1 : xe, x1 === x0 ? y1 : y0 + k * (xe - x0));
  c.stroke();
  c.setLineDash([]);
  for (const [x, y] of [
    [x0, y0],
    [x1, y1],
  ]) {
    c.beginPath();
    c.arc(x, y, 3.5, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
}

function fib(c, a, x0, pa, pb, Y, color) {
  c.font = `11px ${monoFam()}`;
  c.textBaseline = "bottom";
  c.textAlign = "left";
  for (const { lv, v } of fibLevels(pa, pb)) {
    const y = Y(v);
    c.strokeStyle = color;
    c.globalAlpha = lv === 0 || lv === 1 ? 0.9 : 0.55;
    c.setLineDash(lv === 0 || lv === 1 ? [] : [2, 4]);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x0, y);
    c.lineTo(a.right, y);
    c.stroke();
    c.fillStyle = color;
    c.fillText(`${(lv * 100).toFixed(1)}%`, x0 + 4, y - 2);
  }
  c.globalAlpha = 1;
  c.setLineDash([]);
}

function ruler(c, a, r, X, Y, col, labels) {
  const x0 = X(r.a.i);
  const x1 = X(r.b.i);
  const y0 = Y(r.a.y);
  const y1 = Y(r.b.y);
  const m = measure(r.a.y, r.b.y, r.a.i, r.b.i);
  const color = m.diff >= 0 ? col.buy : col.sell;
  c.fillStyle = color;
  c.globalAlpha = 0.12;
  c.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  c.globalAlpha = 1;
  c.strokeStyle = color;
  c.setLineDash([4, 3]);
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
  c.setLineDash([]);
  const t1 = `${m.chg === null ? "–" : pct(m.chg, 2)}  ${m.diff >= 0 ? "+" : "−"}${num(Math.abs(m.diff), 2)}`;
  const t2 = `${m.bars} barras · ${shortLab(labels[r.a.i])} → ${shortLab(labels[r.b.i])}`;
  c.font = `600 12px ${monoFam()}`;
  const w = Math.max(c.measureText(t1).width, c.measureText(t2).width * 0.92) + 16;
  let bx = Math.max(x0, x1) + 8;
  if (bx + w > a.right) bx = Math.min(x0, x1) - w - 8;
  bx = Math.max(a.left, bx);
  const by = Math.min(Math.max(Math.min(y0, y1), a.top), a.bottom - 40);
  c.fillStyle = col.surface;
  c.strokeStyle = color;
  c.beginPath();
  c.roundRect?.(bx, by, w, 38, 6);
  if (!c.roundRect) c.rect(bx, by, w, 38);
  c.fill();
  c.stroke();
  c.fillStyle = color;
  c.textAlign = "left";
  c.textBaseline = "top";
  c.fillText(t1, bx + 8, by + 5);
  c.font = `11px ${uiFam()}`;
  c.fillStyle = col.text2;
  c.fillText(t2, bx + 8, by + 21);
}
