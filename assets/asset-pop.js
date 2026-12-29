// Painel comum do detalhe de qualquer ativo, num balão só: cabeçalho (opcional) → gráfico → janelas com a
// rentabilidade de cada uma → faixa do dia e de 52 semanas → liquidez. Usado em Painel, Fluxo, Carteira, Análise e busca.
import { esc, num, pct } from "./format.js";
import { hq } from "./help.js";
import { drawerChart } from "./charts.js";
import { bindPinch, carryZoom, yBounds } from "./chart-zoom.js";
import { nextSessSel, selReturn, sessReturns, sessSpan } from "./sess-window.js";
import { fetchJSON } from "./net.js";
import { barsKey, getBars, peekBars, seriesAnywhere } from "./bars-hub.js";
import { alpha, pal } from "./theme.js";
import { savePrefs, state } from "./state.js";
import { bindChartFull } from "./chart-full.js";
import { INDICATORS, TOOLS, addDrawing, bollinger, drawingsFor, indOn, rsi, rsiLine, shortLab, smaOf, taPlugin, vwapDay } from "./chart-ta.js"; // prettier-ignore
import { ema } from "./ta.js";
import { crossPlugin, crossText, emaCrosses } from "./ema-cross.js";
import { it, nameTip } from "./info-tips.js";
import { CMP_COLORS, CMP_MAX, addCmp, buildCompare, cmpList, commonStart, rebaseAt, withCmp } from "./compare.js"; // prettier-ignore
import { applyCurveVars, colorBtn, curveColor, paletteHtml, pickedColor, withColor } from "./curve-colors.js"; // prettier-ignore
import { mkt } from "./market.js";
import { fetchQuotes, hubQuote, overlayNight, want } from "./quote-hub.js";
import { meanOrNull as mean } from "./num-util.js";
import { chartRsi } from "./rsi-calc.js";
import { MARK as RX_MARK, rsiMarks } from "./raiox.js";
import { rxButton } from "./raiox-hover.js";
import { ifrWindows, ifrWinsHtml, markLegendHtml } from "./ifr-windows.js";
import { SPD, speedChip, speedRead } from "./ifr-speed.js";
import { shortTrend } from "./ifr-trend.js";
import { PROXY } from "./offmarket.js";
import { barBeta, fillEstRsi, withFutureNight, withNightEstimate } from "./index-night.js";
import { nightTrail, noteNight } from "./night-trail.js";
import { nyClock, overnightOpen, usSession } from "./sessions.js";
import { aggregate, barsToCandles, candlePlugin, candleTip, candleTone, dailyCandles, markForming, monthOf, nyDate, periodCandles, pickFrame, sampleAt, weekOf, withLiveBar, withLiveDay } from "./candles.js"; // prettier-ignore

// 1min: o dia em barras de 1 min (day trade); 1D (janela padrão ao abrir, pedido do usuário em 09/12/2026) e 5D: barras de 5 min (intraday), com o
// último preço ao vivo; o resto: fechamentos diários
export const INTRA = { "1min": 1, "1h": 1, "5h": 1, "5min": 5, "15min": 5, "1D": 1, "5D": 5 };
// 15min (19/12/2026, pedido do usuário): sempre velas de 15 min, montadas das barras de 5 min dos últimos 5 pregões
// (a EMA50 já começa aquecida no dia de hoje); abre nas últimas velas que cabem, a pinça mostra o resto.
// 5min (23/12/2026, pedido do usuário): idem, com as próprias barras de 5 min
export const FIXED_SPAN = { "5min": 300, "15min": 900 };
// 1h e 5h (15/12/2026, pedido do usuário: ver só os últimos momentos): barras de 1 min das últimas N horas
export const HOURS = { "1h": 1, "5h": 5 };
const ONE_MIN = (w) => w === "1min" || !!HOURS[w];
// janelas de vela fixa que abrem nas últimas velas que cabem (px por vela)
const FIT_SLOT = { "1min": 6, "5min": 8, "15min": 8 };
export const DEFAULT_WIN = "1D";
export const WINDOWS = [["1min", 1], ["5min", 0], ["15min", 0], ["1h", 0], ["5h", 0], ["1D", 1], ["5D", 5], ["1M", 21], ["3M", 63], ["6M", 126], ["1A", 252], ["2A", 504], ["5A", 1260]]; // prettier-ignore
let current = null; // painel aberto agora (ignora respostas de um painel já fechado)
let bound = false;
let tick = null; // atualização automática do 1D/5D enquanto o painel está aberto
const long = new Map(); // histórico de 5 anos buscado sob demanda: sym -> { dates, close } | Promise

/** Posição (0–1) de x entre lo e hi. */
export const rangePos = (lo, hi, x) =>
  [lo, hi, x].every(Number.isFinite) && hi > lo
    ? Math.min(1, Math.max(0, (x - lo) / (hi - lo)))
    : null;

/** Liquidez pelo volume financeiro médio diário (US$): alta ≥ 100 mi, média ≥ 10 mi, baixa abaixo. */
export function liquidityOf(price, avgVol) {
  if (!(price > 0) || !(avgVol > 0)) return null;
  const dollars = price * avgVol;
  return { dollars, label: dollars >= 1e8 ? "Alta" : dollars >= 1e7 ? "Média" : "Baixa" };
}

const big = (x) =>
  !Number.isFinite(x)
    ? "–"
    : x >= 1e12
      ? `${num(x / 1e12, 2)} tri`
      : x >= 1e9
        ? `${num(x / 1e9, 2)} bi`
        : x >= 1e6
          ? `${num(x / 1e6, 1)} mi`
          : x >= 1e3
            ? `${num(x / 1e3, 1)} mil`
            : num(x, 0);

const isBr = (sym) => /\.SA$/.test(sym);

/** Ficha curta com balão (texto puro; linhas separadas por \n). */
export const apChip = (label, value, tip = "", cls = "") =>
  `<span class="ap-chip${tip ? " tipc" : ""}${cls ? ` ${cls}` : ""}"${tip ? ` role="button" tabindex="0" aria-haspopup="dialog" data-tip="${esc(tip)}"` : ""}><span>${label}</span><b>${value}</b></span>`; // prettier-ignore

function rangeBar(title, lo, hi, x, d) {
  const p = rangePos(lo, hi, x);
  if (p === null)
    return `<div class="ap-range"><div class="lab">${title}</div><div class="muted">sem dado</div></div>`;
  return `<div class="ap-range tipc" role="button" tabindex="0" data-tip="${esc(`${pct(x / lo - 1)} acima da mínima (${num(lo, d)})\n${pct(x / hi - 1)} da máxima (${num(hi, d)})`)}"><div class="lab">${title}</div>
    <div style="position:relative;height:8px;border-radius:4px;background:linear-gradient(90deg,var(--sell),var(--wait),var(--buy));opacity:.85;margin:10px 0 4px">
      <div title="atual" style="position:absolute;left:calc(${(p * 100).toFixed(1)}% - 2px);top:-5px;width:4px;height:18px;border-radius:2px;background:var(--text)"></div></div>
    <div style="display:flex;justify-content:space-between;font-family:var(--mono);font-size:.8rem"><span>${num(lo, d)}</span><b>${num(x, d)}</b><span>${num(hi, d)}</span></div></div>`;
}

/** Cotação de reserva a partir das barras diárias (ativo fora do universo ao vivo, ex.: ticker colado na Análise). */
export function quoteFromBars(bars, marketCap = null) {
  const n = bars?.c?.length ?? 0;
  if (n < 2) return null;
  const y = (a) => a.slice(-252).filter(Number.isFinite);
  const vol = (k) => mean(bars.v.slice(-k).filter((x) => x > 0));
  return {
    fb: true,
    dh: bars.h.at(-1),
    dl: bars.l.at(-1),
    h52: n > 200 ? Math.max(...y(bars.h)) : null,
    l52: n > 200 ? Math.min(...y(bars.l)) : null,
    v: bars.v.at(-1) > 0 ? bars.v.at(-1) : null,
    av: vol(10),
    av3: vol(63),
    mc: marketCap,
  };
}

/**
 * Rentabilidade de cada janela pelos fechamentos diários (último ÷ fechamento de n pregões atrás − 1).
 * live = cotação ao vivo { p, pc }: no 1D usa preço ÷ fechamento anterior. Janela sem histórico: null. Pura.
 */
export function windowReturns(close, live = null) {
  const c = (close ?? []).filter(Number.isFinite);
  const last = Number.isFinite(live?.p) && live.p > 0 ? live.p : c.at(-1);
  const out = {};
  for (const [l, n] of WINDOWS) {
    if (HOURS[l] || FIXED_SPAN[l])
      out[l] = null; // medida no gráfico (barras intraday), não nos fechamentos diários
    else if ((l === "1D" || l === "1min") && live?.p > 0 && live?.pc > 0)
      out[l] = live.p / live.pc - 1;
    else {
      // "5 anos" da fonte costuma vir com alguns pregões a menos: aceita até 3% de falta (usa o 1º preço)
      const base = c.length > n ? c.at(-1 - n) : c.length >= n * 0.97 ? c[0] : null;
      out[l] = base > 0 && last > 0 ? last / base - 1 : null;
    }
  }
  return out;
}

/**
 * Preço ao vivo ou não. Ao vivo = pregão regular aberto e cotação com menos de 20 min. Senão, o horário do
 * último preço (da cotação ou do último ponto do gráfico). Pura.
 */
export function priceStatus(q, lastLabel = null, nowSec = Date.now() / 1000) {
  if (q?.ms === "REGULAR" && Number.isFinite(q.t) && nowSec - q.t < 20 * 60 && q.p > 0)
    return { live: true, text: "live" };
  if (Number.isFinite(q?.t) && q.t > 0) {
    const when = new Date(q.t * 1000).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); // prettier-ignore
    return { live: false, text: `Último preço: ${when}` };
  }
  if (lastLabel) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lastLabel);
    return { live: false, text: `Último preço: ${m ? `${m[3]}/${m[2]}/${m[1]}` : lastLabel}` };
  }
  return { live: false, text: "" };
}

const liveHtml = (st) =>
  st.live
    ? `<span class="ap-live on"><i></i>live</span>`
    : `<span class="ap-live">${esc(st.text)}</span>`;

const retHtml = (r) => (r === null || r === undefined ? "–" : pct(r, Math.abs(r) >= 1 ? 0 : 1));
const retCls = (r) => (r === null || r === undefined ? "" : r >= 0 ? "pos" : "neg");

/** HTML do painel (um balão só). local = { dates, close } já no app (pode ser curto); fb = cotação de reserva; head = topo do balão. */
export function assetPanelHtml(sym, local, fb = null, head = "") {
  const live = quoteOf(sym) ?? {};
  // o ao vivo manda; a reserva só preenche o que o ao vivo não trouxe
  const q = { ...live };
  for (const [key, v] of Object.entries(fb ?? {}))
    if (q[key] === undefined || q[key] === null) q[key] = v;
  const c = local?.close ?? [];
  const price = q.p ?? c.at(-1) ?? null;
  const d = price !== null && price < 10 ? 4 : 2;
  const last252 = c.slice(-252);
  const h52 = q.h52 ?? (last252.length > 200 ? Math.max(...last252) : null);
  const l52 = q.l52 ?? (last252.length > 200 ? Math.min(...last252) : null);
  const avg = q.av3 ?? q.av ?? null;
  // índice (^), futuro/moeda (=): volume não é dinheiro negociado num papel, então sem giro nem nota de liquidez
  const tradable = !/^\^|=/.test(sym);
  const liq = tradable ? liquidityOf(price, avg) : null;
  const rel = q.v > 0 && q.av > 0 ? q.v / q.av : null;
  const hasVol = avg > 0 || q.v > 0;
  const lq = chartQuote(sym); // botões das janelas = mesma variação do preço grande
  const rets = windowReturns(c, lq?.p > 0 ? lq : null);
  const st = priceStatus(live, local?.dates?.at(-1));
  const wins = WINDOWS.map(
    ([l]) =>
      `<button data-ap-win="${l}" aria-pressed="${l === DEFAULT_WIN}"><span>${l}</span><b class="${retCls(rets[l])}" data-ap-ret="${l}">${retHtml(rets[l])}</b></button>`,
  ).join("");
  const on = indOn(state.prefs);
  const inds = INDICATORS.map(
    ([k, l]) =>
      `<span class="ap-indw"><button class="ap-ind" data-ap-ind="${k}" aria-pressed="${!!on[k]}">${l}</button>${colorBtn(k, l, colOf(k))}</span>`,
  ).join("");
  const tools = TOOLS.map(
    ([k, l, t]) =>
      `<button class="ap-tool" data-ap-tool="${k}" aria-pressed="${k === ta.tool}" title="${esc(t)}" aria-label="${esc(l)}">${GLYPH[k]}</button>`,
  ).join("");
  // liquidez: uma ficha; volumes, giro e a regra no balão
  const liqTip = hasVol
    ? [
        `Volume hoje: ${big(q.v)}${rel === null ? "" : ` (${num(rel, 2)}x a média)`}`,
        `Média 10 dias: ${big(q.av)} · 3 meses: ${big(q.av3)}`,
        ...(tradable ? [`Giro médio diário: ${liq ? `US$ ${big(liq.dollars)}` : "–"}`, "Alta ≥ US$ 100 mi/dia, média ≥ US$ 10 mi; baixa: spread largo e ordens grandes mexem no preço."] : ["Índice, futuro ou moeda: volume agregado do mercado; para liquidez, veja o ETF correspondente."]), // prettier-ignore
      ].join("\n")
    : "Sem volume negociado (índice, taxa ou moeda).";
  const liqChips = [
    apChip("Liquidez", liq ? liq.label : hasVol ? big(avg) : "–", liqTip, liq ? `liq-${liq.label === "Alta" ? "hi" : liq.label === "Média" ? "md" : "lo"}` : ""), // prettier-ignore
    rel !== null ? apChip("Vol. hoje", `${num(rel, 1)}x`, `Volume de hoje ÷ média de 10 dias (parcial durante o pregão).\nHoje: ${big(q.v)} · média: ${big(q.av)}`) : "", // prettier-ignore
    q.mc && !head ? apChip("Valor de mercado", `US$ ${big(q.mc)}`) : "",
  ].join("");
  return `<div class="card ap" data-ap="${esc(sym)}">
    <div class="ap-top"><div class="ap-price" id="apPrice" data-sym="${esc(sym)}">${priceHtml(price, q.pc ?? (c.length > 1 ? c.at(-2) : null))}</div><span id="apLive">${liveHtml(st)}</span></div>
    <div class="ap-chips ap-spd"><span class="ap-chip tipc" id="apSpeed" role="button" tabindex="0" aria-haspopup="dialog" data-tip="${esc(speedChip(null, "loading").tip)}"><span>Velocidade (10 min${isBr(sym) ? " · atraso de ~15 min" : ""})</span><b>calculando…</b></span></div>
    ${head ? `<div class="ap-head">${head}</div>` : ""}
    <div class="ap-bar"><div class="ap-ctl">
      <div class="ap-ta"><button type="button" class="ap-ctl-btn" data-ap-tamenu="curves" aria-expanded="false" aria-haspopup="true">${CANDLE_SVG}<span>Curvas</span> ▾</button>
        <div class="ap-ta-menu" data-menu="curves" hidden>
          <div class="ap-ta-h">Preço</div><div class="ap-inds" role="radiogroup" aria-label="Tipo do gráfico de preço"><span class="ap-indw"><button class="ap-ind" data-ap-ptype="line" aria-pressed="${!candleOn()}">Linha</button>${colorBtn("price", "Linha do preço", priceDot())}</span><button class="ap-ind" data-ap-ptype="candle" aria-pressed="${candleOn()}">Velas</button></div>
          <div class="ap-ta-h">Curvas (nome mostra ou esconde; bolinha troca a cor)</div><div class="ap-inds" role="group" aria-label="Curvas">${inds}</div><div class="cv-pal" data-cv-pal="curves" hidden></div>
        </div></div>
      <div class="ap-ta"><button type="button" class="ap-ctl-btn" data-ap-tamenu="tools" aria-expanded="false" aria-haspopup="true">${GLYPH.t}<span>Ferramentas</span> ▾</button>
        <div class="ap-ta-menu" data-menu="tools" hidden>
          <div class="ap-ta-h">Ferramentas</div><div class="ap-tools" role="toolbar" aria-label="Ferramentas de análise técnica">${tools}<button class="ap-tool" data-ap-clear title="Apagar os desenhos deste ativo" aria-label="Apagar desenhos">${GLYPH.x}</button></div>
        </div></div>
      <button type="button" class="ap-ctl-btn" data-ap-cmp-tg aria-expanded="${cmpOpen}" title="Comparar com até ${CMP_MAX} ativos (todos partem do mesmo ponto da janela)">＋<span>Comparar</span></button>
      ${rxButton(sym)}
    </div><span class="ap-legend" id="apLegend"></span></div>
    <div class="ap-cmp" id="apCmpBox"${cmpOpen || cmpList(state.prefs, sym).length ? "" : " hidden"}><div class="ap-cmp-chips" id="apCmpChips">${cmpChipsHtml(sym)}</div><div class="cv-pal" data-cv-pal="cmp" hidden></div>
      <form class="ap-cmp-form" data-ap-cmp-form${cmpOpen ? "" : " hidden"}><input name="t" type="text" placeholder="Tickers: QQQ, SMH, NVDA" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Tickers para comparar"><button type="submit" class="btn">Adicionar</button><small class="muted" data-ap-cmp-msg>até ${CMP_MAX} · todos partem do 1º ponto da janela</small></form></div>
    <div class="ap-wins" role="group" aria-label="Janela e rentabilidade">${wins}</div>
    <div class="ap-sess" id="apSess" role="group" aria-label="Sessão e zoom" hidden></div>
    <div class="ap-plot">
      <div class="ap-charts">
        <div class="chart-box ap-main"><canvas id="apChart"></canvas></div>
        <div class="chart-box ap-rsi" id="apRsiBox"${on.rsi ? "" : " hidden"}><canvas id="apRsi"></canvas></div>
      </div>
    </div>
    <div class="ap-rsi-read" id="apRsiRead" data-keep${on.rsi ? "" : " hidden"}></div>
    <div class="ap-ifrx" id="apIfrX"${on.rsi ? "" : " hidden"}><div id="apIfrWins" data-keep></div>${markLegendHtml(state.prefs?.apMarkLeg === true)}</div>
    <p class="note" id="apNote">Com médias de 50 e 200 dias.</p>
    <div class="ap-sec ap-ranges">
      ${rangeBar(live.dl == null && q.fb ? "Faixa do último pregão" : "Faixa do dia", q.dl, q.dh, price, d)}
      ${rangeBar(`Faixa de 52 semanas ${hq("range52", { sym, price, h52, l52 })}`, l52, h52, price, d)}
      <div class="ap-chips">${liqChips}</div>
    </div>
  </div>`;
}

