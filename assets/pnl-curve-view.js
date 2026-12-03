// Carteira › P&L › "P&L em US$ (24 h)": curva do resultado da carteira em dólar, gravada pelo app a cada 2 min em
// qualquer horário (pré, pregão, pós e noite) e encadeada ao longo dos dias. Troca de carteira não vira lucro
// nem perda: o salto fica fora da linha e aparece como marcador ⇄ (motor puro em assets/pnl-curve.js).
import { CURVE_KEY, WINDOWS, advance, bookOf, series, thin, windowOf } from "./pnl-curve.js";
import { withManual } from "./btg.js";
import { nyClock } from "./sessions.js";
import { esc, num } from "./format.js";
import { hooks, savePrefs, state } from "./state.js";
import { fin, sgn } from "./num-util.js";

const sUsd = (x, d = 2) => (fin(x) ? `${sgn(x)}US$ ${num(Math.abs(x), d)}` : "–");
const usd = (x, d = 0) => (fin(x) ? `US$ ${num(x, d)}` : "–");
const hm = (ms) => {
  const m = nyClock(ms).min;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const dm = (ms) => nyClock(ms).date.slice(5).split("-").reverse().join("/");
const when = (ms) => `${dm(ms)} ${hm(ms)} NY`;

function load() {
  try {
    return JSON.parse(localStorage.getItem(CURVE_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
function save(s) {
  try {
    localStorage.setItem(CURVE_KEY, JSON.stringify(s));
  } catch {
    /* sem armazenamento: a curva segue só nesta tela */
  }
}

/** Leitura da conta agora (mesmo patrimônio da tela P&L: posições ao vivo + caixa do BTG ou informado). */
function readNow(now) {
  const v = state.valuation;
  if (!v || !fin(v.total) || !v.rows?.length) return null;
  const b = withManual(state.broker, state.portfolio?.holdings, state.portfolio?.manual);
  let cfgCash = null;
  try {
    cfgCash = JSON.parse(localStorage.getItem("pendulo.pnl") ?? "{}")?.cfg?.cash ?? null;
  } catch {
    cfgCash = null;
  }
  const cashBtg = b?.summary?.offshore?.cashUsd;
  const cash = fin(cashBtg) ? cashBtg : fin(cfgCash) ? cfgCash : 0;
  const book = bookOf(v);
  return { t: now, day: nyClock(now).date, eq: v.total + cash, cash, book };
}

let livePt = null;
/** A cada avaliação da carteira (qualquer horário): grava um ponto a cada 2 min ou na hora de uma troca. */
export function trackCurve(now = Date.now()) {
  const read = readNow(now);
  if (!read) return;
  const s0 = load();
  const { store, point, saved } = advance(s0, read);
  livePt = point;
  if (saved) save(thin(store, read.day));
}

let chart = null; // última curva desenhada (para a leitura ao passar o dedo/mouse)
const W = 720;
const H = 230;
const PL = 8;
const PR = 64;
const PT = 18;
const PB = 22;

function ticks(from, to, ms) {
  const out = [];
  const span = to - from;
  if (ms <= 86400_000 || span <= 1.5 * 86400_000) {
    const step = span <= 8 * 3600_000 ? 3600_000 : 4 * 3600_000;
    for (let t = Math.ceil(from / step) * step; t <= to; t += step) out.push([t, hm(t)]);
  } else {
    let last = "";
    const every = span > 20 * 86400_000 ? 7 : 1;
    let n = 0;
    for (let t = from; t <= to; t += 3600_000) {
      const c = nyClock(t);
      if (c.date !== last && c.min < 60) {
        if (n++ % every === 0) out.push([t, dm(t), 1]);
        last = c.date;
      }
    }
  }
  return out;
}

function svg(w, ms) {
  const { pts } = w;
  const x0 = w.from;
  const x1 = Math.max(w.to, x0 + 1);
  const lo = Math.min(0, w.lo);
  const hi = Math.max(0, w.hi);
  const pad = (hi - lo || 1) * 0.08;
  const yLo = lo - pad;
  const yHi = hi + pad;
  const X = (t) => PL + ((t - x0) / (x1 - x0)) * (W - PL - PR);
  const Y = (v) => PT + (1 - (v - yLo) / (yHi - yLo)) * (H - PT - PB);
  // até ~700 pontos na tela (um por pixel): mantém lacunas e a ponta
  const step = Math.max(1, Math.floor(pts.length / 700));
  const ds = pts.filter((p, i) => i % step === 0 || i === pts.length - 1 || p[3]);
  let solid = "";
  let dashed = "";
  ds.forEach((p, i) => {
    const xy = `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`;
    if (i === 0) {
      solid += `M${xy}`;
      return;
    }
    const prev = ds[i - 1];
    const pxy = `${X(prev[0]).toFixed(1)},${Y(prev[1]).toFixed(1)}`;
    if (p[3]) {
      dashed += `M${pxy}L${xy}`;
      solid += `M${xy}`;
    } else solid += `L${xy}`;
  });
  const y0 = Y(0);
  const area = `M${X(ds[0][0]).toFixed(1)},${y0}${ds.map((p) => `L${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("")}L${X(ds.at(-1)[0]).toFixed(1)},${y0}Z`; // prettier-ignore
  const tk = ticks(x0, x1, ms)
    .map(
      ([t, l, day]) =>
        `<line x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="${PT}" y2="${H - PB}" class="pnlc-grid${day ? " day" : ""}"/><text x="${X(t).toFixed(1)}" y="${H - 6}" text-anchor="middle">${l}</text>`,
    ) // prettier-ignore
    .join("");
  const ev = w.ev
    .map((e) => {
      const x = X(Math.max(e.t, x0)).toFixed(1);
      const tip = e.k === "swap" ? `Carteira trocada às ${when(e.t)}: ${e.d}. Salto de ${sUsd(e.jump, 0)} no patrimônio fora do P&L (não é lucro nem perda).` : `Caixa mudou às ${when(e.t)}: ${sUsd(e.jump, 0)} fora do P&L.`; // prettier-ignore
      return `<g class="pnlc-ev"><title>${esc(tip)}</title><line x1="${x}" x2="${x}" y1="${PT}" y2="${H - PB}"/><text x="${x}" y="${PT - 5}" text-anchor="middle">${e.k === "swap" ? "⇄" : "$"}</text></g>`; // prettier-ignore
    })
    .join("");
  const last = ds.at(-1);
  const tone = w.pnl >= 0 ? "up" : "dn";
  chart = { pts, X, Y, x0, x1 };
  return `<svg viewBox="0 0 ${W} ${H}" class="pnlc-svg" role="img" aria-label="P&L da carteira em US$ de ${when(w.from)} a ${when(w.to)}: ${sUsd(w.pnl, 0)}">
    <defs><clipPath id="pnlc-up"><rect x="0" y="0" width="${W}" height="${y0}"/></clipPath><clipPath id="pnlc-dn"><rect x="0" y="${y0}" width="${W}" height="${H - y0}"/></clipPath></defs>
    ${tk}
    <path d="${area}" class="pnlc-area up" clip-path="url(#pnlc-up)"/><path d="${area}" class="pnlc-area dn" clip-path="url(#pnlc-dn)"/>
    <line x1="${PL}" x2="${W - PR}" y1="${y0}" y2="${y0}" class="pnlc-zero"/>
    <text x="${W - PR + 4}" y="${y0 + 4}" class="pnlc-ax">0</text>
    <text x="${W - PR + 4}" y="${Y(w.hi) + 4}" class="pnlc-ax">${w.hi > 0 ? sUsd(w.hi, 0) : ""}</text>
    <text x="${W - PR + 4}" y="${Y(w.lo) + 4}" class="pnlc-ax">${w.lo < 0 ? sUsd(w.lo, 0) : ""}</text>
    <path d="${solid}" class="pnlc-line up" clip-path="url(#pnlc-up)"/><path d="${solid}" class="pnlc-line dn" clip-path="url(#pnlc-dn)"/>
    ${dashed ? `<path d="${dashed}" class="pnlc-gap"><title>App fechado: P&L estimado com a carteira anterior entre o último preço visto e a volta.</title></path>` : ""}
    ${ev}
    <circle cx="${X(last[0]).toFixed(1)}" cy="${Y(last[1]).toFixed(1)}" r="3.5" class="pnlc-dot ${tone}"/>
    <g class="pnlc-hair" hidden><line y1="${PT}" y2="${H - PB}"/><circle r="3.5"/></g>
  </svg>`;
}

/** Cartão do gráfico (entra na aba P&L). */
export function curveCard(now = Date.now()) {
  const key = WINDOWS.some((x) => x[0] === state.prefs.pnlWin) ? state.prefs.pnlWin : "24h";
  const ms = WINDOWS.find((x) => x[0] === key)[2];
  const all = series(load(), livePt && livePt[0] > now - 10 * 60_000 ? livePt : null);
  const w = windowOf(all, ms, now);
  const tabs = WINDOWS.map(([k, l]) => `<button data-pnl-win="${k}" aria-pressed="${k === key}">${l}</button>`).join(""); // prettier-ignore
  const swaps = w?.ev.filter((e) => e.k === "swap").length ?? 0;
  const head = w
    ? `<div class="pnlc-head"><div><span class="dim">P&L na janela · desde ${when(w.from)}</span><div class="pnl-big ${w.pnl >= 0 ? "up" : "down"}">${sUsd(w.pnl)}${fin(w.pct) ? ` <small>${sgn(w.pct)}${num(Math.abs(w.pct) * 100, 2)}%</small>` : ""}</div></div>
       <div class="pnlc-kpi"><span>máx. <b>${sUsd(w.hi, 0)}</b></span><span>mín. <b>${sUsd(w.lo, 0)}</b></span><span>patrimônio <b>${usd(w.pts.at(-1)[2])}</b></span>${swaps ? `<span title="Trocas de carteira na janela: o salto de patrimônio de cada uma ficou fora do P&L.">⇄ <b>${swaps}</b> troca(s)</span>` : ""}</div></div>
       <p class="pnlc-read dim" aria-live="polite">Passe o dedo ou o mouse na linha para ver o P&L de cada horário.</p>
       ${svg(w, ms)}` // prettier-ignore
    : `<p class="dim">A curva começa na 1ª leitura da carteira com cotação ao vivo e ganha um ponto a cada 2 min com o app aberto (qualquer horário: pré, pregão, pós e noite). Volte em alguns minutos.</p>`; // prettier-ignore
  return `<div class="card pnlc"><div class="pnlc-top"><h3>P&L em US$ <span class="dim">· 24 h e ao longo dos dias</span></h3><div class="seg" role="group" aria-label="Janela do gráfico">${tabs}</div></div>
    ${head}
    <p class="note">Resultado da carteira em dólar, encadeado: entre duas leituras conta só a variação de preço da carteira que você tinha (qtd × preço agora − preço antes). Ao trocar a carteira no meio do dia (operou, importou o BTG Trader, ✎ ou foto nova do BTG), o salto de patrimônio da troca fica FORA da linha e vira o marcador ⇄ (toque para ver o que mudou); a carteira nova rende a partir dali, sem degrau. Mudança de caixa vira $. Trecho tracejado = app fechado (a carteira anterior medida do último preço visto até a volta). Zero = começo da janela.</p></div>`; // prettier-ignore
}

function readAt(e) {
  const svgEl = e.target.closest?.(".pnlc-svg");
  if (!svgEl || !chart) return;
  const box = svgEl.getBoundingClientRect();
  const cx = (e.touches?.[0]?.clientX ?? e.clientX) - box.left;
  const x = (cx / box.width) * W;
  const t = chart.x0 + ((x - PL) / (W - PL - PR)) * (chart.x1 - chart.x0);
  let best = chart.pts[0];
  for (const p of chart.pts) if (Math.abs(p[0] - t) < Math.abs(best[0] - t)) best = p;
  const hair = svgEl.querySelector(".pnlc-hair");
  if (hair) {
    hair.hidden = false;
    const hx = chart.X(best[0]).toFixed(1);
    hair.querySelector("line").setAttribute("x1", hx);
    hair.querySelector("line").setAttribute("x2", hx);
    hair.querySelector("circle").setAttribute("cx", hx);
    hair.querySelector("circle").setAttribute("cy", chart.Y(best[1]).toFixed(1));
  }
  const out = svgEl.closest(".pnlc")?.querySelector(".pnlc-read");
  if (out) out.textContent = `${when(best[0])}: P&L ${sUsd(best[1])} · patrimônio ${usd(best[2])}${best[3] ? " · depois de uma lacuna (app fechado)" : ""}`; // prettier-ignore
}

/** Janela do gráfico e leitura ao passar o dedo/mouse. */
export function initCurve() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-pnl-win]");
    if (!b) return;
    state.prefs.pnlWin = b.dataset.pnlWin;
    savePrefs();
    hooks.render();
  });
  document.addEventListener("mousemove", readAt, { passive: true });
  document.addEventListener("touchmove", readAt, { passive: true });
  document.addEventListener("touchstart", readAt, { passive: true });
}
