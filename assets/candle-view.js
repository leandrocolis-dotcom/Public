// Aba Carteira › Velas (14/12/2026, pedido do usuário): leitura das velas de 1 min, 5 min, 30 min e 1 hora de cada
// posição da carteira, em tempo real. Contas puras em assets/candle-read.js; aqui só a busca e o desenho.
// Descrição do que está acontecendo, não sinal (padrões reprovados como previsão: docs/ESTUDO-CANDLES-REVERSAO.md).
import { barsKey, seriesAnywhere, useBars } from "./bars-hub.js";
import { CONTROL, DAY_FRAME, FRAMES, buildFrames, dayFrame, levels, openOf, readFrame, toneOf } from "./candle-read.js"; // prettier-ignore
import { fetchJSON } from "./net.js";
import {
  BAND_TXT,
  MTFA_CFG,
  ORDER,
  ROLE,
  UNDERLYING,
  alignment,
  dayMarks,
  dirScore,
  mtfaEvents,
  priceMap,
  riskSim,
  rrOf,
  rsiRead,
  rvolBand,
  rvolCum,
  scenario,
  scenarios,
  scoreBand,
  setupQuality,
  signalOf,
  underlyingCtx,
  volRegimeOf,
  vwapOf,
} from "./mtfa.js";
import { esc, num, pctS as pctF } from "./format.js";
import { it, nameTip } from "./info-tips.js";
import { TERM_TIP, patternTip, tipPatterns } from "./candle-glossary.js";
import {
  RX_MAX,
  RX_N,
  RX_TF,
  rsiMap,
  rsiMapLines,
  rxChartHtml,
  rxLadder,
  rxSpan,
  rxVerdict,
} from "./raiox.js";
import { quotePx } from "./rsi-live.js";
import { parseWatchlist } from "./watchlist.js";
import { fetchQuotes, hubQuote, liveQuote } from "./quote-hub.js";
import { nyClock, usSession } from "./sessions.js";
import { hooks, savePrefs, state } from "./state.js";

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
const ddmm = (t) => new Date(t * 1000).toLocaleDateString("pt-BR", { timeZone: "America/New_York", day: "2-digit", month: "2-digit" }); // prettier-ignore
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

// ---------- MTFA (14/12/2026, pedido do usuário: análise integrada 60 → 30 → 5 → 1 min; contas em assets/mtfa.js) ----------

const ORD_FR = ORDER.map((id) => FRAMES.find((f) => f.id === id));
const SIGTXT = (v) => (v == null ? "–" : v >= 1 ? "Forte compra" : v > 0 ? "Leve compra" : v <= -1 ? "Forte venda" : v < 0 ? "Leve venda" : "Neutro"); // prettier-ignore
const toneV = (v) => (v == null ? "na" : v > 0 ? "up" : v < 0 ? "dn" : "flat");
const ICON = { up: "▲", dn: "▼", flat: "◆", na: "·", warn: "⚠", info: "ⓘ" };
const chip = (lbl, val, tone, tip = "") =>
  `<span class="mt-chip ${tone}"${tip ? ` title="${esc(tip)}"` : ""}><small>${term(lbl.replace(/ \d+$| estend\.$/, ""), esc(lbl))}</small><b>${ICON[tone] ?? ""} ${val}</b></span>`; // prettier-ignore
// termo com balão (toque ou mouse), texto do glossário
const tt = (label, tip) => (tip ? `<span class="tipc cv-tt" role="button" tabindex="0" data-tip="${esc(tip)}">${label}</span>` : label); // prettier-ignore
const term = (k, label = k) => tt(label, TERM_TIP[k]);
const STRUCT = { up: "topos e fundos subindo", down: "topos e fundos caindo", side: "lateral" };

/** Pesos do score (prefs.mtfa.w, editáveis); soma qualquer, limites fixos. */
const weights = () => ({ ...MTFA_CFG.w, ...(state.prefs.mtfa?.w ?? {}) });

/** Relógio de NY rápido: deslocamento do momento atual aplicado a toda vela (muda só na troca de horário). */
function nyFns(nowMs) {
  const { min } = nyClock(nowMs);
  const utcMin = Math.floor(nowMs / 60000) % 1440;
  let off = (min - utcMin) * 60;
  if (off > 43200) off -= 86400;
  if (off < -43200) off += 86400;
  const dayOf = (t) => new Date((t + off) * 1000).toISOString().slice(0, 10);
  const minOf = (t) => Math.floor(((((t + off) % 86400) + 86400) % 86400) / 60);
  return { dayOf, minOf, day: dayOf(Math.floor(nowMs / 1000)), minNow: min };
}

const alertLog = new Map(); // sym → [{ at, text, kind }]
const prevState = new Map(); // sym → estado para mtfaEvents
const COOLDOWN = 10 * 60_000;

function trackEvents(sym, cur, now) {
  const ev = mtfaEvents(prevState.get(sym), cur);
  prevState.set(sym, cur);
  const log = alertLog.get(sym) ?? [];
  for (const e of ev) {
    const last = log.find((x) => x.key === e.key);
    if (last && now - last.at < COOLDOWN) continue;
    log.unshift({ ...e, at: now, px: cur.px, status: "confirmado (vela fechada)" });
  }
  alertLog.set(sym, log.slice(0, 8));
  return alertLog.get(sym);
}

/** Toda a análise de um ativo. */
export function analyze({ sym, fr, reads, px, chg, now, quoteChg }) {
  const clock = nyFns(now);
  const sig = Object.fromEntries(ORDER.map((id) => [id, signalOf(reads[id])]));
  const { score, contrib } = dirScore(sig, weights());
  const band = scoreBand(score);
  const align = alignment(contrib, score);
  const sc = scenario(sig);
  const atr = reads.m5?.ok ? reads.m5.unit : null;
  const regular = usSession(now) === "open";
  const vwap = vwapOf(fr.m5, { ...clock, ext: !regular, px, atr });
  const rvol = rvolCum(fr.m5, { ...clock, ses: regular ? "reg" : "pre" });
  const marks = dayMarks(fr.m5, clock);
  const rsis = Object.fromEntries(ORDER.map((id) => [id, fr[id] ? rsiRead(fr[id], reads[id]?.unit) : null])); // prettier-ignore
  const map = priceMap({ frames: fr, px, atr, vwap, marks });
  const scen = scenarios({ frames: fr, px, atr, vwap, sig, rsi5: rsis.m5, rvol });
  const volRegime = volRegimeOf(atr, fr.m5);
  const rrB = rrOf(scen.buy, px);
  const rrS = rrOf(scen.sell, px);
  const qB = setupQuality({ side: 1, align, score, reads, vwap, rvol, sig, rr: rrB, atr, volRegime }); // prettier-ignore
  const qS = setupQuality({ side: -1, align, score, reads, vwap, rvol, sig, rr: rrS, atr, volRegime }); // prettier-ignore
  const und = underlyingCtx(sym, quoteChg);
  const l5 = fr.m5 ? levels(fr.m5, px) : null;
  const a3060 = sig.m60 && sig.m30 && Math.sign(sig.m60) === Math.sign(sig.m30) ? Math.sign(sig.m60) : 0; // prettier-ignore
  const events = trackEvents(sym, { band, align3060: a3060, vwapAbove: vwap ? vwap.above : null, px, res: l5?.r, sup: l5?.s, rvolX: rvol >= 2 }, now); // prettier-ignore
  return { sym, sig, score, contrib, band, align, sc, atr, vwap, rvol, marks, rsis, map, scen, volRegime, rrB, rrS, qB, qS, und, events, px, chg }; // prettier-ignore
}