const GLYPH = {
  cross: '<svg viewBox="0 0 24 24"><path d="M12 4v16M4 12h16"/></svg>',
  h: '<svg viewBox="0 0 24 24"><path d="M3 12h18"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>',
  t: '<svg viewBox="0 0 24 24"><path d="M4 19 20 5"/><circle cx="7" cy="16.4" r="1.8" fill="currentColor"/><circle cx="16" cy="8.5" r="1.8" fill="currentColor"/></svg>',
  r: '<svg viewBox="0 0 24 24"><path d="M5 19V6h14M8 6v3M11 6v3M14 6v3M17 6v3"/></svg>',
  f: '<svg viewBox="0 0 24 24"><path d="M4 5h16M6 9.5h14M8 13h12M10 16.5h10M4 20h16"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
}; // prettier-ignore

// ferramenta ativa e régua (efêmeras); o plugin do gráfico aberto
const ta = { tool: "cross", ruler: null, plugin: null, sym: null };

/** Atualiza a rentabilidade de cada janela (depois de chegar o histórico longo). */
function paintReturns(sym, close) {
  const live = chartQuote(sym); // a mesma cotação do preço grande (pré/pós e base certa no modo Off)
  const rets = windowReturns(close, live?.p > 0 ? live : null);
  for (const el of document.querySelectorAll("#drawerBody [data-ap-ret]")) {
    const r = rets[el.dataset.apRet];
    el.textContent = retHtml(r);
    el.className = retCls(r);
  }
}

/** Preço grande e variação do dia (sobre o fechamento anterior), no topo do painel. */
function priceHtml(p, pc) {
  if (!(p > 0)) return `<span class="ap-px muted">–</span>`;
  const ch = pc > 0 ? p / pc - 1 : null;
  const d = p < 10 ? 4 : 2;
  return `<span class="ap-px">${num(p, d)}</span>${ch === null ? "" : `<span class="ap-chg ${ch >= 0 ? "pos" : "neg"}">${ch >= 0 ? "▲" : "▼"} ${pct(ch, 2)}${pc > 0 ? ` <span class="muted">(${p - pc >= 0 ? "+" : "−"}${num(Math.abs(p - pc), d)})</span>` : ""}</span>`}`; // prettier-ignore
}

/**
 * Atualiza o preço grande. Com cotação, SEMPRE a cotação (o mesmo preço e variação das tabelas); o último ponto
 * do intradiário (p, pc) só entra quando o ativo não tem cotação nenhuma.
 */
function paintPrice(sym, p = null, pc = null) {
  const el = document.getElementById("apPrice");
  if (!el || el.dataset.sym !== sym) return;
  const q = chartQuote(sym); // pré/pós/noite mais novo que o regular entra no preço grande
  const price = q?.p > 0 ? q.p : p;
  const prev = q?.p > 0 ? (q.pc ?? null) : pc;
  if (price > 0) {
    const h = priceHtml(price, prev);
    if (el.innerHTML === h) return; // repintado a cada 1 s: só mexe no DOM quando o preço muda
    el.innerHTML = h;
    paintReturns1D(sym);
  }
}

/** Botões 1min e 1D = a mesma variação do preço grande (cotação). */
function paintReturns1D(sym) {
  const q = chartQuote(sym);
  if (!(q?.p > 0 && q?.pc > 0)) return;
  const r = q.p / q.pc - 1;
  for (const el of document.querySelectorAll(
    '#drawerBody [data-ap-ret="1D"], #drawerBody [data-ap-ret="1min"]',
  )) {
    el.textContent = retHtml(r);
    el.className = retCls(r);
  }
}

/**
 * Cotação ÚNICA do painel: a mesma que as tabelas usam (canal ao vivo do app, depois mercado inteiro, depois a
 * central de cotações). Preço, variação do dia, janela 1D e linha "Fechamento anterior" saem todos dela.
 */
export const quoteOf = (sym) =>
  overlayNight(state.live?.quotes?.[sym] ?? mkt.quotes?.[sym], sym) ?? hubQuote(sym) ?? null;

const nyDay = (sec) => nyClock(sec * 1000).date;

/**
 * Preço mais novo para o FIM do gráfico: regular, pré/pós (xp/xt) ou sessão noturna 20h–4h NY (night), o que for
 * mais recente; pc segue o fechamento oficial. Pura. q = cotação; n = { xp, at(ms) } da noite.
 */
export function latestQuote(q, n = null) {
  if (!q && !n) return null;
  // no pré e na noite o pc do Yahoo ainda é de dois pregões atrás: a referência é o último fechamento regular
  // modo Off: p pode ser o preço ESTIMADO pelo futuro e o fechamento real fica em regP (14/12/2026: o QQQ mostrava
  // 643,41 +0,07% contra o estimado 642,95, e o certo era +0,44% contra o fechamento de sexta, 640,57)
  const reg =
    n?.regP > 0 ? n.regP : q?.regP > 0 ? q.regP : q?.xr > 0 ? q.xr : q?.p > 0 ? q.p : null;
  // preço de um dia NOVO (pré da segunda contra o pregão de sexta): o pc do Yahoo está velho, a base é o regular
  const newDay = (t) => q?.regT > 0 && nyDay(t) > nyDay(q.regT);
  let best = q?.p > 0 ? { p: q.p, t: q.t ?? 0, pc: q.regP > 0 && newDay(q.t ?? 0) ? reg : (q.pc ?? null) } : null; // prettier-ignore
  if (q?.xp > 0 && q?.xt > 0 && (!best || q.xt > best.t))
    best = { p: q.xp, t: q.xt, pc: q.xk === "pre" || q.xk === "night" ? reg : (q.pc ?? null) };
  if (n?.xp > 0 && n?.at > 0 && (!best || n.at / 1000 > best.t))
    best = { p: n.xp, t: Math.floor(n.at / 1000), pc: n.regP ?? reg };
  return best ? { ...q, p: best.p, t: best.t, pc: best.pc } : q;
}

// sessão noturna do ativo aberto (fora da carteira o canal não traz): api/quotes?night=, no máximo 1x/min
const nightOne = new Map();
async function loadNight(sym) {
  if (!overnightOpen() || !/^[A-Z]{1,5}(-[A-Z])?$/.test(sym)) return null;
  const held = state.night?.q?.[sym];
  if (held) return { ...held, at: state.night.at };
  const c = nightOne.get(sym);
  if (c && Date.now() - c.fetched < 60000) return c.n;
  try {
    const r = await fetchJSON(`api/quotes?night=${encodeURIComponent(sym)}`);
    const v = r.night?.[sym];
    const n = v?.xp > 0 ? { ...v, at: Date.parse(r.fetched_at) || Date.now() } : null;
    nightOne.set(sym, { n, fetched: Date.now() });
    if (n) noteNight({ [sym]: n }, n.at); // trilha da noite para o gráfico
    return n;
  } catch {
    return c?.n ?? null;
  }
}
const chartQuote = (sym) => {
  const c = nightOne.get(sym)?.n;
  const h = state.night?.q?.[sym] ? { ...state.night.q[sym], at: state.night.at } : null;
  return latestQuote(quoteOf(sym), overnightOpen() ? (h ?? c) : null);
};

/** Selo live / horário do último preço. */
function paintLive(sym, lastLabel) {
  const el = document.getElementById("apLive");
  if (el) el.innerHTML = liveHtml(priceStatus(chartQuote(sym), lastLabel));
}

/** Legenda do gráfico com cor de cada linha e o "?" das médias. items = [label, cor, chaveDeAjuda?, ctx?]. */
function paintLegend(items) {
  const el = document.getElementById("apLegend");
  if (!el) return;
  el.innerHTML = items
    .map(
      ([l, color, key, ctx, dash]) =>
        `<span><i style="border-top:2px ${dash ? "dashed" : "solid"} ${color}"></i>${esc(l)}${key ? hq(key, ctx) : ""}</span>`,
    )
    .join("");
}

// Rótulos de hora no fuso do APARELHO (Brasília para o usuário), não no da bolsa: 05:41 de NY lido como
// hora local parecia "IFR parado há 2 h" (14/12/2026). `gmt` segue só para o corte de dias/sessões.
const two = (n) => String(n).padStart(2, "0");
const HM = () => (t) => {
  const d = new Date(t * 1000);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};
const DHM = () => (t) => {
  const d = new Date(t * 1000);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`;
};

/**
 * Série intraday da janela: últimos `days` pregões das barras de 5 min, com o preço ao vivo no fim
 * (se for mais novo que a última barra). Horário do pregão (fuso da bolsa). Função pura (testada).
 */
export function intradaySeries(j, days, live = null, nowSec = Date.now() / 1000) {
  const b = j?.bars;
  if (!b?.t?.length) return null;
  const gmt = j.gmtoffset ?? 0;
  // futuro: a sessão da CME abre às 18:00 de NY e já é o pregão do dia seguinte (como no Investing); com o dia do
  // calendário o 1D começava à meia-noite e a ficha "Pregão" media desde ali (14/12/2026: 0,0% × +0,42%)
  const fut = !!j.fut || /=F$/.test(j.symbol ?? "");
  const shift = fut ? 6 * 3600 : 0;
  const day = (t) => Math.floor((t + gmt + shift) / 86400);
  const keep = [...new Set(b.t.map(day))].slice(-days);
  // 1D com pré/pós: como no Investing, entra também o pós-mercado da véspera (a noite antes do pré de hoje)
  const eve = days === 1 && b.s ? [...new Set(b.t.map(day))].at(-2) : null;
  const idx = b.t
    .map((t, i) => i)
    .filter((i) => keep.includes(day(b.t[i])) || (eve != null && day(b.t[i]) === eve && (b.s[i] === "post" || (b.s[i] === "night" && (((b.t[i] + gmt) % 86400) + 86400) % 86400 >= 72000)))); // prettier-ignore
  const t = idx.map((i) => b.t[i]);
  const c = idx.map((i) => b.c[i]);
  const sess = b.s ? idx.map((i) => b.s[i]) : null;
  // preço ao vivo no fim: com horário da cotação, entra sempre que for mais novo que a última barra (inclui a
  // sessão noturna 20h–4h de NY, que o Yahoo não dá em barras); sem horário, só no mesmo dia da última barra.
  const lt = live?.t > 0 ? live.t : nowSec;
  if (
    Number.isFinite(live?.p) &&
    live.p > 0 &&
    lt - t.at(-1) > 60 &&
    (live?.t > 0 || day(lt) === day(t.at(-1)))
  ) {
    const h = ((((lt + gmt) % 86400) + 86400) % 86400) / 3600;
    t.push(Math.floor(lt));
    c.push(live.p);
    // futuro não tem "noite": é o pregão da CME; índice com a noite estimada pelo futuro segue a sessão da última barra
    sess?.push(!fut && !j.est && (h >= 20 || h < 4) ? "night" : sess.at(-1));
  }
  // referência: fechamento regular anterior ao 1º pregão mostrado (no 1D = fechamento de ontem)
  const first = b.t.findIndex((x) => day(x) === keep[0]);
  let prev = first - 1; // o pós da véspera mostrado não é referência: volta até o último fechamento regular
  while (prev >= 0 && b.s && b.s[prev] !== "reg") prev--;
  // 1D com cotação: a linha "Fechamento anterior" é o fechamento oficial da cotação (o mesmo das tabelas)
  const ref =
    days === 1 && live?.pc > 0
      ? live.pc
      : prev >= 0
        ? b.c[prev]
        : days === 1
          ? (j.prev_close ?? c[0])
          : c[0];
  const fmt = days === 1 ? HM(gmt) : DHM(gmt);
  return {
    labels: t.map(fmt),
    t,
    idx, // índices das barras usadas (as velas saem das mesmas barras)
    close: c,
    sess,
    ref,
    // último fechamento regular antes do 1º dia mostrado (base do pré); futuro no 1D: o ajuste anterior (pc)
    // ação no 1D com fechamento oficial anterior ao dia mostrado (regP do modo Off): ele, não a barra das 15:55,
    // que perde o leilão de fechamento (QQQ 640,41 × 640,57); assim a ficha Pré = preço grande
    regRef:
      fut && days === 1 && live?.pc > 0
        ? live.pc
        : !fut && days === 1 && live?.regP > 0 && live?.regT > 0 && day(live.regT) < keep[0]
          ? live.regP
          : prev >= 0
            ? b.c[prev]
            : null,
    live: c.length > idx.length,
    days: keep.length,
  };
}

// barras de 5 min pela central de barras (a mesma do radar técnico): revalida na virada da barra; o preço ao
// vivo entra no fim da série (intradaySeries). Erro: fica com as barras anteriores.
function loadIntra(sym, force = false, iv = null) {
  const key = barsKey({ symbol: sym, prepost: true, iv });
  return getBars(key, { force }).catch(() => peekBars(key)?.data ?? null);
}

/** Futuro exato de um índice dos EUA (^NDX → NQ=F), para preencher a noite do gráfico; senão null. */
const nightFut = (sym) =>
  /^\^/.test(sym) && PROXY[sym]?.[2] && /=F$/.test(PROXY[sym][0]) ? PROXY[sym][0] : null;

/** Ação/ETF dos EUA (tem sessão noturna 20h–4h NY no BTG/corretoras 24 h). */
const isUsEq = (sym) => /^[A-Z]{1,5}(-[A-Z])?$/.test(sym);
const NIGHT_FUTS = ["ES=F", "NQ=F"];
const MIN_R = 0.5; // correlação mínima com o futuro para o caminho da noite seguir ele

/**
 * Barras do gráfico intradiário: as do ativo; índice com futuro = vãos fora do pregão pelo futuro; ação/ETF = a
 * noite (20h–4h NY) pelos negócios noturnos vistos pelo app, com o caminho entre eles pelo futuro × beta.
 */
async function loadChartBars(sym, iv) {
  const j = await loadIntra(sym, false, iv);
  if (!j) return j;
  const fs = nightFut(sym);
  if (fs) return withFutureNight(j, await loadIntra(fs, false, iv), chartQuote(sym), fs);
  if (!isUsEq(sym)) return j;
  // futuro que mais acompanha o ativo no pregão (S&P ou Nasdaq), com o beta medido nas próprias barras
  const fs2 = await Promise.all(NIGHT_FUTS.map((s) => loadIntra(s, false, iv)));
  let best = null;
  fs2.forEach((fj, i) => {
    const b = barBeta(j, fj);
    if (b && b.r >= MIN_R && (!best || b.r > best.b.r)) best = { fj, b, sym: NIGHT_FUTS[i] };
  });
  const m = withNightEstimate(j, best?.fj ?? null, best?.b.k ?? 1, nightTrail(sym));
  return m.nightEst === "fut" ? { ...m, nightFut: `${best.sym} × ${num(best.b.k, 1)}` } : m;
}

const EXT_COLOR = (k) =>
  k === "pre" ? pal().info : k === "post" || k === "night" ? pal().violet : undefined;

const TOUCH = "#8c9bff"; // periwinkle: a mão (desenhos do usuário), como no pêndulo
/** Cor da curva: a escolhida pelo usuário (prefs.apCol) ou a padrão do tema. */
const colOf = (k) => curveColor(state.prefs, k);

/** Plugin de análise técnica do gráfico aberto (mira, régua lateral, desenhos). */
function taFor(sym, mode, labels, close, ref, d) {
  ta.sym = sym;
  const ctx = {
    labels,
    close,
    ref,
    decimals: d,
    mode,
    get ruler() {
      return ta.ruler;
    },
    set ruler(v) {
      ta.ruler = v;
    },
    tool: () => ta.tool,
    drawings: () => drawingsFor(state.prefs.apDraw, sym, mode),
    onDone: (dr) => {
      state.prefs.apDraw = addDrawing(state.prefs.apDraw, sym, dr);
      savePrefs();
    },
    avg: () => {
      const r = state.valuation?.rows?.find((x) => x.sym === sym);
      return r?.avg > 0 && r.qty ? r.avg : null;
    },
    colors: () => {
      const p = pal();
      return { ...p, touch: TOUCH, cross: p.text3, cost: p.text2, buyVeil: alpha(p.buy, 0.09), sellVeil: alpha(p.sell, 0.09) }; // prettier-ignore
    },
  };
  ta.plugin = taPlugin(ctx);
  ta.ctx = ctx;
  return ta.plugin;
}

/**
 * Zonas do IFR atrás da linha: sobrecompra (70–100) em vermelho, sobrevenda (0–30) em verde, com rótulos
 * curtos dentro das zonas. Painel baixo (< 90 px, celular deitado/tela cheia) fica só com os rótulos curtos.
 */
function rsiZones(p) {
  return {
    id: "rsiZones",
    beforeDatasetsDraw(ch) {
      const { ctx, chartArea: a, scales } = ch;
      if (!a || !scales.y) return;
      const y = (v) => scales.y.getPixelForValue(v);
      const band = (from, to, col) => {
        ctx.fillStyle = alpha(col, 0.16);
        ctx.fillRect(a.left, Math.min(y(from), y(to)), a.right - a.left, Math.abs(y(to) - y(from)));
      };
      ctx.save();
      band(100, 70, p.sell);
      band(30, 0, p.buy);
      const h = a.bottom - a.top;
      const w = a.right - a.left;
      const short = h < 90;
      ctx.font = `600 ${short ? 10 : 11}px ${p.ui || "system-ui, sans-serif"}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const x = a.left + 6;
      const fh = short ? 10 : 11;
      const labs = []; // caixas dos rótulos: as marcas do IFR não passam por cima (texto nunca cruza texto)
      const put = (txt, tx, ty, base = "middle") => {
        ctx.fillText(txt, tx, ty);
        const w2 = ctx.measureText(txt).width;
        const x1 = ctx.textAlign === "right" ? tx - w2 : tx;
        const y1 = base === "bottom" ? ty - fh : ty - fh / 2;
        labs.push({ x1, x2: x1 + w2, y1, y2: y1 + fh });
      };
      ctx.fillStyle = p.sell;
      put("Sobrecompra >70", x, y(85));
      ctx.fillStyle = p.buy;
      put("Sobrevenda <30", x, y(15));
      if (!short) {
        ctx.fillStyle = p.text3;
        put("Neutra", x, y(60));
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        put(w >= 260 ? "50 · alta acima / baixa abaixo" : "50", a.right - 6, y(50) - 2, "bottom");
      }
      ch.$zoneLabs = labs;
      ctx.restore();
    },
  };
}

