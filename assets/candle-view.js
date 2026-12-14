// Aba Carteira › Velas (14/12/2026, pedido do usuário): leitura das velas de 1 min, 5 min, 30 min e 1 hora de cada
// posição da carteira, em tempo real. Contas puras em assets/candle-read.js; aqui só a busca e o desenho.
// Descrição do que está acontecendo, não sinal (padrões reprovados como previsão: docs/ESTUDO-CANDLES-REVERSAO.md).
import { barsKey, seriesAnywhere, useBars } from "./bars-hub.js";
import {
  CONTROL,
  FRAMES,
  buildFrames,
  levels,
  planOf,
  readFrame,
  rsiLive,
  synth,
  toneOf,
} from "./candle-read.js";
import { esc, num, pctS as pctF } from "./format.js";
import { it, nameTip } from "./info-tips.js";
import { quotePx } from "./rsi-live.js";
import { fetchQuotes, hubQuote, liveQuote } from "./quote-hub.js";
import { usSession } from "./sessions.js";
import { hooks, state } from "./state.js";

const CHUNK = 40;
const rerender = () => hooks.render();
const offshore = (s) => !/\.SA$|[\^=]/.test(s);

/** Posições da carteira (exterior), da maior para a menor. */
const posRows = () =>
  (state.valuation?.rows ?? [])
    .filter((r) => r.qty > 0 && offshore(r.sym))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

function seriesFor(syms, win) {
  const out = { series: {}, loading: false };
  for (let k = 0; k < syms.length; k += CHUNK) {
    const e = useBars(barsKey({ symbols: syms.slice(k, k + CHUNK), win }), { bg: true, onUpdate: rerender }); // prettier-ignore
    Object.assign(out.series, e.data?.series ?? {});
    out.loading ||= !e.data && (e.loading || !e.err);
  }
  return out;
}