/** Frase do diagnóstico (regras, sem texto livre). */
function diagnosis(a) {
  const big = [a.sig.m60, a.sig.m30].filter((x) => x != null);
  const small = [a.sig.m5, a.sig.m1].filter((x) => x != null);
  const dirTxt = (arr) => {
    const s = arr.reduce((x, y) => x + y, 0);
    return !arr.length
      ? "sem leitura"
      : s > 0.4
        ? "compradores"
        : s < -0.4
          ? "vendedores"
          : "indefinição";
  };
  const b = dirTxt(big);
  const sm = dirTxt(small);
  const p1 = `Os tempos maiores (60/30 min) mostram ${b}; os menores (5/1 min), ${sm}.`;
  const p2 = { pullback: "Pode ser pullback, não reversão.", bounce: "Repique sem confirmação estrutural de reversão.", conflict: "Baixa clareza entre os tempos.", alignUp: "Tudo alinhado na compra: avaliar se o movimento já está esticado.", alignDn: "Tudo alinhado na venda: avaliar se o movimento já está esticado." }[a.sc.id] ?? ""; // prettier-ignore
  return `${p1} ${p2}`.trim();
}

const fmtAtr = (x) => (x == null ? "" : ` · ${x > 0 ? "+" : ""}${num(x, 1)} ATR`);

function summaryLine(a) {
  const st = SIGTXT(a.sig.m60).toLowerCase();
  const setup = a.sig.m5 == null ? "sem leitura" : a.scen.buy.status === "em formação" ? "compra em formação" : a.scen.sell.status === "em formação" ? "venda em formação" : "não confirmado"; // prettier-ignore
  const trig =
    a.sig.m1 == null ? "–" : a.sig.m1 > 0 ? "comprador" : a.sig.m1 < 0 ? "vendedor" : "aguardando";
  const q = Math.max(a.qB.total, a.qS.total);
  const next = [a.scen.buy.confirm != null ? `> ${pxS(a.scen.buy.confirm)}` : null, a.scen.sell.confirm != null ? `< ${pxS(a.scen.sell.confirm)}` : null].filter(Boolean).join(" ou "); // prettier-ignore
  return `<p class="mt-ultra" data-keep><b>${term("Estrutura")}</b> ${esc(st)} · <b>${term("Direção")}</b> ${esc(BAND_TXT[a.band].toLowerCase())} · <b>${term("Setup")}</b> ${esc(setup)} · <b>${term("Gatilho")}</b> ${trig} · <b>${term("Score")}</b> ${a.score > 0 ? "+" : ""}${num(a.score, 0)}/100 · <b>${term("Qualidade")}</b> ${q}/100${next ? ` · <b>Próximo</b> ${next}` : ""}</p>`; // prettier-ignore
}

function gauge(score) {
  const x = Math.max(0, Math.min(100, (score + 100) / 2));
  return `<span class="mt-gauge" title="Score direcional −100 a +100: mede direção, não chance de acerto"><i style="left:${x}%"></i></span>`; // prettier-ignore
}

function stripHtml(a) {
  const v = a.vwap;
  const vt = v ? `${pxS(v.w)} ${v.above ? "acima" : "abaixo"} ${pctS(v.dist)}` : "N/D";
  return `<div class="mt-strip">${[
    chip("Estrutura 60", SIGTXT(a.sig.m60), toneV(a.sig.m60)),
    chip("Viés 30", SIGTXT(a.sig.m30), toneV(a.sig.m30)),
    chip("Setup 5", SIGTXT(a.sig.m5), toneV(a.sig.m5)),
    chip("Momentum 1", SIGTXT(a.sig.m1), toneV(a.sig.m1)),
    chip(v?.ext ? "VWAP estend." : "VWAP", vt, v ? (v.above ? "up" : "dn") : "na", v ? `Distância ${num(v.distAtr ?? 0, 1)} ATR · ${v.crosses} cruzamentos hoje · inclinação ${v.slope > 0 ? "subindo" : v.slope < 0 ? "caindo" : "plana"}` : "Sem volume hoje"), // prettier-ignore
    chip("ATR 5", a.atr ? `${pxS(a.atr)} (${pctS(a.atr / a.px)})` : "N/D", "info"),
    chip("RVOL", a.rvol != null ? `${num(a.rvol, 2)}x ${rvolBand(a.rvol)}` : "N/D", a.rvol == null ? "na" : a.rvol >= 1.5 ? "up" : a.rvol < 0.7 ? "flat" : "info", "Volume acumulado de hoje contra a média dos pregões anteriores até o mesmo minuto (mesma sessão)"), // prettier-ignore
    chip("Alinhamento", a.align.pct == null ? "–" : `${a.align.pct}% · ${a.align.agree}/${a.align.active}`, a.align.level === "strong" ? toneV(a.score) : a.align.level === "conflict" ? "warn" : "info", a.align.label), // prettier-ignore
    chip("Volatilidade", a.volRegime ?? "N/D", a.volRegime ? "info" : "na"),
    `<span class="mt-chip ${toneV(a.score)}"><small>Score</small><b>${a.score > 0 ? "+" : ""}${num(a.score, 0)}</b>${gauge(a.score)}</span>`,
  ].join("")}</div>`;
}