/**
 * Marcas da curva do IFR iguais às do Raio X (16/12/2026, pedido do usuário): ↑/↓ cruzou 50, ▲ saiu da sobrevenda,
 * ▽ entrou em sobrevenda, △ entrou em sobrecompra, ▼ saiu da sobrecompra, ★ recuo na faixa de alta, ✕ repique na
 * faixa de baixa, FS failure swing e a divergência como linha. Só barras confirmadas (a provisória não marca).
 * Mesmas regras do Raio X (`rsiMarks` em assets/raiox.js); descrição, não sinal.
 */
const MARK_GAP = 13; // px entre marcas
const MARK_PRI = { pullback: 1, bounce: 1, "os-out": 2, "ob-out": 2, "os-in": 2, "ob-in": 2, x50up: 3, x50dn: 3 }; // prettier-ignore
function rsiMarksPlugin(mk, r, p) {
  return {
    id: "rsiMarks",
    afterDatasetsDraw(ch) {
      const { ctx, chartArea: a, scales } = ch;
      if (!a || !scales.x || !scales.y || !mk) return;
      const col = (t) => (t === "up" ? p.buy : t === "dn" ? p.sell : p.text2);
      const X = (i) => scales.x.getPixelForValue(i);
      const Y = (v) => scales.y.getPixelForValue(v);
      const inA = (x) => x >= a.left - 1 && x <= a.right + 1;
      const labs = ch.$zoneLabs ?? [];
      ctx.save();
      ctx.beginPath();
      ctx.rect(a.left, a.top - 8, a.right - a.left, a.bottom - a.top + 16);
      ctx.clip();
      for (const d of mk.divs) {
        const x1 = X(d.i1);
        const x2 = X(d.i2);
        if (!inA(x1) && !inA(x2)) continue;
        ctx.strokeStyle = col(d.tone);
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x1, Y(r[d.i1]));
        ctx.lineTo(x2, Y(r[d.i2]));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // espaço mínimo entre marcas: as mais importantes e as mais recentes primeiro; aproximar mostra as outras
      const cand = [];
      for (const x of mk.fs) if ((x.conf ?? x.C) != null) cand.push({ i: x.conf ?? x.C, txt: "FS", tone: x.tone, pri: 0, small: true }); // prettier-ignore
      for (const e of mk.events) cand.push({ i: e.i, txt: RX_MARK[e.kind], tone: e.tone, pri: MARK_PRI[e.kind] ?? 3 }); // prettier-ignore
      cand.sort((a, b) => a.pri - b.pri || b.i - a.i);
      const kept = [];
      const drawn = []; // o que foi desenhado (conferência)
      ch.$marks = drawn;
      for (const c of cand) {
        const x0 = X(c.i);
        if (!inA(x0) || !Number.isFinite(r[c.i]) || kept.some((k) => Math.abs(k - x0) < MARK_GAP)) continue; // prettier-ignore
        const x = Math.max(a.left + 6, Math.min(a.right - 6, x0)); // marca da borda inteira dentro do quadro
        const y = Y(r[c.i]) + (c.tone === "up" ? 10 : -10); // alta embaixo da linha, baixa em cima: não tapa a curva
        const hw = c.small ? 7 : 6;
        if (labs.some((b) => x + hw > b.x1 - 1 && x - hw < b.x2 + 1 && y + 7 > b.y1 - 1 && y - 7 < b.y2 + 1)) continue; // prettier-ignore
        kept.push(x0);
        drawn.push({ i: c.i, txt: c.txt, x, y });
        ctx.font = `700 ${c.small ? 9 : 12}px ${p.ui || "system-ui, sans-serif"}`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = p.bg || "#000";
        ctx.strokeText(c.txt, x, y);
        ctx.fillStyle = col(c.tone);
        ctx.fillText(c.txt, x, y);
      }
      ctx.restore();
    },
  };
}

/** Texto das marcas da barra no balão do IFR. */
function marksAt(mk, i) {
  if (!mk) return [];
  const out = mk.events.filter((e) => e.i === i).map((e) => `${RX_MARK[e.kind]} ${e.text}`);
  for (const x of mk.fs) if ((x.conf ?? x.C) === i) out.push(`FS ${x.text}`);
  for (const d of mk.divs) if (d.i2 === i) out.push(`╌ ${d.text}`);
  return out;
}

/** Nome do tempo gráfico (s). O IFR 14 é calculado nas velas/barras da janela aberta (`current.tf`). */
const spanTf = (s) => (s >= 7200 ? `${s / 3600} h` : `${s / 60} min`);

/** Linha única do último IFR embaixo do painel (índice, tempo gráfico, valor e contexto do IFR inteligente). */
function paintRsiRead(r, on, { est = null, partial = false } = {}) {
  const el = document.getElementById("apRsiRead");
  if (!el) return;
  let last = null;
  let seenEst = false;
  // o número é o da última barra REAL fechada (igual à faixa de janelas); a noite estimada fica só na curva
  for (let i = r.length - 1; i >= 0 && last == null; i--)
    if (Number.isFinite(r[i])) {
      if (est?.[i]) seenEst = true;
      else last = r[i];
    }
  // só barras estimadas na janela (índice de madrugada no 1D): mostra o valor delas e diz que é estimado
  const onlyEst = seenEst && last == null;
  if (onlyEst) last = r.findLast(Number.isFinite);
  const more = `${onlyEst ? " Estimado pelo futuro: mercado fechado." : seenEst ? " O fim da curva é estimado pelo futuro e fica fora deste número." : ""}${partial && !onlyEst ? " Cálculo parcial, aguardando as barras do IFR." : ""}`; // prettier-ignore
  const tf = current?.tf ?? "5 min";
  const b = state.rsiBrief?.[current?.sym]; // IFR inteligente (Carteira › Alocação), se o ativo é acompanhado
  const rd = on
    ? rsiLine(last, tf, / min$/.test(tf) && tf !== "60 min" ? b : null)
    : { zone: null, text: "" };
  el.hidden = !rd.zone;
  if (!rd.zone) return;
  el.dataset.z = rd.zone;
  el.innerHTML = `<span class="ap-rsi-dot" aria-hidden="true"></span><span>${esc(rd.text + more)}</span>${it(`IFR 14 (índice de força relativa, 0 a 100) no tempo desta janela (${tf}): cada janela calcula o seu, nas velas ou barras que mostra. Força das altas contra as quedas nas últimas 14 barras.${tf === "1 min" ? " (A faixa abaixo mostra o IFR 9 no 1m, o mesmo da aba IFR; por isso o número difere.)" : ""} Acima de 70 = sobrecompra; abaixo de 30 = sobrevenda; acima de 50 os compradores dominam. A tendência de 60 min vem do IFR inteligente (Carteira › Alocação), quando o ativo é acompanhado; "a confirmar" = ainda sem 2 barras de confirmação. Marcas na curva (as do Raio X, só barras fechadas): ↑/↓ cruzou 50, ▲ saiu da sobrevenda, ▽ entrou em sobrevenda, △ entrou em sobrecompra, ▼ saiu da sobrecompra, ★ recuo na faixa de alta virou para cima, ✕ repique na faixa de baixa virou para baixo, FS failure swing, tracejado = divergência. Não é sinal de compra ou venda.`)}`; // prettier-ignore
}

/** Barras da central para a faixa de janelas: válidas ou de outro lote; vencidas = busca e redesenha a faixa. */
function winBars(sym, win, now) {
  const key = barsKey({ symbols: [sym], win });
  const own = peekBars(key);
  const fresh = own && now < own.exp ? own.data?.series?.[sym] : null;
  const ser = fresh ?? seriesAnywhere(sym, win, now);
  // só busca de novo sem entrada ou com ela vencida: resposta válida SEM o ativo esperava a próxima busca, mas
  // pedia de novo na hora e o redesenho chamava outra busca sem fim (página travada, QA 19/12/2026)
  if (!ser && (!own || (now >= own.exp && !own.loading)))
    getBars(key, { bg: true })
      .then(() => current?.sym === sym && peekBars(key)?.data?.series?.[sym] && paintIfrWins())
      .catch(() => {}) // erro fica na entrada da central: a ficha Velocidade mostra, a faixa segue "carregando"
      .finally(() => win === "m1" && setTimeout(() => paintSpeed(sym)));
  return ser ?? own?.data?.series?.[sym] ?? null;
}

