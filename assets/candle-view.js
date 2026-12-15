// Aba Carteira › Decisão (id "candles"; 14/12/2026, pedido do usuário: "mesclar o IFR com a análise de velas"): no topo
// uma decisão por posição (Vender/Reduzir/Manter/Comprar mais, assets/pos-decide.js) que junta o IFR (rsi-view.js
// ifrPosition, mesma conta da aba IFR) e as velas de 1, 5, 30 e 60 min (candle-read.js + mtfa.js), recolhidas abaixo.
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
import { quotePx } from "./rsi-live.js";
import { fetchQuotes, hubQuote, liveQuote } from "./quote-hub.js";
import { nyClock, usSession } from "./sessions.js";
import { hooks, savePrefs, state } from "./state.js";
import { ifrPosition } from "./rsi-view.js";
import { suggestStop } from "./ifr-stop.js";
import { POS_KEYS, posDecide, steadyPos } from "./pos-decide.js";
import { exitCost } from "./broker-costs.js";
import { loadAlloc } from "./alloc-view.js";
import { pnlHead } from "./pnl-view.js";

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
  `<span class="mt-chip ${tone}"${tip ? ` title="${esc(tip)}"` : ""}><small>${esc(lbl)}</small><b>${ICON[tone] ?? ""} ${val}</b></span>`; // prettier-ignore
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
  return `<p class="mt-ultra" data-keep><b>Estrutura</b> ${esc(st)} · <b>Direção</b> ${esc(BAND_TXT[a.band].toLowerCase())} · <b>Setup</b> ${esc(setup)} · <b>Gatilho</b> ${trig} · <b>Score</b> ${a.score > 0 ? "+" : ""}${num(a.score, 0)}/100 · <b>Qualidade</b> ${q}/100${next ? ` · <b>Próximo</b> ${next}` : ""}</p>`; // prettier-ignore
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
  const vr = r.volRel != null ? ` · RVOL vela ${num(r.volRel, 1)}x` : "";
  const lvTxt = lv ? `<p class="mt-lv"><span class="up">compra &gt; ${pxS(lv.r)}</span> · <span class="dn">venda &lt; ${pxS(lv.s)}</span></p>` : ""; // prettier-ignore
  return `<div class="${cls}">${head}${miniSvg(cd)}<p class="cv-ctl ${toneOf(r.ctl)}">${SIGTXT(a.sig[f.id])} · ${CONTROL[r.ctl]}</p><p class="cv-txt">${esc(r.text)} · ${STRUCT[r.struct]}${vr}</p>${cdlLine(r)}${rsiLine(a.rsis[f.id])}${lvTxt}${now}</div>`; // prettier-ignore
}