function rsiLine(r) {
  if (!r) return "";
  const dir = r.slope > 1 ? "subindo" : r.slope < -1 ? "caindo" : "estável";
  const extra = [r.cross ? `cruzou 50 para ${r.cross}` : null, r.div?.text, r.fs?.text]
    .filter(Boolean)
    .join(" · ");
  return `<p class="cv-ifr ${r.zone.tone}" title="IFR 14 das velas fechadas">IFR ${num(r.v, 0)} ${dir} · ${esc(r.zone.text)}${extra ? ` · ${esc(extra)}` : ""}</p>`; // prettier-ignore
}

function frameCell(f, cd, r, px, a) {
  const main = f.id === "m5";
  const day = f.id === "d1";
  const when = !r?.ok ? "" : day ? `fechada ${ddmm(r.t)}` : `fechada ${hhmm(r.t)}${SES[r.last.s] ? ` · ${SES[r.last.s]}` : ""}`; // prettier-ignore
  const head = `<div class="cv-fh"><b>${f.label}</b> <small class="mt-role">${ROLE[f.id] ?? "Contexto de vários dias (fora do score)"}</small>${when ? `<small>${when}</small>` : ""}</div>`; // prettier-ignore
  const cls = `cv-f${main ? " mt-main" : ""}${day ? " cv-day1" : ""}`;
  if (!r) return `<div class="${cls}">${head}${miniSvg(cd)}<p class="muted">${day && a.d1done ? "sem velas diárias na fonte" : "carregando…"}</p></div>`; // prettier-ignore
  const now = r.now ? `<p class="cv-now mt-prov ${r.now.chg > 0 ? "up" : r.now.chg < 0 ? "dn" : ""}">Provisória: ${r.now.chg > 0 ? `alta ${pctS(r.now.chg)}` : r.now.chg < 0 ? `baixa ${pctS(r.now.chg)}` : "sem variação"}</p>` : ""; // prettier-ignore
  if (!r.ok) return `<div class="${cls}">${head}${miniSvg(cd)}<p class="muted">${esc(r.reason)}</p>${now}</div>`; // prettier-ignore
  const lv = levels(cd, px);
  const vr = r.volRel != null ? ` · ${term("RVOL")} vela ${num(r.volRel, 1)}x` : "";
  const lvTxt = lv ? `<p class="mt-lv"><span class="up">compra &gt; ${pxS(lv.r)}</span> · <span class="dn">venda &lt; ${pxS(lv.s)}</span></p>` : ""; // prettier-ignore
  return `<div class="${cls}">${head}${miniSvg(cd)}<p class="cv-ctl ${toneOf(r.ctl)}">${SIGTXT(a.sig[f.id])} · ${CONTROL[r.ctl]}</p><p class="cv-txt">${tipPatterns(esc(r.text), tt)} · ${STRUCT[r.struct]}${vr}</p>${cdlLine(r)}${rsiLine(a.rsis[f.id])}${lvTxt}${now}</div>`; // prettier-ignore
}

/** Padrões TA-Lib da última vela fechada (ex. "Martelo ▲ após queda · Harami cruz ▲"). */
function cdlLine(r) {
  if (!r?.cdl?.length) return `<p class="cv-cdl muted small" title="Nenhum dos 32 padrões da TA-Lib termina nesta vela fechada">Padrão: nenhum</p>`; // prettier-ignore
  const one = (p) => {
    const arrow = p.dir > 0 ? "▲" : p.dir < 0 ? "▼" : "◆";
    const tone = p.dir > 0 ? "up" : p.dir < 0 ? "dn" : "";
    const tip = `${p.ta}${p.strict === 80 ? " (versão menos estrita: uma ponta igual)" : ""} · ${p.ctx}`;
    const ex = patternTip(p.name);
    return `<span class="${tone}">${tt(esc(p.name), ex ? `${ex}\n${tip}` : tip)} ${arrow}</span>`;
  };
  return `<p class="cv-cdl small">Padrão: ${r.cdl.slice(0, 3).map(one).join(" · ")} <span class="muted">${esc(r.cdl[0].ctx)}</span></p>`; // prettier-ignore
}

function mapHtml(a) {
  if (!a.map.length) return `<p class="muted">Sem níveis ainda.</p>`;
  const rows = [...a.map, { p: a.px, now: true }].sort((x, y) => y.p - x.p);
  return `<ul class="mt-map">${rows.map((g) => (g.now ? `<li class="mt-now"><b>${pxS(g.p)}</b> preço atual</li>` : `<li class="${g.d > 0 ? "up" : "dn"} ${g.kind}"><b>${pxS(g.p)}</b> ${esc(g.srcs.join(" · "))} <small>${g.d > 0 ? "+" : ""}${num(g.d, 2)} · ${pctS(g.pct)}${fmtAtr(g.atr)}</small></li>`)).join("")}</ul><p class="muted small">Níveis de regra (pivôs de cada tempo) em negrito com traço; demais = marcos do dia (pré, pregão, abertura, fechamento anterior, faixa de abertura).</p>`; // prettier-ignore
}

function scenHtml(a) {
  const one = (sc, q, rr, title, tone) => `<div class="mt-sc ${tone}"><b>${title}</b> <span class="tag">${esc(sc.status)}</span>
<p>Gatilho ${pxS(sc.trigger)} · confirmação ${pxS(sc.confirm)} · invalida em ${pxS(sc.invalid)}${sc.targets.length ? ` · referências ${sc.targets.map(pxS).join(", ")}` : ""}${rr ? ` · R/R ${num(rr, 1)}` : ""}</p>
${sc.needs.length ? `<p class="muted small">Falta: ${esc(sc.needs.join("; "))}</p>` : ""}
<p class="small" title="${esc(Object.entries(q.f).map(([k, v]) => `${k}: ${v}`).join(" · "))}">Qualidade ${q.total}/100 · ${esc(q.label)}</p></div>`; // prettier-ignore
  const w = a.scen.wait.why;
  return `<div class="mt-scs">${one(a.scen.buy, a.qB, a.rrB, "Comprador", "up")}${one(a.scen.sell, a.qS, a.rrS, "Vendedor", "dn")}<div class="mt-sc flat"><b>Espera</b><p>${w.length ? esc(w.join("; ")) : "Nenhum motivo forte de espera agora."}</p></div></div>`; // prettier-ignore
}