const nyHm = (t) => new Date(t * 1000).toLocaleTimeString("pt-BR", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" }); // prettier-ignore

/**
 * Faixa "IFR por janela" embaixo do painel (17/12/2026): 1/5/15/60 min do IFR inteligente + 30 min e diário do Raio X,
 * mesmas contas (ifr-windows.js). Refeita a cada desenho do IFR (15 s no intraday). Diário = histórico do app (5 anos
 * se o local for curto) com o preço de agora no dia de hoje.
 */
function paintIfrWins() {
  const el = document.getElementById("apIfrWins");
  const sym = current?.sym;
  if (!el || !sym) return;
  const now = Date.now();
  const s5 = winBars(sym, "rsix", now);
  const s1 = winBars(sym, "m1", now);
  const lh = long.get(sym);
  let d = lh && !(lh instanceof Promise) && lh.close?.length > (current.local?.close?.length ?? 0) ? lh : current.local; // prettier-ignore
  if (!(d?.close?.length > 60) && !current.longAsk) {
    current.longAsk = true;
    const tok = current;
    longHistory(sym).then((v) => {
      if (v?.close?.length) long.set(sym, v);
      if (current === tok) paintIfrWins();
    });
  }
  const daily = d?.close?.length ? withLatestDay(d, chartQuote(sym)).close : null;
  const ses = usSession(now);
  const rows = ifrWindows(s5, s1, daily, Math.floor(now / 1000), { regular: ses !== "closed", ext: ses !== "open" }); // prettier-ignore
  el.innerHTML = ifrWinsHtml(rows, nyHm, s5 ? shortTrend(s5) : { key: "wait" });
}

/** Velocidade do ativo aberto: a mesma conta da coluna da aba IFR, com qualquer janela do gráfico. */
function paintSpeed(sym) {
  const el = document.getElementById("apSpeed");
  if (!el || current?.sym !== sym) return;
  const now = Date.now();
  const s1 = winBars(sym, "m1", now);
  const e = peekBars(barsKey({ symbols: [sym], win: "m1" }));
  const st = s1 || !e ? null : e.loading ? "loading" : e.err ? "error" : null;
  const c = speedChip(
    s1 ? speedRead(s1, Math.floor(now / 1000), null, isBr(sym) ? SPD.freshBr : SPD.fresh) : null,
    st,
  );
  // só troca o conteúdo: o balão aberto não perde o ponto de apoio
  const b = el.querySelector("b");
  if (b.textContent !== c.text) b.textContent = c.text;
  b.className = c.tone;
  el.dataset.tip = c.tip;
}

/** Balão do IFR: a linha confirmada; onde ela não tem ponto (barra em formação/agora), a provisória. */
export function rsiTipPick(it) {
  const v = (k) => it.chart?.data?.datasets?.[k]?.data?.[it.dataIndex];
  if (it.datasetIndex === 0) return v(0) != null;
  return it.datasetIndex === 1 && v(0) == null && v(1) != null;
}

/** Título do balão do IFR: a hora (ou data) da barra, para não parecer o valor de agora. */
function rsiTipTitle(items) {
  const l = String(items?.[0]?.label ?? "");
  const hm = l.match(/(\d{1,2}:\d{2})/);
  const prov = items?.[0]?.datasetIndex === 1 ? " (provisório, barra aberta)" : "";
  return (hm ? `IFR 14 às ${hm[1]}` : `IFR 14 em ${shortLab(l)}`) + prov;
}

// No toque o balão cobre boa parte do gráfico: aparece ao tocar, fica 3 s e some (tocar de novo mostra outra vez).
// Mouse segue como antes (passar o mouse). Só limpa o destaque do Chart.js; desenhos e arrastar não mudam.
export const TOUCH_TIP_MS = 3000;
function touchTip(ch) {
  const el = ch?.canvas;
  if (!el || el.dataset.touchTip) return ch;
  el.dataset.touchTip = "1";
  let t = null;
  const arm = (e) => {
    if (e.pointerType !== "touch") return;
    clearTimeout(t);
    t = setTimeout(() => {
      const c = globalThis.Chart?.getChart?.(el);
      if (!c) return;
      c.tooltip?.setActiveElements?.([], { x: 0, y: 0 });
      c.setActiveElements?.([]);
      c.update("none");
    }, TOUCH_TIP_MS);
  };
  el.addEventListener("pointerdown", arm, { passive: true });
  el.addEventListener("pointermove", arm, { passive: true });
  el.addEventListener("pointerup", arm, { passive: true });
  return ch;
}

/** Painel do IFR 14 embaixo do gráfico (mesmos rótulos). */
// redesenha o IFR do gráfico aberto quando as barras do motor chegam (definido em drawIntra; diário/comparação: null)
let rsiRepaint = null;
/**
 * IFR do gráfico no tempo das velas mostradas (`span` s, 5 min ou mais) = o MESMO motor do IFR inteligente e da
 * Watchlist (barras fechadas, 5 pregões de aquecimento, `win=rsix`; pré/pós pela regra do motor, `chartRsi`); a barra
 * em formação sai tracejada. Sem as barras do motor ainda, desenha o cálculo local e troca quando chegam.
 */
function engineRsi(sym, win, times, span) {
  if (span < 300 || !times?.length) return null;
  const key = barsKey({ symbols: [sym], win: "rsix" });
  const now = Date.now();
  const own = peekBars(key);
  // barras vencidas (a cada barra de 5 min) = busca de novo e redesenha; antes a curva parava na 1ª carga
  const fresh = own && now < own.exp ? own.data?.series?.[sym] : null;
  const ser = fresh ?? seriesAnywhere(sym, "rsix", now);
  if (!ser || (!fresh && own && !own.loading)) {
    getBars(key, { bg: true })
      .then(() => {
        if (current?.sym === sym && current?.win === win && peekBars(key)?.data?.series?.[sym])
          rsiRepaint?.();
      })
      .catch(() => {});
  }
  const use = ser ?? own?.data?.series?.[sym];
  if (!use) return null;
  const ses = usSession(now);
  // dia inteiro: regular pelo motor + pré/pós com o valor que o motor mostrava naquela hora (sem buraco no pré)
  return chartRsi(use, times, Math.floor(now / 1000), { regular: ses !== "closed", ext: ses !== "open", min: span / 60 }); // prettier-ignore
}

/**
 * IFR 14 na própria série do gráfico, com TODAS as barras baixadas (as de antes da janela aquecem a conta: a 1h
 * começava sem 14 barras). Usado no 1 min, sem as barras do motor e nas barras estimadas. `v` = { t, close } da
 * janela; `est[i]` = barra estimada. Barra aberta e preço de agora = `prov` (tracejado). `raw` = gráfico em linha nas
 * próprias barras: sem agrupar (as leituras da noite gravadas pelo app têm horário fora da grade).
 */
export function localRsi(j, v, span, { now = Date.now() / 1000, raw = false } = {}) {
  const b = j?.bars;
  if (!b?.t?.length || !v?.t?.length) return null;
  const gmt = j.gmtoffset ?? 0;
  const anchor = b.s?.some((x) => x && x !== "reg") ? 570 * 60 : 0;
  const cd = barsToCandles(b, b.t.map((_, i) => i)); // prettier-ignore
  const all = raw ? cd : aggregate(cd, span, gmt, anchor);
  const t = [...all.t];
  const c = [...all.c];
  // a última vela com o preço ao vivo e o ponto ao vivo da linha entram no fim da série
  const vt = v.t.at(-1);
  if (vt === t.at(-1)) c[c.length - 1] = v.close.at(-1);
  else if (vt > t.at(-1)) {
    t.push(vt);
    c.push(v.close.at(-1));
  }
  const at = new Map(rsi(c).map((x, i) => [t[i], x]));
  const r = v.t.map((x) => at.get(x) ?? null);
  const open = v.t.findIndex((x, i) => i >= v.t.length - 2 && (x + span > now || !all.t.includes(x))); // prettier-ignore
  const out = open < 0 ? r : r.map((x, i) => (i < open ? x : null));
  out.prov = open > 0 ? r.map((x, i) => (i >= open - 1 ? x : null)) : null;
  if (!b.e?.some(Boolean)) out.est = null;
  else {
    // vela com qualquer barra estimada dentro = estimada (all.t crescente: a barra cai na última vela que já começou)
    const flag = new Map();
    let k = 0;
    b.t.forEach((x, i) => {
      while (k + 1 < all.t.length && all.t[k + 1] <= x) k++;
      if (b.e[i]) flag.set(all.t[k], 1);
    });
    // o ponto ao vivo segue a última barra
    const tail = b.e.at(-1) ? 1 : 0;
    out.est = v.t.map((x) => flag.get(x) ?? (x > all.t.at(-1) ? tail : 0));
  }
  return out;
}

/** Ponto diário de hoje (NY) = preço ao vivo, ainda não fechado: sem marca do IFR. */
function todaySkip(labels) {
  const today = nyDate(Math.floor(Date.now() / 1000));
  return labels.map((l, i) => i === labels.length - 1 && String(l).slice(0, 10) >= today);
}

/** Vela da semana/mês de hoje (NY), ainda não fechada: sem marca do IFR (semana acabada no sábado conta fechada). */
export function periodSkip(k, now = Date.now() / 1000) {
  const today = nyDate(Math.floor(now));
  const key = k.tf === "w" ? weekOf : monthOf;
  const wkEnd = k.tf === "w" && [0, 6].includes(new Date(`${today}T12:00:00Z`).getUTCDay());
  return k.labels.map((l, i) => i === k.labels.length - 1 && !wkEnd && key(l) === key(today));
}

/** Barras do intraday sem marca do IFR: vela em formação, ponto ao vivo, barra aberta e noite estimada. */
function intraSkip(j, s, k, win) {
  // velas: a em formação e a última quando leva o preço ao vivo (futuro chega com ~10 min de atraso)
  if (k) return k.c.map((_, i) => !!k.prov?.[i] || (s.live && i === k.c.length - 1));
  // tamanho da barra pelos próprios horários (1, 5 ou 30 min), não pela janela
  let step = Infinity;
  for (let i = 1; i < s.idx.length; i++) if (s.t[i] > s.t[i - 1]) step = Math.min(step, s.t[i] - s.t[i - 1]); // prettier-ignore
  if (!Number.isFinite(step)) step = ONE_MIN(win) ? 60 : 300;
  const now = Date.now() / 1000;
  const est = j.bars?.e;
  return s.close.map((_, i) => {
    const bi = s.idx[i]; // ponto ao vivo (depois das barras) não tem índice
    return bi == null || !!est?.[bi] || !(s.t[i] + step <= now);
  });
}

function paintRsi(
  labels,
  close,
  from = 0,
  eng = null,
  { hl = null, skip = null, est = null, partial = false } = {},
) {
  const box = document.getElementById("apRsiBox");
  if (!box) return;
  const on = indOn(state.prefs).rsi;
  box.hidden = !on;
  const x = document.getElementById("apIfrX");
  if (x) x.hidden = !on;
  if (!on) return paintRsiRead([], false);
  const r = eng ?? rsi(close).slice(from);
  paintRsiRead(r, true, { est, partial });
  paintIfrWins();
  const p = pal();
  const cc = close.length > r.length ? close.slice(close.length - r.length) : close;
  const ok = hl?.h?.length === r.length && hl?.l?.length === r.length;
  // marcas só em barra confirmada: sem a vela em formação, o ponto ao vivo e a noite estimada pelo futuro (skip)
  const mk = rsiMarks(r, { c: cc, h: ok ? hl.h : null, l: ok ? hl.l : null }, null, null, { skip: skip?.length === r.length ? skip : null, roll: true }); // prettier-ignore
  touchTip(
    drawerChart("apRsi", {
      type: "line",
      data: { labels, datasets: [
      { label: "IFR 14", data: r, borderColor: colOf("rsi"), borderWidth: 1.3, pointRadius: 0 },
      // barra em formação + agora: IFR com o último preço, provisório até a barra fechar (tracejado)
      { label: "IFR 14 (provisório)", data: r.prov ?? r.map(() => null), borderColor: colOf("rsi"), borderWidth: 1.3, borderDash: [3, 3], pointRadius: 0 },
      { label: "70", data: r.map(() => 70), borderColor: p.sell, borderWidth: 1, borderDash: [3, 4], pointRadius: 0 },
      { label: "50", data: r.map(() => 50), borderColor: p.text3, borderWidth: 1, borderDash: [3, 4], pointRadius: 0 },
      { label: "30", data: r.map(() => 30), borderColor: p.buy, borderWidth: 1, borderDash: [3, 4], pointRadius: 0 },
    ] }, // prettier-ignore
      plugins: [rsiZones(p), rsiMarksPlugin(mk, r, p)],
      options: {
        plugins: {
          legend: { display: false },
          tooltip: { filter: rsiTipPick, callbacks: { title: rsiTipTitle, afterBody: (it) => marksAt(mk, it?.[0]?.dataIndex) } }, // prettier-ignore
        },
        scales: {
          x: { display: false, offset: xOff },
          y: { position: "right", min: 0, max: 100, afterFit: (ax) => (ax.width = axisW()), afterBuildTicks: (ax) => (ax.ticks = [{ value: 30 }, { value: 50 }, { value: 70 }]) }, // prettier-ignore
        },
      },
    }),
  );
}

// eixo X: sem rotação (no celular a rotação abria um vão à esquerda), datas curtas dd/mm/aa
const xTicks = {
  maxTicksLimit: 6,
  maxRotation: 0,
  align: "inner",
  callback(v) {
    return shortLab(this.getLabelForValue(v));
  },
};
// a dica de valores some enquanto uma ferramenta de desenho está ativa (não cobre o que se desenha)
const tipOpt = (xs = []) => ({ enabled: ta.tool === "cross", callbacks: { afterBody: (it) => crossText(xs, it?.[0]?.dataIndex) } }); // prettier-ignore

// régua de preço: 64 px no computador; no celular 50 px e fonte 10, para o gráfico ir até a borda (GRAFICO-CHEIO.md)
const narrow = () =>
  globalThis.innerWidth > 0 && globalThis.innerWidth <= 640 && !document.querySelector(".ap-full");
const axisW = () => (narrow() ? 50 : 64);
const yRight = { position: "right", afterFit: (ax) => (ax.width = axisW()), ticks: { maxTicksLimit: 7, font: () => (narrow() ? { size: 10 } : undefined) } }; // prettier-ignore

// zoom do gráfico (pinça/Ctrl+roda) e sessão escolhida: { win, min, max, n, sess }; troca de janela zera
let zoom = null;
let lastSess = null; // sessões (pre/reg/post) das barras do gráfico intraday aberto
const SESS = [
  ["all", "Tudo"],
  ["pre", "Pré"],
  ["reg", "Pregão"],
  ["post", "Pós"],
];
const fade = (c) => (c ? `${c}40` : undefined);

/** Recorte atual da janela (colado no fim se a série cresceu) ou null. */
/**
 * O recorte vale para o tempo de vela em que foi feito: se o tempo muda (tela cheia, largura nova, "↺ Tudo" no
 * 1min), os índices não batem mais e a janela volta inteira (a seleção de sessão é refeita pelas sessões).
 */
function frameZoom(win, fk) {
  if (zoom?.win !== win) return;
  if (zoom.fk && zoom.fk !== fk)
    zoom = zoom.sess?.length || zoom.all ? { ...zoom, fk, min: 0, max: 1e9, n: 0 } : null;
  else zoom = { ...zoom, fk };
}

function zoomFor(win, n) {
  if (!zoom || zoom.win !== win) return null;
  zoom = carryZoom(zoom, n);
  return zoom.min > 0 || zoom.max < n - 1 ? zoom : null;
}

/** Opções de eixo com o recorte: X em índices, Y refeito no trecho visível (passos menores ao aproximar). ys = séries do eixo Y (linha: o preço; velas: máximas e mínimas). */
/** Velas ganham meia vela de folga nas bordas do eixo X (a 1ª e a última não saem cortadas); o IFR acompanha. */
let xOff = false;
// faixa livre no topo do gráfico: os botões ⤢ e de velas ficam nela e não cobrem preço nem vela
const padTop = () => (document.querySelector(".ap-full") ? 54 : 48);
// datas do eixo X sem encavalar: no máximo uma a cada ~90 px (no celular "07/12 10:00" não cabe 6 vezes)
// marcas escolhidas pela largura medida do texto: a 1ª e a última ficam alinhadas por dentro (ocupam uma data
// inteira na borda), então o passo entre marcas é ≥ 1,5 data + folga
const xTicksFit = () => ({ ...xTicks, autoSkip: false });
function fitXTicks(ax) {
  const lo = Math.max(0, Math.ceil(ax.min));
  const hi = Math.floor(ax.max);
  const labs = ax.chart?.data?.labels ?? [];
  const n = Math.min(hi, labs.length - 1) - lo + 1;
  if (n < 2 || !ax.ctx) return;
  const ctx = ax.ctx;
  ctx.save();
  ctx.font =
    globalThis.Chart?.helpers?.toFont?.(ax.options.ticks.font)?.string ?? "12px sans-serif";
  let w = 0;
  const every = Math.max(1, Math.floor(n / 60));
  for (let i = lo; i < lo + n; i += every)
    w = Math.max(w, ctx.measureText(shortLab(labs[i])).width);
  ctx.restore();
  const pw = Math.max(1, (ax.right - ax.left || plotWidth()) * (1 - 1 / n)); // com folga de meia vela nas bordas
  const cnt = Math.max(1, Math.min(6, n, Math.floor(pw / (1.5 * w + 16)) + 1));
  const at =
    cnt < 2
      ? [hi]
      : Array.from({ length: cnt }, (_, k) => lo + Math.round((k * (n - 1)) / (cnt - 1)));
  ax.ticks = [...new Set(at)].map((value) => ({ value }));
}
function zoomScales(z, ys) {
  if (!z) return { x: { ticks: xTicksFit(), afterBuildTicks: fitXTicks, offset: xOff }, y: yRight };
  const yb = yBounds(ys, z.min, z.max);
  return {
    x: { ticks: xTicksFit(), afterBuildTicks: fitXTicks, offset: xOff, min: z.min, max: z.max },
    y: {
      ...yRight,
      ...(yb ? { min: yb.min, max: yb.max, ticks: { ...yRight.ticks, stepSize: yb.step } } : {}),
    },
  };
}

/** Aplica o recorte nos gráficos abertos sem redesenhar do zero. */
function applyZoom(z) {
  const ch = globalThis.Chart?.getChart?.(document.getElementById("apChart"));
  if (!ch) return;
  const n = ch.data.labels.length;
  zoom = { ...zoom, win: current?.win, ...z, n };
  const full = zoom.min <= 0 && zoom.max >= n - 1;
  if (ch.$cmp) {
    // comparação: a base passa a ser o 1º ponto visível em que todos têm preço
    const base = commonStart(ch.$cmp.rows, full ? 0 : Math.max(0, Math.ceil(zoom.min)));
    const pv = rebaseAt(ch.$cmp.rows, base);
    pv.forEach((r, i) => (ch.data.datasets[i].data = r));
    ch.$ySeries = pv;
    cmpLast = lastPct(ch.$cmp, pv, full ? n - 1 : Math.floor(zoom.max));
    paintCmpBar(current?.sym, ch.$cmp.missing);
    cmpNote(ch.data.labels, base, ch.$cmp.missing);
  }
  const sc = (ch.$cmp ? cmpScales : zoomScales)(full ? null : zoom, ch.$ySeries ?? [ch.data.datasets[0].data]); // prettier-ignore
  ch.options.scales.x = { ...ch.options.scales.x, ...sc.x, min: sc.x.min, max: sc.x.max };
  ch.options.scales.y = sc.y;
  ch.update("none");
  const rs = globalThis.Chart?.getChart?.(document.getElementById("apRsi"));
  if (rs) {
    rs.options.scales.x.min = sc.x.min;
    rs.options.scales.x.max = sc.x.max;
    rs.update("none");
  }
  paintSess(zoom.sessList, zoom.rets);
}

/** Botões Tudo / Pré / Pregão / Pós (sessões presentes) ou só "Tudo" quando há zoom. */
function paintSess(list = [], rets = null) {
  const el = document.getElementById("apSess");
  if (!el) return;
  const zoomed = zoom && (zoom.min > 0 || (zoom.n && zoom.max < zoom.n - 1));
  const sel = zoom?.sess ?? [];
  const has = (k) => list.includes(k) || (k === "post" && list.includes("night"));
  const opts = SESS.filter(([k]) => k === "all" || has(k));
  el.hidden = opts.length < 2 && !zoomed;
  const r = (k) => {
    const v = rets?.[k];
    return v == null ? "" : ` <b class="${retCls(v)}">${retHtml(v)}</b>`;
  };
  const tot = sel.length > 1 && rets ? selReturn(rets, sel) : null;
  el.innerHTML =
    opts
      .map(([k, l]) => k === "all"
        ? `<button data-ap-sess="all" aria-pressed="${!sel.length && !zoomed}">${zoomed && !sel.length ? "↺ Tudo" : l}</button>`
        : `<button data-ap-sess="${k}" aria-pressed="${sel.includes(k)}" title="${SESS_TIP[k]}">${l}${r(k)}</button>`)
      .join("") +
    (tot != null ? `<span class="ap-sess-tot" title="Rentabilidade do trecho escolhido">${sel.map((k) => SESS.find((x) => x[0] === k)[1]).join(" + ")}: <b class="${retCls(tot)}">${retHtml(tot)}</b></span>` : ""); // prettier-ignore
  if (zoom) Object.assign(zoom, { sessList: list, rets });
}
const SESS_TIP = {
  pre: "Pré-mercado: último preço do pré contra o fechamento anterior. Toque com o Pregão para ver os dois juntos.",
  reg: "Pregão: último preço do pregão contra o fechamento anterior. Combina com o Pré ou com o Pós.",
  post: "Pós-mercado: último preço do pós contra o fechamento do pregão de hoje. Toque com o Pregão para ver os dois juntos.",
};

// com o painel do ativo aberto, pinça fora do gráfico não amplia a tela (só o gráfico tem zoom)
let pageLock = false;
function lockPageZoom() {
  if (pageLock) return;
  pageLock = true;
  const inPanel = (e) => e.target?.closest?.(".drawer") && document.getElementById("apChart");
  for (const t of ["gesturestart", "gesturechange"])
    document.addEventListener(t, (e) => inPanel(e) && e.preventDefault(), { passive: false });
  document.addEventListener("touchmove", (e) => e.touches.length > 1 && inPanel(e) && e.preventDefault(), { passive: false }); // prettier-ignore
}

/** Liga a pinça ao canvas do gráfico principal (uma vez por canvas). */
function pinch() {
  const el = document.getElementById("apChart");
  lockPageZoom();
  bindPinch(
    el,
    () => globalThis.Chart?.getChart?.(el),
    (z) => applyZoom({ ...z, sess: null, fit: false }),
  );
  bindChartFull(el);
  bindCandle(el);
}

// ───────────── velas (candles) ─────────────

/** Gráfico em velas (preferência salva, vale em todas as janelas e ativos). */
export const candleOn = () => !!state.prefs?.apCandle;
const MIN_SLOT = 4; // janelas de período: cada vela com pelo menos 4 px = corpo de 3 px (senão o tempo da vela aumenta)
const ONE_MIN_SLOT = 6; // 1min: abre nas últimas velas de 1 min que cabem com 6 px (pinça/Ctrl+roda mostra o resto)
const CANDLE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v4M8 15v6M16 5v3M16 17v3"/><rect x="5.5" y="7" width="5" height="8" rx="1" fill="currentColor"/><rect x="13.5" y="8" width="5" height="9" rx="1"/></svg>'; // prettier-ignore

/** Largura útil do gráfico principal (px), para escolher o tempo da vela: a área do gráfico já desenhado, senão a caixa. */
function plotWidth() {
  const el = document.getElementById("apChart");
  const a = globalThis.Chart?.getChart?.(el)?.chartArea;
  if (a && a.right - a.left > 60) return a.right - a.left;
  const box = el?.closest(".ap-main");
  return Math.max(120, (box?.clientWidth || 600) - axisW() - 16);
}

function toggleCandle() {
  state.prefs.apCandle = !candleOn();
  savePrefs();
  zoom = null; // o número de barras muda: abre a janela inteira
  ta.ruler = null;
  ta.plugin?.reset();
  current?.go?.(current.win);
}

/** Botão de velas fixo no canto do gráfico (ao lado do ⤢; vale também em tela cheia). */
function bindCandle(canvas) {
  const main = canvas?.closest(".ap-main");
  if (!main) return;
  let b = main.querySelector(".ap-candle");
  if (!b) {
    b = document.createElement("button");
    b.type = "button";
    b.className = "ap-candle";
    b.innerHTML = CANDLE_SVG;
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleCandle();
    });
    main.append(b);
  }
  watchWidth(main);
  const on = candleOn();
  b.setAttribute("aria-pressed", String(on));
  b.title = on ? "Voltar ao gráfico de linha" : "Ver em velas (candles)";
  b.setAttribute("aria-label", b.title);
  // botão da barra acima do gráfico (fora da tela cheia o do canto fica escondido)
  document.querySelectorAll("#drawerBody [data-ap-ptype]").forEach((x) => x.setAttribute("aria-pressed", String((x.dataset.apPtype === "candle") === on))); // prettier-ignore
}