const pctS = (x, d = 2) => (x == null ? "–" : pctF(x, d));
const pxS = (x) => (x == null ? "–" : num(x, x >= 1000 ? 0 : x >= 10 ? 2 : 3));
const hhmm = (t) => new Date(t * 1000).toLocaleTimeString("pt-BR", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" }); // prettier-ignore
const SES = { pre: "pré", post: "pós", reg: "", night: "noite" };

/** Mini gráfico de velas (as últimas n) em SVG; a vela em formação vazada. */
export function miniSvg(cd, n = 16) {
  if (!cd?.t?.length) return `<div class="cv-svg cv-empty"></div>`;
  const s = Math.max(0, cd.t.length - n);
  const H = Math.max(...cd.h.slice(s));
  const L = Math.min(...cd.l.slice(s));
  const span = H - L || 1;
  const w = 8;
  const y = (v) => (2 + (40 * (H - v)) / span).toFixed(1);
  let g = "";
  for (let i = s, x = 0; i < cd.t.length; i++, x++) {
    const cls = cd.c[i] > cd.o[i] ? "u" : cd.c[i] < cd.o[i] ? "d" : "f";
    const cx = x * w + w / 2;
    const top = y(Math.max(cd.o[i], cd.c[i]));
    const bh = Math.max(1, y(Math.min(cd.o[i], cd.c[i])) - top);
    g += `<g class="${cls}${cd.prov[i] ? " p" : ""}${cd.s[i] !== "reg" ? " x" : ""}"><line x1="${cx}" x2="${cx}" y1="${y(cd.h[i])}" y2="${y(cd.l[i])}"/><rect x="${cx - 2.5}" y="${top}" width="5" height="${bh.toFixed(1)}"/></g>`; // prettier-ignore
  }
  return `<svg class="cv-svg" viewBox="0 0 ${n * w} 44" preserveAspectRatio="none" aria-hidden="true">${g}</svg>`;
}

/** IFR e plano (suporte/resistência) do tempo de vela. */
function planHtml(cd, px) {
  const v = rsiLive(cd);
  const ifr =
    v == null
      ? ""
      : `<p class="cv-ifr ${v >= 70 ? "dn" : v <= 30 ? "up" : ""}">IFR = ${num(v, 0)}</p>`;
  const p = planOf(levels(cd, px));
  if (!p) return ifr;
  const lines = [
    p.entry != null ? `<li class="up">Entrada se &gt; ${pxS(p.entry)}</li>` : "",
    p.hold ? `<li>Segurar entre ${pxS(p.hold[0])} e ${pxS(p.hold[1])}</li>` : "",
    p.exit != null ? `<li class="dn">Vender se &lt; ${pxS(p.exit)}</li>` : "",
  ].join("");
  return `${ifr}<ul class="cv-plan">${lines}</ul>`;
}

function frameCell(f, cd, r, px) {
  const head = `<div class="cv-fh"><b>${f.label}</b>${r?.ok ? `<small>${hhmm(r.t)}${SES[r.last.s] ? ` · ${SES[r.last.s]}` : ""}</small>` : ""}</div>`; // prettier-ignore
  if (!r) return `<div class="cv-f">${head}${miniSvg(cd)}<p class="muted">carregando…</p></div>`;
  const now = r.now ? `<p class="cv-now ${r.now.chg > 0 ? "up" : r.now.chg < 0 ? "dn" : ""}">Agora: vela ${r.now.chg > 0 ? `de alta ${pctS(r.now.chg)}` : r.now.chg < 0 ? `de baixa ${pctS(r.now.chg)}` : "sem variação"} <small>(em formação)</small></p>` : ""; // prettier-ignore
  if (!r.ok)
    return `<div class="cv-f">${head}${miniSvg(cd)}<p class="muted">${esc(r.reason)}</p>${now}</div>`;
  const tone = toneOf(r.ctl);
  return `<div class="cv-f">${head}${miniSvg(cd)}<p class="cv-ctl ${tone}">${CONTROL[r.ctl]}</p><p class="cv-txt">${esc(r.text)}</p>${now}${planHtml(cd, px)}</div>`; // prettier-ignore
}

const HELP =
  'Para cada posição, as velas de 1 min, 5 min, 30 min e 1 hora: o padrão da última vela FECHADA (doji, martelo, engolfo, marubozu, harami, três soldados…), se topos e fundos sobem ou caem, o tamanho da vela contra o movimento normal (ATR) e o volume contra o das últimas 20 velas da mesma sessão. A vela em formação aparece como "Agora" e muda até fechar. A frase de cima junta os 4 tempos (ex.: recuo de curto prazo dentro da alta de 30–60 min). É leitura do que está acontecendo, não sinal: no estudo de 13/12/2026 os padrões de vela não anteciparam o preço depois do custo.';

/** Tela da aba Velas. */
export function viewCandles(now = Date.now()) {
  const rows = posRows();
  if (!rows.length)
    return `<section class="card"><h2>Velas da carteira</h2><p class="muted">Sem posições no exterior. Importe a carteira em Posições.</p></section>`; // prettier-ignore
  const syms = rows.map((r) => r.sym);
  const c1 = seriesFor(syms, "c1");
  const m5 = seriesFor(syms, "rsix");
  if (typeof window !== "undefined")
    fetchQuotes(syms, { id: "candles", ttl: 30_000 }).then((x) => x?.fetched && rerender()).catch(() => {}); // prettier-ignore
  const nowS = Math.floor(now / 1000);
  const ses = usSession(now);
  const cards = rows.map((row) => {
    const sym = row.sym;
    const lp = quotePx(liveQuote(sym, now) ?? hubQuote(sym));
    const live = lp?.at ? { p: lp.px, t: lp.at, s: lp.ses } : null;
    const fr = buildFrames({ c1: c1.series[sym], m5: m5.series[sym] ?? seriesAnywhere(sym, "rsix"), live, nowS }); // prettier-ignore
    const reads = Object.fromEntries(
      FRAMES.map((f) => [f.id, fr[f.id] ? readFrame(fr[f.id]) : null]),
    );
    const sy = synth(reads);
    const day = row.dayPLPct;
    const px = lp?.px ?? row.price;
    const cells = FRAMES.map((f) => frameCell(f, fr[f.id], reads[f.id], px)).join("");
    return `<section class="card cv-card"><div class="cv-head"><button type="button" class="cv-sym" data-sym="${esc(sym)}">${esc(sym)}</button>${nameTip(row.name)}<span class="cv-px">US$ ${pxS(lp?.px ?? row.price)}${lp?.ses && lp.ses !== "reg" ? ` <small>${SES[lp.ses] ?? ""}</small>` : ""}</span><span class="cv-day ${day > 0 ? "up" : day < 0 ? "dn" : ""}">${pctS(day)}</span></div><p class="cv-sum ${sy.tone}"><b>${esc(sy.head)}</b>${sy.note ? ` <span class="cv-note">· ${esc(sy.note)}</span>` : ""}</p><div class="cv-grid">${cells}</div></section>`; // prettier-ignore
  });
  const sesTxt = ses === "open" ? "pregão" : ses === "pre" ? "pré-mercado" : ses === "post" ? "pós-mercado" : "mercado fechado (última leitura)"; // prettier-ignore
  const loading = c1.loading || m5.loading ? ` · <span class="muted">carregando velas…</span>` : "";
  return `<section class="card cv-top"><h2>Velas da carteira ${it(HELP)}</h2><p class="muted" data-keep>${rows.length} posições · ${sesTxt}${loading} · velas de 1 min, 5 min, 30 min e 1 hora; padrão só com a vela fechada.</p><p class="cv-seal" data-keep>Entrada/segurar/vender = níveis de suporte e resistência de cada tempo (topos e fundos recentes), regra técnica simples e não testada; padrões de vela reprovados como previsão (estudo de 13/12/2026). Material educativo, não é recomendação.</p></section>${cards.join("")}`; // prettier-ignore
}