function riskHtml(a) {
  const risks = [
    usSession(Date.now()) === "pre" ? "Pré-mercado: menor liquidez e sensível à abertura" : null,
    a.marks?.or5?.forming ? "Faixa de abertura ainda em formação" : null,
    a.rsis.m5?.zone.id === "ib"
      ? "IFR 5 min ≥ 70: intensidade, possível extensão (não é venda automática)"
      : null,
    a.rsis.m5?.zone.id === "is" ? "IFR 5 min ≤ 30: não é compra automática" : null,
    a.vwap && a.vwap.distAtr != null && Math.abs(a.vwap.distAtr) >= 2
      ? `Preço a ${num(Math.abs(a.vwap.distAtr), 1)} ATR da VWAP: esticado`
      : null,
    a.rvol == null ? "RVOL indisponível (precisa de 2+ pregões na base)" : null,
  ].filter(Boolean);
  const und = a.und ? `<p class="small"><b>Subjacente${a.und.inv ? " (ETF inverso)" : ""}:</b> ${esc(a.und.text)} ${a.und.refs.map((x) => `<span class="${x.ch > 0 ? "up" : x.ch < 0 ? "dn" : ""}">${esc(x.r)} ${pctS(x.ch)}</span>`).join(" ")}</p>` : ""; // prettier-ignore
  const ev = a.events.length ? `<ul class="mt-ev">${a.events.map((e) => `<li><small>${new Date(e.at).toLocaleTimeString("pt-BR", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" })}</small> <b>${esc(e.kind)}</b> ${esc(e.text)} · ${pxS(e.px)} <small>${e.status}</small></li>`).join("")}</ul>` : `<p class="muted small">Sem alertas desde que a aba abriu.</p>`; // prettier-ignore
  return `${und}${risks.length ? `<ul class="mt-risk">${risks.map((r) => `<li>⚠ ${esc(r)}</li>`).join("")}</ul>` : ""}${ev}`;
}

function simHtml(a) {
  const sc = a.score >= 0 ? a.scen.buy : a.scen.sell;
  const v = (x) => (x == null ? "" : x.toFixed(2));
  const m = simMem.get(a.sym) ?? {};
  const g = (k, d) => esc(m[k] ?? d);
  const side = m.side ?? sc.side;
  return `<form class="mt-sim" data-mtsim="${esc(a.sym)}" data-no-swipe>
<label>Lado <select name="side"><option value="long"${side === "long" ? " selected" : ""}>Compra</option><option value="short"${side === "short" ? " selected" : ""}>Venda</option></select></label>
<label>Entrada <input name="entry" inputmode="decimal" value="${g("entry", v(sc.confirm ?? a.px))}"></label>
<label>Stop <input name="stop" inputmode="decimal" value="${g("stop", v(sc.invalid))}"></label>
<label>Alvo <input name="target" inputmode="decimal" value="${g("target", v(sc.targets[0]))}"></label>
<label>Capital US$ <input name="capital" inputmode="decimal" value="${g("capital", "10000")}"></label>
<label>Risco máx. % <input name="riskPct" inputmode="decimal" value="${g("riskPct", "1")}"></label>
<label>Custos US$ <input name="cost" inputmode="decimal" value="${g("cost", "5")}"></label>
<label>Slippage/ação <input name="slip" inputmode="decimal" value="${g("slip", "0.01")}"></label>
<output class="mt-simout">${simText(m.side ? m : { side, entry: g("entry", v(sc.confirm ?? a.px)), stop: g("stop", v(sc.invalid)), target: g("target", v(sc.targets[0])), capital: g("capital", "10000"), riskPct: g("riskPct", "1"), cost: g("cost", "5"), slip: g("slip", "0.01") })}</output></form><p class="muted small">Simulação com níveis editáveis; não envia ordem. Custos padrão = corretagem BTG por ordem.</p>`; // prettier-ignore
}

/** Resultado do simulador (sem redesenhar a aba). */
export function simOut(form) {
  const f = Object.fromEntries(new FormData(form).entries());
  simMem.set(form.dataset.mtsim, f);
  const o = form.querySelector(".mt-simout");
  if (o) o.innerHTML = simText(f);
}

function simText(f) {
  const r = riskSim(f);
  return r.err
    ? `<span class="dn">${esc(r.err)}</span>`
    : `Risco/ação ${num(r.riskU, 3)} · retorno/ação ${num(r.rewU, 3)} · <b>R/R ${num(r.rr, 2)}</b>${r.qty != null ? ` · qtd ${r.qty} · risco US$ ${num(r.risk, 2)} · retorno US$ ${num(r.reward, 2)} · exposição US$ ${num(r.exposure, 0)} (${pctS(r.expPct, 1)} do capital)` : ""}`; // prettier-ignore
}

function weightsHtml() {
  const w = weights();
  return `<form class="mt-w" data-mtw data-no-swipe>${ORDER.map((id) => `<label>${FRAMES.find((f) => f.id === id).label} <input name="${id}" inputmode="decimal" value="${w[id]}"></label>`).join("")}<span class="muted small">Pesos do score (padrão 25/30/35/10). Hipóteses para backtest.</span></form>`; // prettier-ignore
}

let bound = false;
const openSet = new Set();
const simMem = new Map(); // valores digitados no simulador, por ativo (só nesta sessão)
function bindOnce() {
  if (bound || typeof document === "undefined") return;
  bound = true;
  document.addEventListener(
    "toggle",
    (e) => {
      const d = e.target;
      if (!d.matches?.("details.mt-more[data-k]")) return;
      // "top|pat" abre por padrão: o conjunto guarda quando foi FECHADO
      const inv = d.dataset.k === "top|pat";
      if (d.open !== inv) openSet.add(d.dataset.k);
      else openSet.delete(d.dataset.k);
    },
    true,
  );
  document.addEventListener("input", (e) => {
    const sim = e.target.closest?.("form[data-mtsim]");
    if (sim) simOut(sim);
  });
  document.addEventListener("change", (e) => {
    const f = e.target.closest?.("form[data-mtw]");
    if (!f) return;
    const w = {};
    for (const id of ORDER) {
      const x = Number(String(f.elements[id].value).replace(",", "."));
      if (Number.isFinite(x) && x >= 0) w[id] = x;
    }
    state.prefs.mtfa = { ...(state.prefs.mtfa ?? {}), w };
    savePrefs();
    rerender();
  });
  // Raio X: zoom (botões, roda do mouse, pinça) e arrasto para o passado, só no gráfico do ativo
  const keyOf = (t) => t.closest?.(".rx-ch[data-rxk]")?.dataset.rxk;
  const cur = (k) => {
    const a = rxLast.get(k);
    const v = rxView.get(k) ?? {};
    return a ? rxSpan(a.cd.t.length, v.n, v.off) : null;
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-rxfull]")) {
      state.prefs.apCandle = true; // abre em velas; o data-sym abre a janela do ativo
      savePrefs();
    }
    const b = e.target.closest?.("[data-rxz]");
    const k = b && keyOf(b);
    const c = k && cur(k);
    if (!c) return;
    const z = b.dataset.rxz;
    if (z === "reset") rxSet(k, RX_N, 0);
    else rxSet(k, z === "in" ? c.n / 1.5 : c.n * 1.5, c.off);
  });
  document.addEventListener(
    "wheel",
    (e) => {
      const k = keyOf(e.target);
      const c = k && cur(k);
      if (!c) return;
      e.preventDefault();
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY))
        rxSet(k, c.n, c.off + Math.sign(e.deltaX) * Math.max(1, c.n / 20));
      else rxSet(k, c.n * (e.deltaY > 0 ? 1.15 : 1 / 1.15), c.off);
    },
    { passive: false },
  );
  const pts = new Map();
  let drag = null;
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest?.(".rx-ch[data-rxk] svg")?.closest(".rx-ch");
    if (!el || e.button > 0) return;
    const k = el.dataset.rxk;
    const c = cur(k);
    if (!c) return;
    pts.set(e.pointerId, e.clientX);
    const xs = [...pts.values()];
    drag = { k, w: el.getBoundingClientRect().width || 1, x0: xs[0], n0: c.n, off0: c.off, d0: xs.length > 1 ? Math.abs(xs[1] - xs[0]) : 0 }; // prettier-ignore
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag || !pts.has(e.pointerId)) return;
    pts.set(e.pointerId, e.clientX);
    const xs = [...pts.values()];
    if (xs.length > 1 && drag.d0)
      rxSet(drag.k, (drag.n0 * drag.d0) / Math.max(10, Math.abs(xs[1] - xs[0])), drag.off0);
    else rxSet(drag.k, drag.n0, drag.off0 + ((xs[0] - drag.x0) / drag.w) * drag.n0);
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (!pts.size) drag = null;
  };
  document.addEventListener("pointerup", up);
  document.addEventListener("pointercancel", up);
  // Raio X: tempo do gráfico, tirar ativo, adicionar ativos
  document.addEventListener("click", (e) => {
    const tf = e.target.closest?.("[data-rxtf]");
    const del = e.target.closest?.("[data-rxdel]");
    if (!tf && !del) return;
    const rx = rxPrefs();
    if (tf) rx.tf = tf.dataset.rxtf;
    if (del) rx.syms = rx.syms.filter((x) => x !== del.dataset.rxdel);
    state.prefs.raiox = rx;
    savePrefs();
    rerender();
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest?.("form[data-rxadd]");
    if (!f) return;
    e.preventDefault();
    const rx = rxPrefs();
    rx.syms = addSyms(rx.syms, f.elements.syms.value);
    state.prefs.raiox = rx;
    savePrefs();
    rerender();
  });
  document.addEventListener("change", (e) => {
    if (!e.target.matches?.("select[data-cvsort]")) return;
    state.prefs.cvSort = e.target.value;
    savePrefs();
    rerender();
  });
}