/**
 * Largura do gráfico mudou (janela do navegador, celular girado, entrar/sair da tela cheia): em velas o tempo da
 * vela depende da largura (≥ 4 px por vela), então redesenha a janela atual depois que o Chart.js se ajusta.
 */
function watchWidth(main) {
  if (main.$rw || typeof ResizeObserver !== "function") return;
  let last = main.clientWidth;
  let timer = 0;
  main.$rw = new ResizeObserver(() => {
    const w = main.clientWidth;
    if (Math.abs(w - last) < 8) return;
    last = w;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (candleOn() && main.isConnected) current?.go?.(current.win);
    }, 220);
  });
  main.$rw.observe(main);
}

const nightToPost = (k) => (k === "night" ? "post" : k);
const candleColors = () => {
  const p = pal();
  return { up: p.buy, down: p.sell, flat: p.text2, bg: p.bg };
};

/** Velas da janela intraday (mesmas barras da linha + preço ao vivo). 1min = sempre 1 min; 1D/5D adaptam 5/15/30/60 min. */
function intraCandles(j, s, win, all = false, sel = null) {
  if (!j?.bars?.o?.length || !s.idx?.length) return null;
  const gmt = j.gmtoffset ?? 0;
  const step = ONE_MIN(win) ? 60 : 300;
  const now = Date.now() / 1000;
  // ações/ETFs (com pré/pós): velas do pregão a partir das 9h30; futuros, moedas e cripto: hora cheia
  const anchor = j.bars.s?.some((x) => x && x !== "reg") ? 570 * 60 : 0;
  // uma vela por período: a barra final fora do horário redondo (ex. 19:59:59) entra na vela do período dela
  let cd = aggregate(barsToCandles(j.bars, s.idx), step, gmt, anchor);
  if (!cd.t.length) return null;
  if (s.live) cd = withLiveBar(cd, { p: s.close.at(-1), t: s.t.at(-1), s: s.sess?.at(-1) }, step, gmt); // prettier-ignore
  cd = markForming(cd, step, now);
  let span = step;
  const fixed = FIXED_SPAN[win];
  if (fixed && !all && !sel?.length) {
    span = fixed;
    cd = markForming(aggregate(cd, fixed, gmt, anchor), fixed, now);
  } else if (win !== "1min" || all || sel?.length) {
    // 1min com "↺ Tudo" ou uma sessão inteira: não cabe em 1 min; o tempo da vela sobe como nas outras janelas.
    // Com sessão escolhida, conta só as velas do trecho que fica na tela (o mais recente)
    const vis = (c) => {
      const sp = sel?.length ? sessSpan(c.s, sel) : null;
      return sp ? sp.max - sp.min + 1 : c.t.length;
    };
    const opts = [...new Set([step, 300, 900, 1800, 3600, 7200, 14400])].filter((sp) => sp >= (fixed ?? 0)).map((sp) => [sp, vis(sp === step ? cd : aggregate(cd, sp, gmt, anchor))]); // prettier-ignore
    span = pickFrame(opts, plotWidth(), MIN_SLOT);
    if (span !== step) cd = markForming(aggregate(cd, span, gmt, anchor), span, now);
  }
  const fmt = INTRA[win] === 1 ? HM(gmt) : DHM(gmt);
  // IFR/Bollinger: o valor do tempo-base no fechamento de cada vela (vela agregada = sua última barra de 5 min)
  return { ...cd, span, step, labels: cd.t.map(fmt), rsiT: span === step ? cd.t : cd.last };
}

/** Velas diárias (ou semanais/mensais, se as diárias não cabem) da janela; null sem abertura/máxima/mínima na série. */
function dayCandles(sym, raw, n) {
  let dc = dailyCandles(raw);
  if (!dc) return null;
  const fut = /=F$/.test(sym);
  const q0 = quoteOf(sym);
  // só o pregão regular entra na vela do dia: fora dele o p da cotação é o pós/pré (regP/regT = último regular)
  const q =
    q0 && !fut && q0.ms !== "REGULAR" && q0.regP > 0
      ? { ...q0, p: q0.regP, t: q0.regT > 0 ? q0.regT : q0.t }
      : q0;
  dc = withLiveDay(dc, q, openHintFor(sym, q), q?.ms === "REGULAR", fut);
  const from = Math.max(0, dc.c.length - n);
  const per = { w: periodCandles(dc, weekOf), m: periodCandles(dc, monthOf) };
  const p0 = (x) => per[x].lastIdx.findIndex((i) => i >= from);
  const tf = pickFrame([["d", dc.c.length - from], ["w", per.w.dates.length - p0("w")], ["m", per.m.dates.length - p0("m")]], plotWidth(), MIN_SLOT); // prettier-ignore
  if (tf === "d") {
    const cut = (a) => a.slice(from);
    return { tf, weekly: false, rsi: cut(rsi(dc.c)), dc, from, at: (a) => cut(a), labels: cut(dc.dates), o: cut(dc.o), h: cut(dc.h), l: cut(dc.l), c: cut(dc.c), prov: cut(dc.prov) }; // prettier-ignore
  }
  const pc = per[tf];
  const cut = (a) => a.slice(p0(tf));
  const idx = cut(pc.lastIdx);
  return { tf, weekly: true, rsi: cut(rsi(pc.c)), dc, from, at: (a) => idx.map((i) => a[i] ?? null), labels: cut(pc.dates), o: cut(pc.o), h: cut(pc.h), l: cut(pc.l), c: cut(pc.c), prov: cut(pc.prov) }; // prettier-ignore
}

/** Abertura do pregão de hoje pelas barras de 5 min já baixadas (sem pedido novo); null se não houver. */
function openHintFor(sym, q) {
  const b = peekBars(barsKey({ symbol: sym, prepost: true }))?.data?.bars;
  if (!b?.t?.length || !(q?.t > 0)) return null;
  const day = nyDate(q.t);
  for (let i = 0; i < b.t.length; i++)
    if ((b.s?.[i] ?? "reg") === "reg" && nyDate(b.t[i]) === day && b.o?.[i] > 0) return b.o[i];
  return null;
}

/** Dataset invisível do preço (balão e mira) + máximas/mínimas ocultas (escala Y cobre os pavios). */
function candleSets(sym, k) {
  const hide = { showLine: false, pointRadius: 0, pointHoverRadius: 0, borderWidth: 0 };
  return {
    main: { label: sym, data: k.c, borderColor: "transparent", borderWidth: 0, pointRadius: 0, pointHoverRadius: 0 }, // prettier-ignore
    extra: [
      { label: "_h", data: k.h, ...hide },
      { label: "_l", data: k.l, ...hide },
    ],
  };
}

/** Balão das velas: abertura/máxima/mínima/fechamento na 1ª linha; as outras linhas como antes. */
function candleTipOpt(k, d, tf = null, xs = []) {
  const per = tf === "w" ? "Semana de" : tf === "m" ? "Mês de" : null;
  return {
    ...tipOpt(),
    filter: (it) => !String(it.dataset?.label ?? "").startsWith("_"),
    callbacks: {
      ...tipOpt(xs).callbacks,
      ...(per ? { title: (items) => `${per} ${shortLab(items?.[0]?.label)}` } : {}),
      label: (it) => {
        if (it.datasetIndex !== 0) return `${it.dataset.label}: ${num(it.parsed?.y, d)}`;
        const i = it.dataIndex;
        return candleTip({ o: k.o[i], h: k.h[i], l: k.l[i], c: k.c[i], prov: k.prov?.[i] }, (x) => num(x, d), (x) => pct(x, 2)); // prettier-ignore
      },
      labelColor: (it) => {
        const i = it.dataIndex;
        const c = it.datasetIndex === 0 ? candleColors()[candleTone(k.o[i], k.c[i])] : it.dataset.borderColor; // prettier-ignore
        return { borderColor: c, backgroundColor: c };
      },
    },
  };
}

/** Só as barras das últimas h horas (até a última barra). Pura. */
export function lastHours(j, h) {
  const b = j?.bars;
  if (!b?.t?.length) return j;
  const cut = b.t.at(-1) - h * 3600;
  const i0 = b.t.findIndex((t) => t > cut);
  if (i0 <= 0) return j;
  const bars = {};
  for (const [k, v] of Object.entries(b)) bars[k] = Array.isArray(v) && v.length === b.t.length ? v.slice(i0) : v; // prettier-ignore
  // referência anterior = último fechamento antes do recorte (a linha tracejada vira "Início da janela")
  return { ...j, bars, prev_close: b.c[i0 - 1] };
}

const refLabel = (win) =>
  INTRA[win] === 1 && !HOURS[win] ? "Fechamento anterior" : "Início da janela";