/** Padrões TA-Lib da última vela fechada (ex. "Martelo ▲ após queda · Harami cruz ▲"). */
function cdlLine(r) {
  if (!r?.cdl?.length) return `<p class="cv-cdl muted small" title="Nenhum dos 32 padrões da TA-Lib termina nesta vela fechada">Padrão: nenhum</p>`; // prettier-ignore
  const one = (p) => {
    const arrow = p.dir > 0 ? "▲" : p.dir < 0 ? "▼" : "◆";
    const tone = p.dir > 0 ? "up" : p.dir < 0 ? "dn" : "";
    const tip = `${p.ta}${p.strict === 80 ? " (versão menos estrita: uma ponta igual)" : ""} · ${p.ctx}`;
    return `<span class="${tone}" title="${esc(tip)}">${esc(p.name)} ${arrow}</span>`;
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

// ---------- Decisão por posição = IFR + velas (14/12/2026, pedido do usuário; regras em assets/pos-decide.js) ----------

/** Limite de perda do principal da posição (mesma conta da escada de stops, alloc-engine: base × (1 − L) + custo). */
function lossStopOf(row) {
  const store = loadAlloc();
  const st = store[`a.${row.sym}`] ?? {};
  const L = st.lossMax > 0 ? st.lossMax : (store.cfg?.params?.lossMax ?? 0.15);
  const base = st.rescue?.base > 0 ? st.rescue.base : row.avg;
  const q = Math.floor((row.qty ?? 0) + 1e-9);
  if (!(base > 0) || !(q > 0) || !(L > 0)) return null;
  const p = base * (1 - L);
  return p + exitCost(q, p).total / q;
}

/** Decisão de uma posição (com histerese de 2 velas de 5 min fechadas, memória do aparelho por ativo). */
function decideRow(row, a, ifr, pnlStop) {
  const read = ifr.read;
  const dayStop = read?.ok
    ? suggestStop({ high: ifr.hi, atr: read.ctx?.atr, read, st: ifr.st })
    : null;
  const d = posDecide({ ifr, tr: ifr.tr, band: ifr.band, live: ifr.live, sig: a.sig, vwap: a.vwap, rsi5: read?.values?.m5?.v ?? null, atr: a.atr, px: a.px, close: read?.ok ? read.price : null, lossStop: lossStopOf(row), dayStop, pnlStop }); // prettier-ignore
  const mem = (state.posMem ??= {});
  const r = steadyPos(mem[row.sym], d, read?.bar ?? null, Date.now());
  mem[row.sym] = r.mem;
  return { ...r.show, pending: r.pending, dayStop, ifr };
}

const DIR_ICON = (v) => (v == null ? "·" : v > 0 ? "▲" : v < 0 ? "▼" : "◆");
const DIR_TONE = (v) => (v == null ? "na" : v > 0 ? "up" : v < 0 ? "dn" : "flat");
const TAG = (src) => `<span class="pd-src ${src === "IFR" ? "ifr" : src === "Velas" ? "vel" : "pre"}">${esc(src)}</span>`; // prettier-ignore
const VERDICT_TIP = {
  sell: "Vender = zerar a posição (BTG não permite venda a descoberto). Risco ou tendência e momento contra.",
  trim: "Reduzir = vender parte (1/3 a 1/2) ou subir o stop.",
  add: "Comprar mais = tendência e momento a favor, IFR sem mandar proteger, nota de entrada ≥ 55, sem esticar.",
  hold: "Manter = nada a fazer agora além de manter o stop.",
  none: "Sem leitura: faltam barras ou os dados estão atrasados.",
};

function trendTile(d) {
  const t = d.trend;
  const txt =
    t.dir == null ? "Sem leitura" : t.dir > 0 ? "Alta" : t.dir < 0 ? "Baixa" : "Indefinida";
  const sub = t.dir == null ? `${t.of}/3 fontes com leitura` : `${t.agree} de ${t.of} concordam`;
  const tip = t.votes.map((v) => `${v.src} · ${v.k}: ${v.txt}`).join("\n");
  return `<div class="pd-tile ${DIR_TONE(t.dir)}" title="${esc(tip)}"><small>Tendência · horas</small><b>${DIR_ICON(t.dir)} ${txt}</b><span>${esc(sub)}</span></div>`; // prettier-ignore
}

function nowTile(d) {
  const n = d.now;
  const txt =
    n.dir == null ? "Sem leitura" : n.dir > 0 ? "A favor" : n.dir < 0 ? "Contra" : "Neutro";
  const sub = n.falling ? "preço caindo agora" : n.dir > 0 && n.stretch.length ? `esticado: ${n.stretch[0]}` : (n.why[0]?.txt ?? ""); // prettier-ignore
  const tip = n.why.map((w) => `${w.src} · ${w.txt}`).concat(n.stretch.map((x) => `Esticado · ${x}`)).join("\n"); // prettier-ignore
  return `<div class="pd-tile ${DIR_TONE(n.dir)}" title="${esc(tip)}"><small>Agora · 5 min</small><b>${DIR_ICON(n.dir)} ${txt}</b><span>${esc(sub)}</span></div>`; // prettier-ignore
}

function riskTile(d) {
  const r = d.risk;
  const st = d.dayStop?.stop;
  if (r) return `<div class="pd-tile ${r.urgent ? "dn" : "wait"}" title="${esc(`${r.txt}. ${r.act}.`)}"><small>Risco</small><b>⚠ ${r.code === "R4" ? "Pare por hoje" : r.code === "R3" ? "Queda forte" : "Limite de perda"}</b><span>${esc(r.act)}</span></div>`; // prettier-ignore
  if (d.key === "none") return `<div class="pd-tile na"><small>Risco</small><b>· Sem leitura</b><span>aguardando as barras</span></div>`; // prettier-ignore
  const tip = d.dayStop ? `Stop do dia = máxima da sessão − ${d.dayStop.k} ATR de 5 min (${d.dayStop.why}). Stop de day trade: abaixo dele só trava compra.` : "Sem ATR/máxima ainda"; // prettier-ignore
  const sub = d.under
    ? `abaixo do stop do dia ${pxS(st)}: não aumente`
    : st
      ? `stop do dia ${pxS(st)}`
      : "stop do dia –";
  return `<div class="pd-tile flat" title="${esc(tip)}"><small>Risco</small><b>✓ Sem alerta</b><span>${esc(sub)}</span></div>`; // prettier-ignore
}

function whyHtml(d) {
  const vt = (v) => (v == null ? "" : ` <b class="${DIR_TONE(v)}">${DIR_ICON(v)}</b>`);
  const li = d.why.map((w) => `<li>${TAG(w.src)} ${esc(w.txt)}${vt(w.v)}</li>`).join("");
  const r = d.risk ? `<li>${TAG("Risco")} ${esc(d.risk.txt)}</li>` : "";
  const b = d.blocked ? `<li>${TAG("Trava")} ${esc(d.blocked)}</li>` : "";
  return `<ul class="pd-why">${r}${li}${b}</ul>`; // prettier-ignore
}

function verdictHtml(d) {
  const pend = d.pending ? ` <small class="pd-pend" title="A decisão nova precisa de 2 velas de 5 min fechadas seguidas">→ ${esc(d.pending)}?</small>` : ""; // prettier-ignore
  return `<div class="pd-verdict ${d.tone}"><span class="pd-pill ${d.tone}" title="${esc(VERDICT_TIP[d.key])}">${esc(d.label)}</span>${pend}<p>${esc(d.plan)}</p></div><div class="pd-tiles">${trendTile(d)}${nowTile(d)}${riskTile(d)}</div>`; // prettier-ignore
}

/** Painel do topo: uma linha por posição, a mais urgente primeiro. */
function boardHtml(list) {
  const rows = list.map(({ row, d, a }) => `<tr><td><button type="button" class="pd-jump" data-cvjump="${esc(row.sym)}" title="Ir ao cartão de ${esc(row.sym)}">${esc(row.sym)}</button></td><td><span class="pd-pill ${d.tone}">${esc(d.label)}</span>${d.pending ? ' <small class="pd-pend">⋯</small>' : ""}</td><td class="${DIR_TONE(d.trend.dir)}">${DIR_ICON(d.trend.dir)}</td><td class="${DIR_TONE(d.now.dir)}">${DIR_ICON(d.now.dir)}</td><td>${d.risk ? `<span class="${d.risk.urgent ? "dn" : "wait"}" title="${esc(d.risk.txt)}">⚠</span>` : d.dayStop && !d.under ? pxS(d.dayStop.stop) : `<span class="muted" title="Preço abaixo do stop do dia: só trava compra">–</span>`}</td><td class="num ${row.dayPLPct > 0 ? "up" : row.dayPLPct < 0 ? "dn" : ""}">${pctS(row.dayPLPct)}</td><td class="num">${pxS(a.px)}</td></tr>`).join(""); // prettier-ignore
  return `<table class="pd-board nostk"><thead><tr><th>Ativo</th><th>Decisão</th><th title="Tendência das próximas horas">Tend.</th><th title="Momento da vela de 5 min">Agora</th><th title="Stop do dia abaixo do preço (– = preço já abaixo dele; ⚠ = limite de perda, queda forte ou pare por hoje)">Stop</th><th class="num">Dia</th><th class="num">Preço</th></tr></thead><tbody>${rows}</tbody></table>`; // prettier-ignore
}

const DEC_HELP =
  "Uma decisão por posição juntando o IFR e as velas. TENDÊNCIA (horas) = 3 votos: faixa do IFR 15 min, velas de 60 e 30 min e tendência curta de 3 h; vale com 2 a favor e nenhum contra. AGORA (minutos) = vela de 5 min fechada, IFR 5 min virando (recuo na alta / repique na baixa) e preço caindo. RISCO vem primeiro: limite de perda do principal → Vender; queda forte → Reduzir; vela de 5 min fechada abaixo do stop do dia ou limite de perda do dia → não comprar mais. Matriz: alta + a favor = Comprar mais (só com o IFR dizendo comprar ou manter, nota ≥ 55 e sem esticar); alta + contra = Manter (recuo); sem tendência = Manter; IFR pedindo proteção sem alta = Reduzir; baixa = Reduzir; baixa nas 3 fontes + contra = Vender. A decisão só troca com 2 velas de 5 min fechadas seguidas (risco troca na hora). Regras registradas em 14/12/2026, sem backtest: os estudos do app não acharam vantagem nos sinais do IFR nem nos padrões de vela; a decisão organiza disciplina, não promete acerto. Material educativo, não é recomendação. O app não envia ordens.";

/** Leva ao cartão do ativo; reaplica depois do redesenho (a tela é refeita a cada pacote de preço). */
function jumpTo(sym) {
  const go = () => {
    const el = document.getElementById(`cv-${sym}`);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: "instant" }); // prettier-ignore
  };
  go();
  for (const ms of [120, 400]) setTimeout(go, ms);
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
      // todos fechados por padrão (14/12/2026: a decisão vem primeiro; padrões de vela recolhidos)
      if (d.open) openSet.add(d.dataset.k);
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
  document.addEventListener("click", (e) => {
    // abre/fecha gravado no CLIQUE: o "toggle" chega depois e se perde se a tela for refeita no meio (pacote de preço)
    const sm = e.target.closest?.("details.mt-more[data-k] > summary");
    if (sm) {
      const k = sm.parentElement.dataset.k;
      if (sm.parentElement.open) openSet.delete(k);
      else openSet.add(k);
    }
    const b = e.target.closest?.("[data-cvjump]");
    if (b) {
      b.blur(); // foco no botão do topo: o navegador do celular o traria de volta à vista depois do toque
      jumpTo(b.dataset.cvjump);
    }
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
    return `<section class="card"><h2>Decisão por posição</h2><p class="muted">Sem posições no exterior. Importe a carteira em Posições.</p></section>`; // prettier-ignore
  const syms = rows.map((r) => r.sym);
  const refs = [...new Set(syms.flatMap((s) => UNDERLYING[s]?.refs ?? []))];
  const c1 = seriesFor(syms, "c1");
  const m5 = seriesFor(syms, "rsix");
  const day1 = dailyFor(syms, now);
  if (typeof window !== "undefined")
    fetchQuotes([...syms, ...refs], { id: "candles", ttl: 30_000 }).then((x) => x?.fetched && rerender()).catch(() => {}); // prettier-ignore
  const quoteChg = (s) => {
    const q = hubQuote(s);
    return q?.p > 0 && q?.pc > 0 ? q.p / q.pc - 1 : null;
  };
  const nowS = Math.floor(now / 1000);
  const ses = usSession(now);
  const pnlStop = !!pnlHead(now)?.stop;
  const list = rows.map((row) => {
    const sym = row.sym;
    const lp = quotePx(liveQuote(sym, now) ?? hubQuote(sym));
    const live = lp?.at ? { p: lp.px, t: lp.at, s: lp.ses } : null;
    const fr = buildFrames({ c1: c1.series[sym], m5: m5.series[sym] ?? seriesAnywhere(sym, "rsix"), live, nowS }); // prettier-ignore
    const reads = Object.fromEntries(FRAMES.map((f) => [f.id, fr[f.id] ? readFrame(fr[f.id]) : null])); // prettier-ignore
    const px = lp?.px ?? row.price;
    const a = analyze({ sym, fr, reads, px, chg: row.dayPLPct, now, quoteChg });
    // diário: mesma leitura das velas, só descrição (fora do score, dos cenários e dos alertas)
    const q = hubQuote(sym);
    fr.d1 = dayFrame(day1.series[sym], q, q?.t ? openOf(fr.m5 ?? m5.series[sym], new Date(q.t * 1000).toLocaleDateString("en-CA", { timeZone: "America/New_York" })) : null, ses === "open", now); // prettier-ignore
    reads.d1 = fr.d1 ? readFrame(fr.d1) : null;
    a.sig.d1 = signalOf(reads.d1);
    a.rsis.d1 = fr.d1 ? rsiRead(fr.d1, reads.d1?.unit) : null;
    a.d1done = day1.done;
    const ifr = ifrPosition(sym, m5.series[sym] ?? seriesAnywhere(sym, "rsix"), seriesAnywhere(sym, "m1") ?? c1.series[sym], now); // prettier-ignore
    const d = decideRow(row, a, ifr, pnlStop);
    return { row, lp, fr, reads, a, d };
  });
  const sort = state.prefs.cvSort ?? "decision";
  const key = { decision: (x) => x.d.rank * 1e12 - (x.row.value ?? 0), score: (x) => -Math.abs(x.a.score), align: (x) => -(x.a.align.pct ?? -1), quality: (x) => -Math.max(x.a.qB.total, x.a.qS.total) }[sort]; // prettier-ignore
  if (key) list.sort((x, y) => key(x) - key(y));
  const cards = list.map(({ row, lp, fr, reads, a, d }) => {
    const sym = row.sym;
    const day = row.dayPLPct;
    const cells = [DAY_FRAME, ...ORD_FR].map((f) => frameCell(f, fr[f.id], reads[f.id], a.px, a)).join(""); // prettier-ignore
    const upd = lp?.at ? hhmm(lp.at) : "–";
    const diagA = `<div class="mt-diag"><span><small>Tendência estrutural</small><b class="${toneV(a.sig.m60)}">${SIGTXT(a.sig.m60)}</b></span><span><small>Viés operacional</small><b class="${toneV(a.score)}">${esc(BAND_TXT[a.band])}</b></span><span><small>Momentum imediato</small><b class="${toneV(a.sig.m1)}">${SIGTXT(a.sig.m1)}</b></span><span><small>Alinhamento</small><b>${esc(a.align.label)}</b></span><span><small>Condição</small><b>${esc(a.sc.text)}</b></span></div><p class="mt-txt">${esc(diagnosis(a))}</p>`; // prettier-ignore
    const ifrTxt = d.ifr?.todo?.label ? `<p class="pd-ifr muted small" data-keep>${TAG("IFR")} ${esc(d.ifr.todo.label)}${Number.isFinite(d.ifr.rank?.score) ? ` · nota ${Math.round(d.ifr.rank.score)}` : ""}${d.ifr.band?.label ? ` · ${esc(d.ifr.band.label)}` : ""} ${TAG("Velas")} ${esc(BAND_TXT[a.band])} · score ${a.score > 0 ? "+" : ""}${num(a.score, 0)}</p>` : ""; // prettier-ignore
    return `<section class="card cv-card pd-card" id="cv-${esc(sym)}"><div class="cv-head"><button type="button" class="cv-sym" data-sym="${esc(sym)}">${esc(sym)}</button>${nameTip(row.name)}<span class="cv-px">US$ ${pxS(a.px)}${lp?.ses && lp.ses !== "reg" ? ` <small>${SES[lp.ses] ?? ""}</small>` : ""}</span><span class="cv-day ${day > 0 ? "up" : day < 0 ? "dn" : ""}">${pctS(day)}</span><small class="muted">atualizado ${upd} NY</small></div>${verdictHtml(d)}${ifrTxt}
<details class="mt-more" data-k="${a.sym}|why"${openSet.has(`${a.sym}|why`) ? " open" : ""}><summary>Por que (IFR + velas)</summary>${whyHtml(d)}</details>
<details class="mt-more" data-k="${a.sym}|mtfa"${openSet.has(`${a.sym}|mtfa`) ? " open" : ""}><summary>Velas em 5 tempos (diário · 60 · 30 · 5 · 1 min)</summary>${summaryLine(a)}${diagA}${stripHtml(a)}<div class="cv-grid">${cells}</div></details>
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
    ? `<ul class="cv-pats">${pat.map((x) => `<li><b>${esc(x.sym)}</b> <small>${esc(x.f)}</small> <span class="${x.p.dir > 0 ? "up" : x.p.dir < 0 ? "dn" : ""}" title="${esc(x.p.ta)} · ${esc(x.p.ctx)}">${esc(x.p.name)} ${x.p.dir > 0 ? "▲" : x.p.dir < 0 ? "▼" : "◆"}</span>${x.more ? ` <small class="muted">+${x.more}</small>` : ""}</li>`).join("")}</ul>` // prettier-ignore
    : `<p class="muted small">Nenhum padrão da TA-Lib nas últimas velas fechadas.</p>`;
  const sesTxt = ses === "open" ? "pregão" : ses === "pre" ? "pré-mercado (menor liquidez)" : ses === "post" ? "pós-mercado" : "mercado fechado (última leitura)"; // prettier-ignore
  const loading = c1.loading || m5.loading || day1.loading ? ` · <span class="muted">carregando velas…</span>` : ""; // prettier-ignore
  const sortSel = `<label class="mt-sort">Ordenar <select data-cvsort><option value="decision"${sort === "decision" ? " selected" : ""}>urgência da decisão</option><option value="value"${sort === "value" ? " selected" : ""}>tamanho da posição</option><option value="score"${sort === "score" ? " selected" : ""}>|score|</option><option value="align"${sort === "align" ? " selected" : ""}>alinhamento</option><option value="quality"${sort === "quality" ? " selected" : ""}>qualidade</option></select></label>`; // prettier-ignore
  const counts = Object.keys(POS_KEYS).map((k) => [k, list.filter((x) => x.d.key === k).length]).filter(([, n]) => n); // prettier-ignore
  const sumTxt = counts.map(([k, n]) => `<span class="pd-pill ${POS_KEYS[k].tone}">${n} ${esc(POS_KEYS[k].label)}</span>`).join(" "); // prettier-ignore
  return `<section class="card cv-top pd-top"><h2>Decisão por posição · IFR + velas ${it(DEC_HELP)}</h2><p class="muted" data-keep>${rows.length} posições · ${sesTxt}${loading} · ${sumTxt}</p>${boardHtml(list)}<div class="pd-tools">${sortSel}<details class="mt-more" data-k="top|pat"${openSet.has("top|pat") ? " open" : ""}><summary>Padrões de vela agora (${pat.length})</summary>${patHtml}</details><details class="mt-more" data-k="top|w"${openSet.has("top|w") ? " open" : ""}><summary>Pesos do score das velas ${it(HELP)}</summary>${weightsHtml()}</details></div><p class="cv-seal" data-keep>Regras registradas em 14/12/2026, sem backtest: modo sombra. Organiza a disciplina (risco primeiro), não promete acerto. O app não envia ordens. Material educativo, não é recomendação.</p></section>${cards.join("")}`; // prettier-ignore
}