const HELP =
  "Análise em múltiplos tempos (60 → 30 → 5 → 1 min). Cada tempo é classificado pela leitura das velas FECHADAS (forte/leve compra, neutro, leve/forte venda). Score = 60 min × 25 + 30 min × 30 + 5 min × 35 + 1 min × 10 (−100 a +100): mede direção, não chance de acerto. Alinhamento = |score| ÷ soma das contribuições. Cenários são condicionais (se… então…), qualidade do setup 0–100 por lado. Padrões: os 32 principais da TA-Lib (mesmas regras e parâmetros, conferidos barra a barra contra o pacote oficial), só na vela FECHADA; ▲ altista, ▼ baixista, ◆ indecisão; contexto = movimento das 5 velas anteriores. Padrões de vela foram reprovados como previsão no estudo do app: é descrição, não sinal. Regras registradas em 14/12/2026, sem backtest ainda: modo sombra. Material educativo, não é recomendação.";

/** Velas diárias (1 ano com abertura/máxima/mínima) da carteira, uma busca por dia em lotes de 40. */
const dayData = { key: "", series: {}, loading: false, failAt: 0 };
function dailyFor(syms, now) {
  const key = `${new Date(now).toISOString().slice(0, 10)}|${[...syms].sort().join(",")}`;
  // falha de rede: tenta de novo em 60 s (antes marcava o dia como buscado e o Diário ficava "carregando…")
  const due = dayData.key !== key && !dayData.loading && now - dayData.failAt > 60_000;
  if (due && typeof window !== "undefined") {
    dayData.loading = true;
    const lots = [];
    for (let i = 0; i < syms.length; i += 40) lots.push(syms.slice(i, i + 40));
    Promise.all(
      lots.map((l) =>
        fetchJSON(`api/history?symbols=${encodeURIComponent(l.join(","))}&range=1y&ohlc=1`, {
          bg: true,
        }).catch(() => null),
      ),
    ) // prettier-ignore
      .then((js) => {
        if (!js.some((j) => j?.series)) {
          dayData.failAt = Date.now();
          return;
        }
        dayData.series = Object.assign({}, ...js.map((j) => j?.series ?? {}));
        dayData.key = key;
        dayData.failAt = 0;
      })
      .finally(() => {
        dayData.loading = false;
        rerender();
      });
  }
  return { ...dayData, done: dayData.key === key };
}

/** Tela da aba Velas. */
export function viewCandles(now = Date.now()) {
  bindOnce();
  const rows = posRows();
  if (!rows.length)
    return `<section class="card"><h2>Velas da carteira</h2><p class="muted">Sem posições no exterior. Importe a carteira em Posições.</p></section>`; // prettier-ignore
  return board(rows, now);
}