function drawIntra(sym, j, win) {
  const full = j; // barras inteiras (a VWAP do dia começa no início do dia, não no início da janela)
  if (HOURS[win]) j = lastHours(j, HOURS[win]);
  const s = intradaySeries(j, INTRA[win], chartQuote(sym));
  if (s && (HOURS[win] || FIXED_SPAN[win])) {
    if (HOURS[win]) s.ref = s.close[0]; // rentabilidade da janela = desde o início das N horas
    const r = s.close.at(-1) / s.ref - 1;
    const el = document.querySelector(`#drawerBody [data-ap-ret="${win}"]`);
    if (el && Number.isFinite(r)) {
      el.textContent = retHtml(r);
      el.className = retCls(r);
    }
  }
  const note = document.getElementById("apNote");
  if (!s) {
    if (note) note.textContent = `Sem barras intraday de ${sym} agora. Tente de novo em instantes.`;
    return;
  }
  const all = !!FIT_SLOT[win] && zoom?.win === win && !!zoom.all;
  const sel = zoom?.win === win && zoom.sess?.length ? zoom.sess : null;
  // 15min: velas de 15 min montadas das barras de 5 min; em linha, a linha passa pelos fechamentos dessas velas
  const k0 = candleOn() || FIXED_SPAN[win] ? intraCandles(j, s, win, all, sel) : null;
  const k = candleOn() ? k0 : null;
  frameZoom(win, k ? `i${k.span}` : k0 ? `l${k0.span}` : "line");
  // série do gráfico: a linha (barras + preço ao vivo) ou as velas
  const kv = k ?? k0;
  const v = kv ? { labels: kv.labels, close: kv.c, sess: kv.s, t: kv.rsiT } : s;
  const sampled = (arr) => (kv ? sampleAt(kv.rsiT, s.t, arr) : arr);
  const up = s.close.at(-1) >= s.ref;
  const list = [...new Set(s.sess ?? [])];
  lastSess = v.sess;
  const pick = () => (zoom?.win === win && zoom.sess?.length ? zoom.sess : null);
  const rets = INTRA[win] === 1 && s.sess ? sessReturns(s.close, s.sess, s.regRef ?? s.ref) : null;
  if (zoom?.win === win && zoom.sess?.length) {
    // seleção de sessão: o recorte acompanha a série ao vivo (o trecho cresce com o preço novo)
    const sp = sessSpan(v.sess, zoom.sess);
    if (sp) zoom = { ...zoom, ...sp, n: v.close.length };
  }
  const n = v.close.length;
  if (kv && FIT_SLOT[win] && !all && (zoom?.win !== win || (zoom.fit && !zoom.sess?.length))) {
    // 1min em velas: as últimas que cabem com 6 px (o dia inteiro de 1 min não cabe na tela), refeito a cada
    // redesenho e quando a largura muda; "↺ Tudo" agrupa para caber e a pinça vale até trocar de janela
    const fit = Math.max(
      1,
      Math.floor(plotWidth() / (win === "1min" ? ONE_MIN_SLOT : FIT_SLOT[win])),
    );
    zoom = {
      win,
      min: Math.max(0, n - fit),
      max: n - 1,
      n,
      sess: null,
      fk: k ? `i${k.span}` : `l${kv.span}`,
      fit: true,
    };
  }
  const z = zoomFor(win, n);
  // linha do preço: a cor escolhida ou verde/vermelho pela variação; pré e pós seguem em azul e violeta
  const lineCol = pickedColor(state.prefs, "price") ?? (up ? pal().buy : pal().sell);
  const base = (i) => EXT_COLOR(v.sess[i]) ?? lineCol;
  const ys = k ? [k.h, k.l] : [v.close];
  const d = s.close.at(-1) < 10 ? 4 : 2;
  const cs = k ? candleSets(sym, k) : null;
  const plug = taFor(sym, kv && kv.span !== kv.step ? `${win}@${kv.span / 60}m` : win, v.labels, v.close, s.ref, d); // prettier-ignore
  ta.ctx.veil = !k;
  xOff = !!k;
  const span = kv ? kv.span : ONE_MIN(win) ? 60 : 300;
  const rv = { t: kv ? kv.t : s.t, close: v.close };
  // barra aberta, ao vivo ou estimada pelo futuro não marca cruzamento (a mesma regra das marcas do IFR)
  const est0 = full.bars?.e?.some(Boolean) ? localRsi(full, rv, span, { raw: !kv })?.est : null;
  const xs = emaX(v.close, undefined, intraSkip(j, s, kv, win).map((x, i) => x || !!est0?.[i])); // prettier-ignore
  const ch = touchTip(
    drawerChart("apChart", {
      type: "line",
      data: { labels: v.labels, datasets: [
      cs ? cs.main : { label: sym, data: v.close, borderColor: lineCol, borderWidth: 1.6, pointRadius: 0,
        // pré-mercado em azul, pós-mercado em violeta (tracejados); pregão regular na cor da variação
        segment: v.sess ? { borderColor: (x) => (pick() && !pick().includes(nightToPost(v.sess[x.p1DataIndex])) ? fade(base(x.p1DataIndex)) : EXT_COLOR(v.sess[x.p1DataIndex])), borderDash: (x) => (v.sess[x.p1DataIndex] !== "reg" ? [3, 2] : undefined) } : undefined },
      { label: refLabel(win), data: v.close.map(() => s.ref), borderColor: pal().text, borderWidth: 1, borderDash: [4, 4], pointRadius: 0 },
      ...bandSets(s.close, 0, sampled),
      ...maSets(v.close),
      ...emaSets(v.close),
      ...vwapSets(full, s, sampled),
      ...(cs ? cs.extra : []),
    ] }, // prettier-ignore
      plugins: [
        ...(k ? [candlePlugin(() => ({ ...k, fade: (i) => !!pick() && !pick().includes(nightToPost(k.s[i])) }), candleColors)] : []), // prettier-ignore
        plug,
        emaXPlug(xs),
      ],
      options: {
        interaction: { mode: "index", intersect: false },
        layout: { padding: { top: padTop() } },
        plugins: {
          legend: { display: false },
          tooltip: k ? candleTipOpt(k, d, null, xs) : tipOpt(xs),
        },
        scales: zoomScales(z, ys),
      },
    }),
  );
  if (ch) ch.$ySeries = ys;
  // IFR no tempo das velas/barras mostradas: motor único a partir de 5 min; 1 min e barras estimadas na série do gráfico
  current.tf = spanTf(span);
  rsiRepaint = () => {
    const loc = localRsi(full, rv, span, { raw: !kv });
    const eng = engineRsi(sym, win, rv.t, span);
    const est = loc?.est ?? null;
    const r = (est ? fillEstRsi(eng, loc, est) : eng) ?? loc;
    if (eng && est) {
      // a curva termina em barras estimadas: o provisório sai dela, não do último valor do motor (reta sobre a noite)
      const i0 = eng.findLastIndex((x) => x != null);
      if (est.some((e, i) => e && i > i0)) r.prov = loc.prov;
    }
    const skip = intraSkip(j, s, kv, win).map((x, i) => x || !!est?.[i]);
    paintRsi(v.labels, v.close, 0, r, { skip, est, partial: !eng && span >= 300 });
  };
  rsiRepaint();
  if (zoom?.win !== win) zoom = { win, min: 0, max: n - 1, n, sess: null, fk: k ? `i${k.span}` : k0 ? `l${k0.span}` : "line", all }; // prettier-ignore
  if (z) applyZoom({ min: z.min, max: z.max });
  paintSess(list, rets);
  pinch();
  const emaTf = `${span / 60} min`;
  paintLegend([[refLabel(win), pal().text, null, null, true], ...maLegend(emaTf), ...emaLegend(emaTf), ...vwapLegend(full, s)]); // prettier-ignore
  paintLive(sym, s.labels.at(-1));
  if (INTRA[win] === 1 && s.close?.length) paintPrice(sym, s.close.at(-1), s.ref);
  if (note) {
    const open = state.live?.market_state === "REGULAR";
    const bars = !k && kv ? `Linha nos fechamentos de ${kv.span / 60} min${kv.span === kv.step ? "" : ` (barras de ${kv.step / 60} min agrupadas)`}` : k ? `Velas de ${k.span / 60} min${k.span !== k.step ? ` (barras de ${k.step / 60} min agrupadas${FIXED_SPAN[win] && k.span === FIXED_SPAN[win] ? "" : " para caber na tela"}; Bollinger de ${k.step / 60} min no fechamento de cada vela)` : ""}` : `Barras de ${ONE_MIN(win) ? "1 min" : "5 min"}${HOURS[win] ? ` · últimas ${HOURS[win]} h` : ""}`; // prettier-ignore
    const ext = s.sess?.some((x) => x !== "reg") ? (k ? " · pré e pós-mercado mais claros" : ` · pré-mercado em azul, pós em violeta (tracejado)`) + (INTRA[win] === 1 ? ", desde o pós da véspera" : "") + (j.est ? ` · fora do pregão o índice é estimado pelo futuro (${j.est})` : "") + (j.nightEst ? ` · noite (20h–4h) pelos negócios noturnos vistos pelo app${j.nightFut ? `, caminho entre eles estimado pelo futuro (${j.nightFut})` : ""}` : "") : ""; // prettier-ignore
    note.textContent = `${bars}${ext}${win === "5D" || FIXED_SPAN[win] ? ` (${s.days} pregões)` : ""}${indOn(state.prefs).rsi ? ` · IFR 14 de ${spanTf(span)}` : ""}${emaNote(emaTf)}${emaXNote(!!est0?.some(Boolean))}${vwapNote(full, s)}${s.live ? " + preço ao vivo" : ""}${k?.prov?.at(-1) ? " · última vela em formação (vazada)" : ""}${open ? (ONE_MIN(win) ? " · atualiza a cada 15 s" : " · atualiza a cada minuto") : ""}. Horário da bolsa.`; // prettier-ignore
  }
}

/** Bandas de Bollinger 20,2 (se ligadas), a partir de `from` (ou lidas no fechamento de cada vela por `cut`). */
function bandSets(c, from, cut = (a) => a.slice(from)) {
  if (!indOn(state.prefs).bb) return [];
  const b = bollinger(c);
  const col = colOf("bb");
  const ln = `${col}${pickedColor(state.prefs, "bb") ? "dd" : "88"}`; // cor escolhida: linha cheia, igual à bolinha
  return [
    { label: "Bollinger sup.", data: cut(b.up), borderColor: ln, borderWidth: 1, borderDash: [4, 4], pointRadius: 0 },
    { label: "Bollinger inf.", data: cut(b.dn), borderColor: ln, borderWidth: 1, borderDash: [4, 4], pointRadius: 0, fill: "-1", backgroundColor: `${col}14` },
  ]; // prettier-ignore
}

/**
 * EMA 20 e 50 (se ligadas) na série do gráfico: no intraday, nas velas mostradas (ou nas barras da linha); no
 * diário, nos fechamentos diários lidos no fechamento de cada vela semanal/mensal (`cut`), como as MMs.
 * Semente = média simples das n primeiras, alfa = 2/(n+1) (`ema` de ta.js, a mesma do MACD).
 */
const EMAS = () => [["ema20", 20, colOf("ema20")], ["ema50", 50, colOf("ema50")]]; // prettier-ignore
function emaSets(c, cut = (a) => a) {
  const on = indOn(state.prefs);
  return EMAS().filter(([k]) => on[k]).map(([, n, color]) => ({ label: `EMA${n}`, data: cut(ema(c, n)), borderColor: color, borderWidth: 1.2, pointRadius: 0 })); // prettier-ignore
}
/** Cruzamentos EMA20 × EMA50 (só com as duas ligadas) nas curvas mostradas; `skip` = barras não confirmadas. */
function emaX(c, cut = (a) => a, skip = null) {
  const on = indOn(state.prefs);
  return on.ema20 && on.ema50 ? emaCrosses(cut(ema(c, 20)), cut(ema(c, 50)), skip) : [];
}
const emaXPlug = (xs) =>
  (({ text, buy, sell, bg }) => crossPlugin(xs, { text, buy, sell, bg }))(pal());
const emaXNote = (est = false) => {
  const on = indOn(state.prefs);
  return on.ema20 && on.ema50 ? ` · ＋ = EMA20 cruzou a EMA50 em vela fechada (▲ virou para alta, ▼ para baixa); a média atrasa, não é previsão${est ? "; o trecho estimado pelo futuro não é marcado" : ""}` : ""; // prettier-ignore
};
const emaLegend = (tf = null) =>
  EMAS().filter(([k]) => indOn(state.prefs)[k]).map(([, n, color]) => [`EMA${n}${tf ? ` (${tf})` : ""}`, color]); // prettier-ignore
const emaNote = (tf) =>
  emaLegend().length || maLegend().length ? ` · médias nas velas/barras de ${tf}` : "";

// MM20/50/200 também no intraday (19/12/2026: toda opção do menu Análise técnica aparece/some em qualquer janela)
const MAS = () => [["ma20", 20, colOf("ma20")], ["ma50", 50, colOf("ma50")], ["ma200", 200, colOf("ma200")]]; // prettier-ignore
function maSets(c) {
  const on = indOn(state.prefs);
  return MAS().filter(([k]) => on[k]).map(([, n, color]) => ({ label: `MM${n}`, data: smaOf(c, n), borderColor: color, borderWidth: 1.1, pointRadius: 0 })); // prettier-ignore
}
const maLegend = (tf = null) =>
  MAS().filter(([k]) => indOn(state.prefs)[k]).map(([, n, color]) => [`MM${n}${tf ? ` (${tf})` : ""}`, color]); // prettier-ignore

/**
 * VWAP do dia nas barras do gráfico (1 ou 5 min, com volume), lida no fechamento de cada vela (`cut`); o ponto ao
 * vivo repete a última. Reinicia a cada dia de NY (pré + pregão + pós). Sem volume na fonte (índice, futuro
 * estimado): não desenha.
 */
function vwapOf(j, s) {
  const b = j?.bars;
  if (!indOn(state.prefs).vwap || !b?.v || !s?.t?.length) return null;
  const gmt = j.gmtoffset ?? 0;
  // conta em TODAS as barras baixadas (dia inteiro, também o pré e o pregão de ontem antes do pós mostrado no 1D
  // e o começo do dia antes das janelas 1h/5h) e lida pelo horário de cada ponto da série
  const all = vwapDay(b.t, b.h, b.l, b.c, b.v, (t) => Math.floor((t + gmt) / 86400));
  const at = new Map(b.t.map((t, i) => [t, all[i]]));
  const vw = s.t.map((t) => at.get(t) ?? null);
  if (s.live && vw.length > 1 && vw.at(-1) == null) vw[vw.length - 1] = vw.at(-2); // ponto ao vivo
  return vw.some((x) => x != null) ? vw : null;
}
function vwapSets(j, s, cut) {
  const vw = vwapOf(j, s);
  return vw ? [{ label: "VWAP", data: cut(vw), borderColor: colOf("vwap"), borderWidth: 1.3, borderDash: [6, 3], pointRadius: 0 }] : []; // prettier-ignore
}
const vwapLegend = (j, s) =>
  vwapOf(j, s) ? [["VWAP (do dia)", colOf("vwap"), null, null, true]] : [];
const vwapNote = (j, s) =>
  !indOn(state.prefs).vwap ? "" : vwapOf(j, s) ? " · VWAP do dia (pré + pregão + pós), reinicia a cada dia" : " · VWAP indisponível (fonte sem volume)"; // prettier-ignore

/** Série diária com o último preço (pré/pós/noite) como ponto de hoje, se mais novo que o último fechamento. Pura. */
export function withLatestDay(data, q) {
  if (!(q?.p > 0 && q?.t > 0) || !data?.dates?.length) return data;
  const day = new Date((q.t - 5 * 3600) * 1000).toISOString().slice(0, 10);
  const last = String(data.dates.at(-1)).slice(0, 10);
  if (day < last) return data;
  if (day === last) return { ...data, close: [...data.close.slice(0, -1), q.p] };
  return { ...data, dates: [...data.dates, day], close: [...data.close, q.p] };
}

// ---------- comparação (até 5 ativos sobre o gráfico aberto, mesma base da janela; compare.js) ----------
let cmpOpen = false; // campo de tickers aberto
let cmpLast = null; // { ATIVO: % no último ponto visível } para as etiquetas

const cmpColor = (list, s) =>
  pickedColor(state.prefs, `s:${s}`) ?? CMP_COLORS[list.indexOf(s)] ?? CMP_COLORS[0];

/** Etiquetas: ativo aberto + cada comparado (cor, ticker, nome no "i", % desde a base, ×). */
function cmpChipsHtml(sym, info = cmpLast, missing = []) {
  const list = cmpList(state.prefs, sym);
  if (!list.length) return "";
  const val = (s) => {
    if (missing.includes(s)) return `<em class="muted">sem dados</em>`;
    const v = info?.[s];
    return Number.isFinite(v) ? `<em class="${v > 0 ? "pos" : v < 0 ? "neg" : ""}">${pct(v / 100, 2)}</em>` : `<em class="muted">–</em>`; // prettier-ignore
  };
  const chip = (s, color, del) =>
    `<span class="ap-cmp-chip">${colorBtn(del ? `s:${s}` : "price", del ? s : `${s} (linha do preço)`, color)}<b>${esc(s)}</b>${nameTip(quoteOf(s)?.n)}${val(s)}${del ? `<button type="button" data-ap-cmp-del="${esc(s)}" aria-label="Tirar ${esc(s)} da comparação" title="Tirar da comparação">×</button>` : ""}</span>`; // prettier-ignore
  const clear = `<button type="button" class="ap-cmp-clear" data-ap-cmp-clear title="Tirar todos os ativos da comparação">Limpar tudo</button>`; // prettier-ignore
  return (
    chip(sym, colOf("price"), false) +
    list.map((s) => chip(s, cmpColor(list, s), true)).join("") +
    clear
  );
}