/** Leitura e cartões de uma lista de ativos (Velas = carteira; Raio X = lista do usuário, com o gráfico do IFR). */
function board(rows, now, rx = null) {
  const syms = rows.map((r) => r.sym);
  const refs = [...new Set(syms.flatMap((s) => UNDERLYING[s]?.refs ?? []))];
  const c1 = seriesFor(syms, "c1");
  const m5 = seriesFor(syms, "rsix");
  const day1 = dailyFor(syms, now);
  if (typeof window !== "undefined")
    fetchQuotes([...syms, ...refs], { id: rx ? "raiox" : "candles", ttl: 30_000 }).then((x) => x?.fetched && rerender()).catch(() => {}); // prettier-ignore
  const quoteChg = (s) => {
    const q = hubQuote(s);
    return q?.p > 0 && q?.pc > 0 ? q.p / q.pc - 1 : null;
  };
  const nowS = Math.floor(now / 1000);
  const ses = usSession(now);
  const list = rows.map((row) => {
    const sym = row.sym;
    const lp = quotePx(liveQuote(sym, now) ?? hubQuote(sym));
    const live = lp?.at ? { p: lp.px, t: lp.at, s: lp.ses } : null;
    const fr = buildFrames({ c1: c1.series[sym], m5: m5.series[sym] ?? seriesAnywhere(sym, "rsix"), live, nowS }); // prettier-ignore
    const reads = Object.fromEntries(FRAMES.map((f) => [f.id, fr[f.id] ? readFrame(fr[f.id]) : null])); // prettier-ignore
    const px = lp?.px ?? row.price ?? hubQuote(sym)?.p;
    const a = analyze({ sym, fr, reads, px, chg: row.dayPLPct ?? quoteChg(sym), now, quoteChg });
    // diário: mesma leitura das velas, só descrição (fora do score, dos cenários e dos alertas)
    const q = hubQuote(sym);
    fr.d1 = dayFrame(day1.series[sym], q, q?.t ? openOf(fr.m5 ?? m5.series[sym], new Date(q.t * 1000).toLocaleDateString("en-CA", { timeZone: "America/New_York" })) : null, ses === "open", now); // prettier-ignore
    reads.d1 = fr.d1 ? readFrame(fr.d1) : null;
    a.sig.d1 = signalOf(reads.d1);
    a.rsis.d1 = fr.d1 ? rsiRead(fr.d1, reads.d1?.unit) : null;
    a.d1done = day1.done;
    return { row, lp, fr, reads, a };
  });
  const sort = state.prefs.cvSort ?? "value";
  const key = { score: (x) => -Math.abs(x.a.score), align: (x) => -(x.a.align.pct ?? -1), quality: (x) => -Math.max(x.a.qB.total, x.a.qS.total) }[sort]; // prettier-ignore
  if (key) list.sort((x, y) => key(x) - key(y));
  const cards = list.map(({ row, lp, fr, reads, a }) => {
    const sym = row.sym;
    const day = row.dayPLPct ?? a.chg;
    const cells = [DAY_FRAME, ...ORD_FR].map((f) => frameCell(f, fr[f.id], reads[f.id], a.px, a)).join(""); // prettier-ignore
    const upd = lp?.at ? hhmm(lp.at) : "–";
    const diagA = `<div class="mt-diag"><span><small>Tendência estrutural</small><b class="${toneV(a.sig.m60)}">${SIGTXT(a.sig.m60)}</b></span><span><small>Viés operacional</small><b class="${toneV(a.score)}">${esc(BAND_TXT[a.band])}</b></span><span><small>Momentum imediato</small><b class="${toneV(a.sig.m1)}">${SIGTXT(a.sig.m1)}</b></span><span><small>Alinhamento</small><b>${esc(a.align.label)}</b></span><span><small>Condição</small><b>${esc(a.sc.text)}</b></span></div><p class="mt-txt">${esc(diagnosis(a))}</p>`; // prettier-ignore
    return `<section class="card cv-card${rx ? " rx-card" : ""}"><div class="cv-head"><button type="button" class="cv-sym" data-sym="${esc(sym)}">${esc(sym)}</button>${nameTip(row.name)}<span class="cv-px">US$ ${pxS(a.px)}${lp?.ses && lp.ses !== "reg" ? ` <small>${SES[lp.ses] ?? ""}</small>` : ""}</span><span class="cv-day ${day > 0 ? "up" : day < 0 ? "dn" : ""}">${pctS(day)}</span><small class="muted">atualizado ${upd} NY</small></div>${rx ? `${rxPanel(a, rsiMap(fr[rx.tf], reads[rx.tf]?.unit ?? null), rx.tf)}${rxBlock(fr, reads, rx.tf, sym)}<details class="mt-more" data-k="${a.sym}|rxd"${openSet.has(`${a.sym}|rxd`) ? " open" : ""}><summary>Leitura completa (texto e métricas)</summary>${summaryLine(a)}${diagA}${stripHtml(a)}</details>` : `${summaryLine(a)}${diagA}${stripHtml(a)}`}<div class="cv-grid">${cells}</div>
<details class="mt-more" data-k="${a.sym}|map"${openSet.has(`${a.sym}|map`) ? " open" : ""}><summary>Mapa de preços</summary>${mapHtml(a)}</details>
<details class="mt-more" data-k="${a.sym}|scen"${openSet.has(`${a.sym}|scen`) ? " open" : ""}><summary>Cenários e qualidade do setup</summary>${scenHtml(a)}</details>
<details class="mt-more" data-k="${a.sym}|risk"${openSet.has(`${a.sym}|risk`) ? " open" : ""}><summary>Alertas, riscos e subjacente</summary>${riskHtml(a)}</details>
<details class="mt-more" data-k="${a.sym}|sim"${openSet.has(`${a.sym}|sim`) ? " open" : ""}><summary>Simulador de risco e retorno</summary>${simHtml(a)}</details></section>`; // prettier-ignore
  });
  // resumo dos padrões TA-Lib da carteira: ativo × tempo, só onde há padrão na última vela fechada
  const pat = list.flatMap(({ row, reads }) =>
    [DAY_FRAME, ...ORD_FR].flatMap((f) => {
      const r = reads[f.id];
      return r?.ok && r.cdl?.length
        ? [{ sym: row.sym, f: f.label, p: r.cdl[0], more: r.cdl.length - 1 }]
        : [];
    }),
  );
  const patHtml = pat.length
    ? `<ul class="cv-pats">${pat.map((x) => `<li><b>${esc(x.sym)}</b> <small>${esc(x.f)}</small> <span class="${x.p.dir > 0 ? "up" : x.p.dir < 0 ? "dn" : ""}">${tt(esc(x.p.name), `${patternTip(x.p.name) ?? ""}\n${x.p.ta} · ${x.p.ctx}`)} ${x.p.dir > 0 ? "▲" : x.p.dir < 0 ? "▼" : "◆"}</span>${x.more ? ` <small class="muted">+${x.more}</small>` : ""}</li>`).join("")}</ul>` // prettier-ignore
    : `<p class="muted small">Nenhum padrão da TA-Lib nas últimas velas fechadas.</p>`;
  const sesTxt = ses === "open" ? "pregão" : ses === "pre" ? "pré-mercado (menor liquidez)" : ses === "post" ? "pós-mercado" : "mercado fechado (última leitura)"; // prettier-ignore
  const loading =
    c1.loading || m5.loading || day1.loading
      ? ` · <span class="muted">carregando velas…</span>`
      : "";
  const sortSel = `<label class="mt-sort">Ordenar <select data-cvsort><option value="value"${sort === "value" ? " selected" : ""}>tamanho da posição</option><option value="score"${sort === "score" ? " selected" : ""}>|score|</option><option value="align"${sort === "align" ? " selected" : ""}>alinhamento</option><option value="quality"${sort === "quality" ? " selected" : ""}>qualidade</option></select></label>`; // prettier-ignore
  if (rx) return rxTop(rows.length, sesTxt, loading, sortSel) + cards.join("");
  return `<section class="card cv-top"><h2>Velas da carteira · múltiplos tempos ${it(HELP)}</h2><p class="muted" data-keep>${rows.length} posições · ${sesTxt}${loading} · Diário + 60 → 30 → 5 → 1 min; classe só com vela fechada; diário fora do score.</p>${sortSel}<details class="mt-more" data-k="top|pat"${openSet.has("top|pat") ? "" : " open"}><summary>Padrões de vela agora (${pat.length})</summary>${patHtml}</details><details class="mt-more" data-k="top|w"${openSet.has("top|w") ? " open" : ""}><summary>Pesos do score</summary>${weightsHtml()}</details><p class="cv-seal" data-keep>Regras registradas em 14/12/2026, sem backtest: modo sombra. Score mede direção, não chance de acerto. Material educativo, não é recomendação.</p></section>${cards.join("")}`; // prettier-ignore
}