function paintCmpBar(sym, missing = []) {
  const box = document.getElementById("apCmpBox");
  if (!box) return;
  box.hidden = !cmpOpen && !cmpList(state.prefs, sym).length;
  const ch = document.getElementById("apCmpChips");
  if (ch) ch.innerHTML = cmpChipsHtml(sym, cmpLast, missing);
  const f = box.querySelector("[data-ap-cmp-form]");
  if (f) f.hidden = !cmpOpen;
  // paleta aberta de um ativo que saiu da comparação: fecha
  const ph = box.querySelector("[data-cv-pal]");
  if (ph && !ph.hidden && ![...(ch?.querySelectorAll("[data-cv]") ?? [])].some((x) => x.dataset.cv === ph.dataset.key)) ph.hidden = true; // prettier-ignore
  document.querySelector("#drawerBody [data-ap-cmp-tg]")?.setAttribute("aria-expanded", String(cmpOpen)); // prettier-ignore
}

// ---------- cor das curvas (paleta aberta pela bolinha; curve-colors.js) ----------

/** Bolinha da linha do preço no menu: sem escolha, metade verde e metade vermelha (cor automática pela variação). */
const priceDot = () =>
  pickedColor(state.prefs, "price") ?? "linear-gradient(90deg, var(--buy) 50%, var(--sell) 50%)";

/** Abre/fecha a paleta da curva tocada, no menu Curvas ou embaixo das etiquetas da comparação. */
function togglePalette(btn) {
  const host = btn.closest(".ap-ta-menu, .ap-cmp")?.querySelector("[data-cv-pal]");
  if (!host) return;
  const key = btn.dataset.cv;
  if (!host.hidden && host.dataset.key === key) {
    host.hidden = true;
    return;
  }
  const color = drawnColor(key);
  host.dataset.key = key;
  host.innerHTML = paletteHtml(key, btn.dataset.cvL, pickedColor(state.prefs, key), color, document.documentElement.dataset.mode === "light"); // prettier-ignore
  host.hidden = false;
  host.scrollIntoView?.({ block: "nearest" });
}

/** Fecha as paletas abertas (menos `keep`); devolve se fechou alguma. */
function closePalettes(keep) {
  let n = 0;
  for (const h of document.querySelectorAll("#drawerBody [data-cv-pal]:not([hidden])"))
    if (h !== keep) {
      h.hidden = true;
      n++;
    }
  return n > 0;
}

/** Cor com que a curva aparece agora (na comparação, a da posição se o ticker não tem cor própria). */
const drawnColor = (key) =>
  key.startsWith("s:") ? cmpColor(cmpList(state.prefs, current?.sym), key.slice(2)) : colOf(key);

/** Grava a cor (null = padrão) e redesenha. Só mexe em atributos: a paleta e o seletor do sistema seguem abertos. */
function setCurveColor(key, color) {
  state.prefs.apCol = withColor(state.prefs, key, color);
  savePrefs();
  applyCurveVars(state.prefs);
  const picked = pickedColor(state.prefs, key);
  const now = drawnColor(key);
  for (const b of document.querySelectorAll("#drawerBody [data-cv]"))
    if (b.dataset.cv === key)
      b.firstElementChild.style.background =
        key === "price" && b.closest(".ap-ta-menu") ? priceDot() : now;
  for (const h of document.querySelectorAll("#drawerBody [data-cv-pal]")) {
    if (h.dataset.key !== key) continue;
    h.querySelectorAll("[data-cv-set]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.cvSet === picked))); // prettier-ignore
    h.querySelector("[data-cv-reset]").disabled = !picked;
    const free = h.querySelector("[data-cv-free]");
    if (free.value !== now) free.value = now;
  }
  current?.go?.(current.win);
}

/** Série crua (t, c) das barras + preço ao vivo no fim, se mais novo que a última barra. */
function rawSeries(j, q) {
  const b = j?.bars;
  if (!b?.t?.length) return { t: [], c: [] };
  const t = [...b.t];
  const c = [...b.c];
  if (q?.p > 0 && q?.t > t.at(-1) + 60) {
    t.push(Math.floor(q.t));
    c.push(q.p);
  }
  return { t, c };
}

const d10 = (d) => String(d).slice(0, 10);

/** % no eixo da direita com as casas que o passo pede (0,25% não vira 0,3%). */
function cmpScales(z, ys) {
  const sc = zoomScales(z, ys);
  const fmt = (v) => {
    const r = Math.round(v * 100) / 100;
    return `${num(r, Number.isInteger(r) ? 0 : Number.isInteger(r * 10) ? 1 : 2)}%`;
  };
  sc.y = { ...sc.y, ticks: { ...sc.y.ticks, callback: fmt } };
  return sc;
}

/** Nota embaixo do gráfico: de onde a comparação parte (refeita no zoom). */
function cmpNote(labels, base, missing) {
  const note = document.getElementById("apNote");
  if (!note) return;
  note.textContent =
    base < 0
      ? "Sem um ponto em comum entre os ativos nesta janela."
      : `Comparação: variação % desde ${shortLab(labels[base])} (1º ponto visível em que todos têm preço); ativo sem negócio numa barra repete o último preço.${missing.length ? ` Sem dados nesta janela: ${missing.join(", ")}.` : ""}${candleOn() ? " Na comparação o gráfico fica em linha." : ""}`; // prettier-ignore
}

/** % de cada ativo no último ponto visível (até `hi`). */
function lastPct(cmp, pctv, hi) {
  const out = {};
  cmp.syms.forEach((s, i) => {
    const r = pctv[i];
    for (let k = Math.min(hi, r.length - 1); k >= 0; k--)
      if (Number.isFinite(r[k])) {
        out[s] = r[k];
        break;
      }
  });
  return out;
}

/**
 * Gráfico de comparação: variação % de cada ativo desde o 1º ponto da janela (ou do recorte) em que TODOS têm
 * preço; main = { t, c } no eixo do gráfico aberto, others = [{ sym, t, c }]. Velas, IFR e desenhos ficam fora.
 */
function drawCompare(sym, win, labels, main, others) {
  const cmp = buildCompare(sym, main, others);
  const n = labels.length;
  frameZoom(win, "cmp");
  const z = zoomFor(win, n);
  if (zoom?.win !== win) zoom = { win, min: 0, max: n - 1, n, sess: null, fk: "cmp" };
  const base = commonStart(cmp.rows, z ? Math.max(0, Math.ceil(z.min)) : 0);
  const pctv = rebaseAt(cmp.rows, base);
  const p = pal();
  const list = cmpList(state.prefs, sym);
  xOff = false;
  const ch = touchTip(
    drawerChart("apChart", {
      type: "line",
      data: {
        labels,
        datasets: [
          ...cmp.syms.map((s, i) => ({ label: s, data: pctv[i], borderColor: i ? cmpColor(list, s) : colOf("price"), borderWidth: i ? 1.4 : 1.8, pointRadius: 0 })), // prettier-ignore
          { label: "0%", data: labels.map(() => 0), borderColor: p.text3, borderWidth: 1, borderDash: [4, 4], pointRadius: 0 }, // prettier-ignore
        ],
      },
      options: {
        interaction: { mode: "index", intersect: false },
        layout: { padding: { top: padTop() } },
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            filter: (it) => it.datasetIndex < cmp.syms.length,
            callbacks: {
              label: (it) => {
                const px = cmp.rows[it.datasetIndex]?.[it.dataIndex];
                return `${it.dataset.label}: ${Number.isFinite(it.raw) ? pct(it.raw / 100, 2) : "–"}${px > 0 ? ` · ${num(px, px < 10 ? 4 : 2)}` : ""}`; // prettier-ignore
              },
            },
          },
        },
        scales: cmpScales(z, pctv),
      },
    }),
  );
  if (ch) {
    ch.$ySeries = pctv;
    ch.$cmp = cmp;
  }
  rsiRepaint = null;
  const rb = document.getElementById("apRsiBox");
  if (rb) rb.hidden = true;
  paintRsiRead([], false);
  paintSess([]);
  paintLegend([]);
  pinch();
  cmpLast = lastPct(cmp, pctv, z ? Math.floor(z.max) : n - 1);
  paintCmpBar(sym, cmp.missing);
  paintLive(sym, labels.at(-1));
  cmpNote(labels, base, cmp.missing);
}

/** Janela intradiária em comparação: barras reais de todos (sem noite estimada) + preço ao vivo. */
async function drawCmpIntra(sym, win, list, alive) {
  const iv = ONE_MIN(win) ? "1m" : null;
  const all = await Promise.all([sym, ...list].map((s) => loadIntra(s, false, iv)));
  if (!alive()) return;
  const j = HOURS[win] ? lastHours(all[0], HOURS[win]) : all[0];
  const s = intradaySeries(j, INTRA[win], chartQuote(sym));
  if (!s) {
    const note = document.getElementById("apNote");
    if (note) note.textContent = `Sem barras intraday de ${sym} agora. Tente de novo em instantes.`;
    return;
  }
  drawCompare(sym, win, s.labels, { t: s.t, c: s.close }, list.map((o, i) => ({ sym: o, ...rawSeries(all[i + 1], chartQuote(o)) }))); // prettier-ignore
}

/** Janela diária em comparação: fechamentos (5 anos) de cada ativo + o último preço como ponto de hoje. */
async function drawCmpDaily(sym, win, data, list, alive) {
  const n = WINDOWS.find(([l]) => l === win)[1];
  const hs = await Promise.all(list.map((o) => longHistory(o)));
  if (!alive()) return;
  const m = withLatestDay(data, chartQuote(sym));
  const from = Math.max(0, m.close.length - n);
  const labels = m.dates.slice(from);
  const others = list.map((o, i) => {
    const h = hs[i]?.dates?.length ? withLatestDay(hs[i], chartQuote(o)) : null;
    return { sym: o, t: h ? h.dates.map(d10) : [], c: h ? h.close : [] };
  });
  drawCompare(sym, win, labels, { t: labels.map(d10), c: m.close.slice(from) }, others);
}

function draw(sym, raw, win, extra) {
  const n = WINDOWS.find(([l]) => l === win)[1];
  if (candleOn()) {
    const k = dayCandles(sym, raw, n);
    if (k) return drawDayCandles(sym, k, win, n, extra);
  }
  const data = withLatestDay(raw, chartQuote(sym));
  const c = data.close;
  const from = Math.max(0, c.length - n);
  const on = indOn(state.prefs);
  const p = pal();
  const MA = [
    ["ma20", 20, colOf("ma20")],
    ["ma50", 50, colOf("ma50")],
    ["ma200", 200, colOf("ma200")],
  ].map(([k, len, color]) => ({ k, len, color, s: smaOf(c, len).slice(from) }));
  const labels = data.dates.slice(from);
  const close = c.slice(from);
  xOff = false;
  frameZoom(win, "line");
  const xs = emaX(c, (a) => a.slice(from), todaySkip(labels));
  touchTip(
    drawerChart("apChart", {
      type: "line",
      data: { labels, datasets: [
      { label: sym, data: close, borderColor: colOf("price"), borderWidth: 1.6, pointRadius: 0 },
      ...MA.filter((m) => on[m.k]).map((m) => ({ label: `MM${m.len}`, data: m.s, borderColor: m.color, borderWidth: 1.1, pointRadius: 0 })),
      ...bandSets(c, from),
      ...emaSets(c, (a) => a.slice(from)),
      ...(extra?.avg ? [{ label: "Preço médio", data: close.map(() => extra.avg), borderColor: p.sell, borderWidth: 1, borderDash: [4, 4], pointRadius: 0 }] : []),
    ] }, // prettier-ignore
      plugins: [taFor(sym, "d", labels, close, close[0], close.at(-1) < 10 ? 4 : 2), emaXPlug(xs)], // prettier-ignore
      options: {
        interaction: { mode: "index", intersect: false },
        layout: { padding: { top: padTop() } },
        plugins: { legend: { display: false }, tooltip: tipOpt(xs) },
        scales: zoomScales(zoomFor(win, close.length), [close]),
      },
    }),
  );
  rsiRepaint = null;
  if (current) current.tf = "diário";
  paintRsi(labels, c, from, null, { skip: todaySkip(labels) });
  if (zoom?.win !== win)
    zoom = { win, min: 0, max: close.length - 1, n: close.length, sess: null, fk: "line" }; // prettier-ignore
  else if (zoomFor(win, close.length)) applyZoom({ min: zoom.min, max: zoom.max });
  paintSess([]);
  pinch();
  const price = c.at(-1);
  const ma50 = MA[1].s.at(-1);
  const ma200 = MA[2].s.at(-1);
  paintLegend([
    ...(on.ma50 ? [["MM50", colOf("ma50"), "ma50", { sym, price, ma50, ma200 }]] : []),
    ...(on.ma200 ? [["MM200", colOf("ma200"), "ma200", { sym, price, ma50, ma200 }]] : []),
    ...emaLegend(),
    ...(extra?.avg ? [["Preço médio", p.sell, null, null, true]] : []),
  ]);
  paintLive(sym, data.dates.at(-1));
  const note = document.getElementById("apNote");
  if (note)
    note.textContent = `${c.length - from} pregões${c.length < n ? ` (histórico disponível: ${c.length})` : ""}${candleOn() ? " · velas indisponíveis para este ativo (sem abertura/máxima/mínima na fonte)" : ""}. Rentabilidade da janela = último preço ÷ preço no início.${indOn(state.prefs).vwap ? " VWAP só nas janelas intraday (1min a 5D)." : ""}${emaXNote()}`; // prettier-ignore
}

/** Janelas diárias em velas (diárias, ou semanais quando as diárias não cabem na tela). */
function drawDayCandles(sym, k, win, n, extra) {
  frameZoom(win, k.tf);
  const on = indOn(state.prefs);
  const p = pal();
  const c = k.dc.c;
  const MA = [
    ["ma20", 20, colOf("ma20")],
    ["ma50", 50, colOf("ma50")],
    ["ma200", 200, colOf("ma200")],
  ].map(([key, len, color]) => ({ k: key, len, color, s: k.at(smaOf(c, len)) }));
  const d = k.c.at(-1) < 10 ? 4 : 2;
  const cs = candleSets(sym, k);
  const ys = [k.h, k.l];
  const plug = taFor(sym, k.tf, k.labels, k.c, k.c[0], d);
  ta.ctx.veil = false;
  xOff = true;
  const skip = k.weekly ? periodSkip(k) : k.prov?.length === k.c.length ? k.prov : todaySkip(k.labels); // prettier-ignore
  const xs = emaX(c, k.at, skip);
  const ch = touchTip(
    drawerChart("apChart", {
      type: "line",
      data: { labels: k.labels, datasets: [
      cs.main,
      ...MA.filter((m) => on[m.k]).map((m) => ({ label: `MM${m.len}`, data: m.s, borderColor: m.color, borderWidth: 1.1, pointRadius: 0 })),
      ...bandSets(c, k.from, k.at),
      ...emaSets(c, k.at),
      ...(extra?.avg ? [{ label: "Preço médio", data: k.c.map(() => extra.avg), borderColor: p.sell, borderWidth: 1, borderDash: [4, 4], pointRadius: 0 }] : []),
      ...cs.extra,
    ] }, // prettier-ignore
      plugins: [candlePlugin(() => k, candleColors), plug, emaXPlug(xs)],
      options: {
        interaction: { mode: "index", intersect: false },
        layout: { padding: { top: padTop() } },
        plugins: { legend: { display: false }, tooltip: candleTipOpt(k, d, k.tf, xs) },
        scales: zoomScales(zoomFor(win, k.c.length), ys),
      },
    }),
  );
  if (ch) ch.$ySeries = ys;
  // IFR 14 no tempo das velas: diário, semanal ou mensal (fechamentos de cada período, 5 anos de aquecimento)
  rsiRepaint = null;
  if (current) current.tf = { d: "diário", w: "semanal", m: "mensal" }[k.tf];
  paintRsi(k.labels, k.c, 0, k.rsi, { hl: { h: k.h, l: k.l }, skip }); // prettier-ignore
  if (zoom?.win !== win)
    zoom = { win, min: 0, max: k.c.length - 1, n: k.c.length, sess: null, fk: k.tf }; // prettier-ignore
  else if (zoomFor(win, k.c.length)) applyZoom({ min: zoom.min, max: zoom.max });
  paintSess([]);
  pinch();
  const price = c.at(-1);
  const ma50 = smaOf(c, 50).at(-1);
  const ma200 = smaOf(c, 200).at(-1);
  paintLegend([
    ...(on.ma50 ? [["MM50", colOf("ma50"), "ma50", { sym, price, ma50, ma200 }]] : []),
    ...(on.ma200 ? [["MM200", colOf("ma200"), "ma200", { sym, price, ma50, ma200 }]] : []),
    ...emaLegend(),
    ...(extra?.avg ? [["Preço médio", p.sell, null, null, true]] : []),
  ]);
  paintLive(sym, k.dc.dates.at(-1));
  const days = c.length - k.from;
  const note = document.getElementById("apNote");
  if (note)
    note.textContent = `${k.weekly ? `${k.c.length} velas ${k.tf === "w" ? "semanais" : "mensais"} (${days} pregões; as diárias não cabem na tela; médias e Bollinger diários no último pregão de cada ${k.tf === "w" ? "semana" : "mês"}; IFR 14 ${k.tf === "w" ? "semanal" : "mensal"})` : `${days} velas diárias`}${c.length < n ? ` (histórico disponível: ${c.length})` : ""}${k.prov.at(-1) ? " · vela de hoje em formação (vazada)" : ""}. Rentabilidade da janela = último preço ÷ preço no início.${indOn(state.prefs).vwap ? " VWAP só nas janelas intraday (1min a 5D)." : ""}${emaXNote()}`; // prettier-ignore
}