// ---------- Raio X (15/12/2026, pedido do usuário: ativos escolhidos à mão, velas + curva do IFR mapeada) ----------

const rxPrefs = () => {
  const r = state.prefs.raiox ?? {};
  return { syms: Array.isArray(r.syms) ? [...r.syms] : [], tf: RX_TF.some((x) => x.id === r.tf) ? r.tf : "m5" }; // prettier-ignore
};

/** Lista nova: soma os tickers digitados (vários de uma vez, mesmo leitor da Watchlist), sem repetir, até RX_MAX. */
export function addSyms(list, text) {
  const add = parseWatchlist(text)
    .items.map((x) => x.sym)
    .filter((s) => offshore(s));
  return [...new Set([...list, ...add])].slice(0, RX_MAX);
}

// zoom/arrasto do gráfico do Raio X por ativo+tempo (só na memória do aparelho); último desenho para refazer só o gráfico
const rxView = new Map();
const rxLast = new Map();
function rxRedraw(key) {
  const a = rxLast.get(key);
  const el = [...document.querySelectorAll(".rx-ch[data-rxk]")].find((x) => x.dataset.rxk === key);
  if (!a || !el) return;
  const v = rxView.get(key) ?? {};
  el.outerHTML = rxChartHtml(a.cd, a.m, { ...a.o, n: v.n, off: v.off });
}
function rxSet(key, n, off) {
  const a = rxLast.get(key);
  if (!a) return;
  const sp = rxSpan(a.cd.t.length, n, off);
  rxView.set(key, { n: sp.n, off: sp.off });
  rxRedraw(key);
}

function rxBlock(fr, reads, tf, sym) {
  const cd = fr[tf];
  const m = rsiMap(cd, reads[tf]?.unit ?? null);
  const fmtT = tf === "d1" ? ddmm : hhmm;
  const tabs = RX_TF.map((x) => `<button type="button" class="chip${x.id === tf ? " on" : ""}" data-rxtf="${x.id}" aria-pressed="${x.id === tf}">${x.label}</button>`).join(""); // prettier-ignore
  const lines = rsiMapLines(m, cd, fmtT);
  const list = lines.length ? `<ul class="rx-map">${lines.map((l) => `<li class="${l.tone}">${esc(l.text)}</li>`).join("")}</ul>` : ""; // prettier-ignore
  const key = `${sym}|${tf}`;
  const v = rxView.get(key) ?? {};
  const o = { key, fmt: pxS, hhmm: fmtT };
  if (cd?.t?.length) rxLast.set(key, { cd, m, o });
  const full = `<button type="button" class="chip rx-full" data-sym="${esc(sym)}" data-rxfull title="Abre o gráfico completo do ativo em velas (zoom, janelas 1D a 5A, MMs, Bollinger, IFR e ferramentas de desenho)">⤢ Gráfico completo</button>`; // prettier-ignore
  return `<div class="rx-box"><div class="rx-tfs" role="group" aria-label="Tempo do gráfico">${tabs}${full}</div>${rxChartHtml(cd, m, { ...o, n: v.n, off: v.off })}<details class="mt-more" data-k="${sym}|rxmap"${openSet.has(`${sym}|rxmap`) ? " open" : ""}><summary>Eventos do IFR e legenda</summary>${list}<p class="rx-leg muted small" data-keep>${term("IFR", "IFR 14")} · ${term("Divergência", "divergência")} · ${term("Failure swing", "FS")} · ${term("Cardwell", "faixas")} · ▲ saiu da sobrevenda · ▼ saiu da sobrecompra · ↑↓ cruzou 50 · ★ recuo na faixa de alta virou para cima · FS failure swing · linha = divergência · tracejado = vela aberta</p></details></div>`; // prettier-ignore
}

const TF_TXT = { m1: "1 min", m5: "5 min", m30: "30 min", m60: "60 min", d1: "diário" };
const ARROW = (v) => (v == null ? "–" : v > 0 ? "▲" : v < 0 ? "▼" : "◆");

/**
 * Painel de decisão do Raio X (16/12/2026, pedido do usuário): veredito em 1 palavra, os 4 tempos em setas, régua do
 * IFR e régua de preço com os gatilhos. Só reorganiza o que o motor já mede (descrição, não sinal).
 */
function rxPanel(a, m, tf) {
  const v = rxVerdict(a.score, a.align.level);
  const zt = (r) => (!Number.isFinite(r) ? "flat" : r <= 30 ? "up" : r >= 70 ? "dn" : "flat"); // cor = área do gráfico do IFR
  const TFK = [
    ["m60", "60m", "Estrutura"],
    ["m30", "30m", "Viés"],
    ["m5", "5m", "Setup"],
    ["m1", "1m", "Gatilho"],
  ];
  const tfs = TFK.map(([k, l, t]) => {
    const r = a.rsis?.[k]?.v;
    const rv = Number.isFinite(r) ? ` <em class="${zt(r)}">(${Math.round(r)})</em>` : "";
    return `<span class="rxp-tf ${toneV(a.sig[k])}"><small>${tt(`${l}${rv}`, `${TERM_TIP[t]}\nAgora: ${SIGTXT(a.sig[k])}${Number.isFinite(r) ? `, IFR ${Math.round(r)}` : ""}.\n${TERM_TIP["IFR zonas"]}`)}</small><b>${ARROW(a.sig[k])}</b></span>`; // prettier-ignore
  }).join("");
  // régua do IFR 0–100 com zonas 30/50/70 e o valor de agora
  const r = Number.isFinite(m?.v) ? Math.max(0, Math.min(100, m.v)) : null;
  const rTone = zt(r);
  const slope = m?.slope > 0 ? "subindo" : m?.slope < 0 ? "caindo" : "parado";
  const rsiBar = `<div class="rxp-row"><span class="rxp-k">${term("IFR", `IFR ${esc(TF_TXT[tf] ?? "")}`)}</span><div class="rxp-rsi" role="img" aria-label="IFR ${r == null ? "sem leitura" : Math.round(r)}"><i class="z1"></i><i class="z2"></i><i class="z3"></i>${r == null ? "" : `<b class="${rTone}" style="left:${r}%">${Math.round(r)}</b>`}</div><span class="rxp-v">${r == null ? "–" : `${slope}${m?.band?.id === "bull" ? ` · ${term("Cardwell", "faixa de alta")}` : m?.band?.id === "bear" ? ` · ${term("Cardwell", "faixa de baixa")}` : ""}`}</span></div>`; // prettier-ignore
  // régua de preço: gatilho de venda, VWAP, preço, gatilho de compra
  const lv = rxLadder([
    { v: a.scen.sell.confirm, k: "sell", tip: TERM_TIP["Gatilho venda"] },
    { v: a.vwap?.w, k: "vwap", tip: TERM_TIP.VWAP },
    { v: a.px, k: "px", tip: "Preço de agora." },
    { v: a.scen.buy.confirm, k: "buy", tip: TERM_TIP["Gatilho compra"] },
  ]);
  const lab = { sell: "▼ venda", vwap: "VWAP", px: "agora", buy: "▲ compra" };
  const ladder = lv.length ? `<div class="rxp-row"><span class="rxp-k">Preço</span><div class="rxp-lad">${lv.map((l, i) => `<span class="rxp-m ${l.k}${i % 2 ? " lo" : ""}"><i></i><small>${tt(`${lab[l.k]}<br>${pxS(l.v)}`, l.tip)}</small></span>`.replace('<span class="rxp-m', `<span style="left:${l.x}%" class="rxp-m`)).join("")}</div></div>` : ""; // prettier-ignore
  const q = Math.max(a.qB.total, a.qS.total);
  const pills = [
    a.rvol != null ? tt(`Volume ${num(a.rvol, 1)}x`, TERM_TIP.RVOL) : null,
    a.volRegime ? tt(`Volatilidade ${esc(a.volRegime)}`, TERM_TIP.Volatilidade) : null,
    tt(`Qualidade ${q}/100`, TERM_TIP.Qualidade),
  ].filter(Boolean).map((x) => `<span class="rxp-pill">${x}</span>`).join(""); // prettier-ignore
  return `<div class="rxp ${v.tone}" data-keep><div class="rxp-v1"><b>${tt(esc(v.word), TERM_TIP.Veredito)}</b>${v.sub ? `<small>${esc(v.sub)}</small>` : ""}<span class="rxp-sc">${tt(`score ${a.score > 0 ? "+" : ""}${num(a.score, 0)}`, TERM_TIP.Score)}</span></div><div class="rxp-tfs">${tfs}</div>${rsiBar}${ladder}<div class="rxp-pills">${pills}</div></div>`; // prettier-ignore
}

const RX_HELP =
  "Raio X: os ativos que você escolhe para acompanhar no dia. Em cada um, o gráfico de velas do tempo escolhido (1, 5, 30 ou 60 min, últimas 60 velas, com pré e pós) e embaixo a curva do IFR 14 mapeada: zonas de sobrecompra (≥ 70) e sobrevenda (≤ 30), linha do 50, cruzamentos, saída das zonas, faixa de alta/baixa de Cardwell (alta = IFR entre 40 e 80, recuos param em 40–50), divergências preço × IFR e failure swings de Wilder. IFR só com vela fechada; a vela aberta aparece tracejada. Abaixo do gráfico, a mesma leitura de múltiplos tempos da aba Velas. Descrição, não sinal: nenhum desses eventos foi aprovado como previsão nos estudos do app. Material educativo, não é recomendação.";

function rxTop(count, sesTxt, loading, sortSel) {
  const rx = rxPrefs();
  const chips = rx.syms.map((s) => `<span class="rx-chip">${esc(s)}<button type="button" data-rxdel="${esc(s)}" aria-label="Tirar ${esc(s)}">×</button></span>`).join(""); // prettier-ignore
  const full = rx.syms.length >= RX_MAX;
  const form = `<form class="rx-add" data-rxadd><input name="syms" type="text" autocomplete="off" autocapitalize="characters" placeholder="${full ? `Lista cheia (${RX_MAX})` : "Tickers: NVDA, SOXL, TQQQ…"}" aria-label="Adicionar ativos ao Raio X"${full ? " disabled" : ""}><button type="submit" class="btn"${full ? " disabled" : ""}>Adicionar</button></form>`; // prettier-ignore
  const sort = sortSel.replace(">tamanho da posição<", ">ordem da lista<");
  const info = count ? `<p class="muted" data-keep>${count} ativo${count > 1 ? "s" : ""} · ${sesTxt}${loading}</p>${sort}` : `<p class="muted">Adicione os ativos que quer acompanhar hoje (ações e ETFs dos EUA).</p>`; // prettier-ignore
  return `<section class="card cv-top rx-top"><h2>Raio X · velas + IFR ${it(RX_HELP)}</h2>${form}${chips ? `<div class="rx-chips">${chips}</div>` : ""}${info}<p class="cv-seal" data-keep>Descrição, não sinal: eventos do IFR não aprovados como previsão. Material educativo, não é recomendação.</p></section>`; // prettier-ignore
}

/** Tela da aba Raio X. */
export function viewRaioX(now = Date.now()) {
  bindOnce();
  const rx = rxPrefs();
  const held = new Map((state.valuation?.rows ?? []).map((r) => [r.sym, r]));
  const rows = rx.syms.map((sym) => {
    const h = held.get(sym);
    return { sym, name: h?.name ?? hubQuote(sym)?.n ?? null };
  });
  if (!rows.length) return rxTop(0, "", "", "");
  return board(rows, now, rx);
}