/** 5 anos com abertura/máxima/mínima (velas diárias), uma vez por ativo; null se a fonte não der. */
const longC = new Map();
function longOhlc(sym) {
  if (!longC.has(sym))
    longC.set(
      sym,
      fetchJSON(`api/history?symbols=${encodeURIComponent(sym)}&range=5y&ohlc=1`)
        .then((j) => {
          const v = j.series?.[sym];
          return v?.open?.length === v?.close?.length ? v : null;
        })
        .catch(() => {
          longC.delete(sym); // falha de rede: tenta de novo na próxima vez
          return null;
        }),
    );
  return longC.get(sym);
}

/** Busca 5 anos (uma vez por ativo) quando a janela pedida é maior que o histórico local. */
async function longHistory(sym) {
  if (!long.has(sym))
    long.set(
      sym,
      fetchJSON(`api/history?symbols=${encodeURIComponent(sym)}&range=5y`)
        .then((j) => j.series?.[sym] ?? null)
        .catch(() => null),
    );
  return long.get(sym);
}

/** Redesenha o gráfico do painel aberto (o sistema pode apagar o canvas com o app em segundo plano). */
export function redrawAssetPanel() {
  if (current?.go && current.win && document.getElementById("apChart")) current.go(current.win);
}

/** Desenha o gráfico e liga os botões de janela. Chamar no `after` do openDrawer. */
let priceFast;
let priceTick = null;
export function mountAssetPanel(sym, local, extra = {}) {
  ta.ruler = null;
  let data = local?.close?.length ? local : null;
  const root = document.getElementById("drawerBody");
  const token = { sym };
  current = token;
  const go = async (win) => {
    token.win = win; // só a última janela pedida desenha (cliques rápidos não trocam a ordem)
    root
      ?.querySelectorAll("[data-ap-win]")
      .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.apWin === win)));
    clearInterval(tick);
    tick = null;
    const alive = () => current === token && token.win === win && !!document.getElementById("apChart"); // prettier-ignore
    const cl = cmpList(state.prefs, sym);
    // cotações dos comparados: espera no máximo 1,5 s (ticker inválido devolve 502 só depois de ~5 s); quem
    // chegar depois entra no redesenho seguinte
    if (cl.length)
      await Promise.race([fetchQuotes(cl, { id: "cmp", bg: false }).catch(() => null), new Promise((r) => setTimeout(r, 1500))]); // prettier-ignore
    if (cl.length && INTRA[win]) {
      if (!alive()) return;
      await drawCmpIntra(sym, win, cl, alive);
      tick = setInterval(async () => {
        if (!alive()) return clearInterval(tick);
        if (document.hidden) return;
        const l2 = cmpList(state.prefs, sym);
        if (l2.length) await drawCmpIntra(sym, win, l2, alive);
      }, 15_000);
      return;
    }
    if (INTRA[win]) {
      const iv = ONE_MIN(win) ? "1m" : null;
      const j = await loadChartBars(sym, iv);
      if (current !== token || token.win !== win || !document.getElementById("apChart")) return;
      drawIntra(sym, j, win);
      // com o preço da noite chegando, refaz as barras (a trilha da noite ganha o ponto de agora)
      loadNight(sym).then(async (n) => {
        if (!n) return;
        const jj = await loadChartBars(sym, iv);
        if (current === token && token.win === win && document.getElementById("apChart"))
          drawIntra(sym, jj, win);
      });
      // dia ao vivo: redesenha a cada minuto com o preço ao vivo; as barras renovam na virada (central de barras)
      tick = setInterval(
        async () => {
          if (current !== token || token.win !== win || !document.getElementById("apChart"))
            return clearInterval(tick);
          if (document.hidden) return;
          await loadNight(sym);
          drawIntra(sym, await loadChartBars(sym, iv), win);
        },
        15_000, // preço ao vivo a cada 15 s (barras vêm da central, sem pedido novo fora da virada)
      );
      return;
    }
    const need = WINDOWS.find(([l]) => l === win)[1];
    if (!data || data.close.length < need + 1) {
      const lh =
        long.get(sym) && !(long.get(sym) instanceof Promise)
          ? long.get(sym)
          : await longHistory(sym);
      if (lh?.close?.length > (data?.close.length ?? 0)) data = lh;
    }
    // velas: a série com abertura/máxima/mínima (5 anos); sem ela o gráfico segue em linha e a nota avisa
    const oc = candleOn() && !cl.length ? await longOhlc(sym) : null;
    if (current !== token || token.win !== win || !document.getElementById("apChart")) return;
    if (cl.length && data?.close?.length > 1) return drawCmpDaily(sym, win, data, cl, alive);
    if (oc?.close?.length > 1) draw(sym, oc, win, extra);
    else if (data?.close?.length > 1) draw(sym, data, win, extra);
    else {
      const note = document.getElementById("apNote");
      if (note)
        note.textContent = `Sem histórico de preços disponível para ${sym} agora. Tente Recarregar em instantes.`;
    }
  };
  current = token;
  token.go = go;
  token.local = data;
  // legenda das marcas do IFR: aberta ou fechada fica salva (nuvem com as prefs)
  root?.querySelector("[data-ap-markleg]")?.addEventListener("toggle", (e) => {
    if (state.prefs.apMarkLeg === e.target.open) return;
    state.prefs.apMarkLeg = e.target.open;
    savePrefs();
  });
  if (!bound) {
    bound = true;
    document.addEventListener("click", (e) => {
      const menuBtn = e.target.closest("[data-ap-tamenu]");
      const menus = [...document.querySelectorAll("#drawerBody .ap-ta-menu")];
      const closeMenus = (keep) =>
        menus.forEach((m) => {
          if (m === keep) return;
          m.hidden = true;
          m.parentElement
            ?.querySelector("[data-ap-tamenu]")
            ?.setAttribute("aria-expanded", "false");
        });
      if (menuBtn) {
        const menu = menuBtn.parentElement?.querySelector(".ap-ta-menu");
        if (menu) {
          closeMenus(menu);
          closePalettes(null);
          menu.hidden = !menu.hidden;
          menuBtn.setAttribute("aria-expanded", String(!menu.hidden));
          return;
        }
      }
      // fora do menu (ou escolheu uma ferramenta de desenho): fecha
      const inMenu = e.target.closest(".ap-ta");
      if (!inMenu || e.target.closest("[data-ap-tool]")) closeMenus(null);
      closePalettes(e.target.closest("[data-cv-pal]") ?? (e.target.closest("[data-cv]") && e.target.closest(".ap-ta-menu, .ap-cmp")?.querySelector("[data-cv-pal]"))); // prettier-ignore
      const cv = e.target.closest("#drawerBody [data-cv]");
      if (cv) return togglePalette(cv);
      const cvHost = e.target.closest("#drawerBody [data-cv-pal]");
      if (cvHost) {
        const set = e.target.closest("[data-cv-set]");
        if (set) setCurveColor(cvHost.dataset.key, set.dataset.cvSet);
        else if (e.target.closest("[data-cv-reset]")) setCurveColor(cvHost.dataset.key, null);
        return;
      }
      const pt = e.target.closest("[data-ap-ptype]");
      if (pt) {
        const want = pt.dataset.apPtype === "candle";
        document.querySelectorAll("#drawerBody [data-ap-ptype]").forEach((x) => x.setAttribute("aria-pressed", String((x.dataset.apPtype === "candle") === want))); // prettier-ignore
        if (want !== candleOn()) toggleCandle();
        return;
      }
      if (e.target.closest("[data-ap-cmp-tg]")) {
        cmpOpen = !cmpOpen;
        paintCmpBar(current?.sym);
        if (cmpOpen) document.querySelector("#drawerBody [data-ap-cmp-form] input")?.focus();
        return;
      }
      if (e.target.closest("[data-ap-cmp-clear]") && current?.sym) {
        const s = current.sym;
        state.prefs.apCmp = withCmp(state.prefs, s, []);
        savePrefs();
        cmpLast = null;
        cmpOpen = false;
        paintCmpBar(s);
        return current?.go?.(current.win);
      }
      const cdel = e.target.closest("[data-ap-cmp-del]");
      if (cdel && current?.sym) {
        const s = current.sym;
        state.prefs.apCmp = withCmp(state.prefs, s, cmpList(state.prefs, s).filter((x) => x !== cdel.dataset.apCmpDel)); // prettier-ignore
        savePrefs();
        cmpLast = null;
        paintCmpBar(s);
        return current?.go?.(current.win);
      }
      const b = e.target.closest("[data-ap-win]");
      if (b) {
        ta.ruler = null; // a régua mede pontos da janela em que foi feita
        zoom = null; // janela nova abre inteira
        return current?.go?.(b.dataset.apWin);
      }
      const ss = e.target.closest("[data-ap-sess]");
      if (ss) {
        const k = ss.dataset.apSess;
        const ch = globalThis.Chart?.getChart?.(document.getElementById("apChart"));
        if (!ch || !zoom) return;
        const n = ch.data.labels.length;
        const sel = k === "all" ? [] : nextSessSel(zoom.sess, k);
        const run = sel.length ? sessSpan(lastSess, sel) : null;
        zoom = {
          ...zoom,
          sess: run ? sel : null,
          ...(run ?? { min: 0, max: n - 1 }),
          n,
          all: k === "all" || !sel.length,
        };
        return current?.go?.(current.win);
      }
      const ind = e.target.closest("[data-ap-ind]");
      if (ind) {
        const k = ind.dataset.apInd;
        const on = indOn(state.prefs);
        state.prefs.apInd = { ...on, [k]: !on[k] };
        savePrefs();
        ind.setAttribute("aria-pressed", String(!on[k]));
        return current?.go?.(current.win);
      }
      const tool = e.target.closest("[data-ap-tool]");
      if (tool) {
        ta.tool = tool.dataset.apTool;
        ta.plugin?.reset();
        ta.ruler = null;
        document.querySelectorAll("[data-ap-tool]").forEach((x) => x.setAttribute("aria-pressed", String(x === tool))); // prettier-ignore
        document.querySelector(".ap-plot")?.setAttribute("data-tool", ta.tool);
        const ch = globalThis.Chart?.getChart?.(document.getElementById("apChart"));
        if (ch) {
          ch.options.plugins.tooltip.enabled = ta.tool === "cross";
          ch.update("none");
        }
        return;
      }
      if (e.target.closest("[data-ap-clear]") && ta.sym) {
        const n = state.prefs.apDraw?.[ta.sym]?.length ?? 0;
        if (n && !confirm(`Apagar ${n} desenho(s) de ${ta.sym}?`)) return;
        const all = { ...(state.prefs.apDraw ?? {}) };
        delete all[ta.sym];
        state.prefs.apDraw = all;
        ta.ruler = null;
        savePrefs();
        current?.go?.(current.win);
      }
    });
    // cor livre: o seletor do sistema dispara a cada movimento; grava 150 ms depois do último
    let cvT = null;
    document.addEventListener("input", (e) => {
      const free = e.target.closest?.("#drawerBody [data-cv-free]");
      if (!free) return;
      const key = free.closest("[data-cv-pal]").dataset.key;
      const v = free.value;
      clearTimeout(cvT);
      cvT = setTimeout(() => setCurveColor(key, v), 150);
    });
    document.addEventListener("submit", (e) => {
      const f = e.target.closest?.("[data-ap-cmp-form]");
      if (!f || !current?.sym) return;
      e.preventDefault();
      const s = current.sym;
      const inp = f.querySelector("input");
      const r = addCmp(cmpList(state.prefs, s), inp?.value, s);
      const msg = f.querySelector("[data-ap-cmp-msg]");
      if (msg)
        msg.textContent = r.skipped.length
          ? `Fora: ${r.skipped.join(", ")} (repetido, o próprio ativo ou acima de ${CMP_MAX}).`
          : `até ${CMP_MAX} · todos partem do 1º ponto da janela`;
      if (!r.added.length) return;
      state.prefs.apCmp = withCmp(state.prefs, s, r.list);
      savePrefs();
      if (inp) inp.value = "";
      cmpLast = null;
      paintCmpBar(s);
      current?.go?.(current.win);
    });
    document.addEventListener(
      "keydown",
      (e) => {
        const menu = document.querySelector("#drawerBody .ap-ta-menu:not([hidden])");
        if (e.key === "Escape" && menu) {
          // Esc com o menu aberto fecha só o menu (não a janela do ativo)
          menu.hidden = true;
          menu.parentElement
            ?.querySelector("[data-ap-tamenu]")
            ?.setAttribute("aria-expanded", "false");
          e.stopImmediatePropagation();
          return;
        }
        // Esc com a paleta da comparação aberta fecha só a paleta
        if (e.key === "Escape" && closePalettes(null)) return e.stopImmediatePropagation();
        if (e.key !== "Escape" || !ta.plugin || ta.tool === "cross") return;
        // Esc com ferramenta ativa: cancela o desenho e volta à mira (não fecha a janela)
        ta.plugin.reset();
        ta.tool = "cross";
        document.querySelectorAll("[data-ap-tool]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.apTool === "cross"))); // prettier-ignore
        document.querySelector(".ap-plot")?.setAttribute("data-tool", "cross");
        const ch = globalThis.Chart?.getChart?.(document.getElementById("apChart"));
        if (ch) {
          ch.options.plugins.tooltip.enabled = true;
          ch.update("none");
        }
        e.stopImmediatePropagation();
      },
      true,
    );
  }
  go(DEFAULT_WIN);
  // preço grande ao vivo: a cada 15 s lê a cotação do app; quem não está em nenhuma lista busca a sua a cada minuto
  clearInterval(priceTick);
  let n = 0;
  const pt = async () => {
    if (current !== token || !document.getElementById("apPrice")) return clearInterval(priceTick);
    if (document.hidden) return;
    const has = state.live?.quotes?.[sym] ?? mkt.quotes[sym];
    want("panel", [sym]); // ativo aberto = 1º da fila das fontes rápidas (Yahoo direto + Webull) e camada quente
    if (!has && n++ % 4 === 0) await fetchQuotes([sym], { id: "panel", bg: false });
    paintPrice(sym);
    paintSpeed(sym);
  };
  paintSpeed(sym); // calcula já na abertura, sem esperar a cotação
  pt();
  priceTick = setInterval(pt, 15_000);
  // preço grande segue o preço do app a cada 1 s (18/12/2026: esperava 15 s e ficava atrás do preço de tela)
  clearInterval(priceFast);
  priceFast = setInterval(() => {
    if (current !== token || !document.getElementById("apPrice")) return clearInterval(priceFast);
    if (!document.hidden) paintPrice(sym);
  }, 1_000);
  // rentabilidade de todas as janelas (até 5A): busca o histórico longo se o local for curto
  if (!data || data.close.length < 1261)
    longHistory(sym).then((lh) => {
      if (current !== token || !lh?.close?.length) return;
      if (lh.close.length > (data?.close.length ?? 0)) data = lh;
      paintReturns(sym, data.close);
    });
}
