// Radar de virada na tela: cartão na Início (logo abaixo do pêndulo), faixa de alerta no topo de todas as abas e
// selo no pêndulo flutuante. A conta é a de assets/regime-reversal.js (a mesma do push), com as barras de 5 min da
// central (mesma URL do pêndulo e do histórico) completadas com o preço ao vivo.
import { decSep, esc } from "./format.js";
import { hooks, store } from "./state.js";
import { barsKey, useBars } from "./bars-hub.js";
import { REGIME_SYMS } from "./regime-history.js";
import { REV, fastText, hm, regimeReversal, reversalText } from "./regime-reversal.js";
import { reversalLine, reversalRisk } from "./reversal-risk.js";
import { nextHour } from "./pend-forecast.js";
import { tapeRead } from "./ext-tape.js";
import { fetchJSON } from "./net.js";
import { nyClock, usSession } from "./sessions.js";
import { it } from "./info-tips.js";

let memo = { bars: null, quotes: null, flow: null, min: null, val: null, at: 0 };
/** Só o preço ao vivo mudou: refaz o radar no máximo a cada QUOTE_GAP (o radar lê barras de 5 min; refazer a cada
 * pacote de ~15 s custava ~120 ms no celular e travava a tela). */
const QUOTE_GAP = 30_000;

/** Radar de agora (memo por barras, cotações e minuto). null sem barras ou sem histórico. */
export function liveReversal(flow, quotes, nowMs = Date.now()) {
  if (!flow?.close) return null;
  const e = useBars(barsKey({ symbols: REGIME_SYMS, win: "short" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
  const bars = e?.data?.series;
  if (!bars) return null;
  const min = Math.floor(nowMs / 60000);
  const onlyPrice = memo.bars === bars && memo.min === min && nowMs - memo.at < QUOTE_GAP;
  if (
    !onlyPrice &&
    (memo.bars !== bars || memo.quotes !== quotes || memo.flow !== flow || memo.min !== min)
  ) {
    let val = null;
    try {
      val = regimeReversal({ daily: { dates: flow.dates, close: flow.close }, series: bars, quotes, nowSec: nowMs / 1000 }); // prettier-ignore
    } catch {
      val = null;
    }
    memo = { bars, quotes, flow, min, val, at: nowMs };
  }
  return memo.val;
}

/** Linha da nota nas últimas 3 h, com o extremo da perna marcado (puro). */
export function revSpark(r, w = 300, h = 56) {
  const pts = r?.pts ?? [];
  if (pts.length < 2) return "";
  const t0 = pts[0].t;
  const t1 = pts.at(-1).t;
  const ys = pts.map((p) => p.score);
  const lo = Math.min(...ys, -5);
  const hi = Math.max(...ys, 5);
  const X = (t) => ((t - t0) / Math.max(1, t1 - t0)) * (w - 8) + 4;
  const Y = (v) => h - 4 - ((v - lo) / Math.max(1, hi - lo)) * (h - 8);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)} ${Y(p.score).toFixed(1)}`).join(""); // prettier-ignore
  const zero = lo < 0 && hi > 0 ? `<line x1="0" x2="${w}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" class="rv-zero"/>` : ""; // prettier-ignore
  const ext =
    r.stage !== "none" && r.tExt
      ? `<circle cx="${X(r.tExt).toFixed(1)}" cy="${Y(r.extScore).toFixed(1)}" r="4" class="rv-ext"/>`
      : "";
  return `<svg class="rv-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Nota do pêndulo nas últimas 3 horas">${zero}<path d="${d}" class="rv-line"/>${ext}<circle cx="${X(t1).toFixed(1)}" cy="${Y(ys.at(-1)).toFixed(1)}" r="3.5" class="rv-now"/></svg>`; // prettier-ignore
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");

/** Chave da perna (o mesmo radar não volta a abrir a faixa depois de fechada). */
const fastOnly = (r) => r && r.stage !== "watch" && r.stage !== "confirmed" && fastText(r.quick);
const legKey = (r) => fastOnly(r) ? `q:${r.quick.dir}:${Math.floor(r.quick.tExt / 900)}` : `${r.stage}:${r.dir}:${Math.floor((r.stage === "failed" ? r.failed.tExt : r.tExt) / 2700)}`; // prettier-ignore
const DISMISS = "pendulo.revDismiss";

/** HTML da faixa de alerta (puro): só tendência e confirmada. */
export function revBannerHtml(r) {
  const fx = fastOnly(r);
  if (fx)
    return `<span class="rvb-ic" aria-hidden="true">⚡</span><span class="rvb-tx"><b>${esc(fx.badge)}</b> · ${esc(cap(r.session))} · voltou ${Math.max(0, r.quick.back)} pts<small>${esc(fx.act)}</small></span><button type="button" class="rvb-x" aria-label="Fechar o alerta">×</button>`; // prettier-ignore
  if (!r || (r.stage !== "watch" && r.stage !== "confirmed")) return "";
  const tx = reversalText(r);
  const conf = r.stage === "confirmed";
  return `<span class="rvb-ic" aria-hidden="true">${conf ? (r.dir > 0 ? "▲" : "▼") : "⚠"}</span><span class="rvb-tx"><b>${esc(tx.badge)}</b> · ${esc(cap(r.session))} · força ${r.strength}/100<small>${esc(tx.act)}</small></span><button type="button" class="rvb-x" aria-label="Fechar o alerta">×</button>`; // prettier-ignore
}

let bar = null;
/** Desenha a faixa no topo (todas as abas). onOpen leva à Início. */
export function paintRevBanner(r, { onOpen } = {}) {
  const html = revBannerHtml(r);
  const key = html ? legKey(r) : null;
  const closed = key && store.get(DISMISS, []).includes(key);
  if (!html || closed) {
    if (bar) bar.hidden = true;
    return;
  }
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "revBanner";
    bar.setAttribute("role", "alert");
    document.body.appendChild(bar);
    bar.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target.closest(".rvb-x")) {
        store.set(DISMISS, [...store.get(DISMISS, []), bar.dataset.key].slice(-30));
        bar.hidden = true;
      } else bar._open?.();
    });
  }
  bar._open = onOpen;
  bar.dataset.key = key;
  bar.className = `rvb ${r.stage === "confirmed" ? (r.dir > 0 ? "up" : "dn") : "warn"}`;
  if (bar.dataset.html !== html) {
    bar.innerHTML = html;
    bar.dataset.html = html;
  }
  bar.hidden = false;
}

/* ── Leitura integrada no pêndulo da Início ─────────────────────────────────────────────────────────── */

const toneOf = (r) =>
  r.stage === "confirmed" ? (r.dir > 0 ? "up" : "dn") : r.stage === "watch" ? "warn" : "mid";
const clampScore = (x) => Math.max(-100, Math.min(100, x));

/**
 * Desenho da virada sobre o pêndulo (puro), em pontos da nota: perna anterior (base → extremo) e volta
 * (extremo → agora). A trilha do radar e a agulha podem diferir alguns pontos (a agulha usa a cotação de agora
 * pela conta do pêndulo), então a perna é deslocada para terminar exatamente na agulha. null sem virada.
 */
export function revOverlay(r, shown) {
  if (!r || !Number.isFinite(shown) || !["watch", "confirmed", "failed"].includes(r.stage))
    return null;
  const leg = r.stage === "failed" ? r.failed : r;
  const off = shown - r.score;
  return {
    stage: r.stage,
    tone: toneOf(r),
    dir: leg.dir,
    base: clampScore(leg.baseScore + off),
    ext: clampScore(leg.extScore + off),
    now: shown,
    label: `${leg.dir < 0 ? "topo" : "fundo"} ${hm(leg.tExt)}`,
  };
}

/** Faixa do radar embaixo da nota do pêndulo (puro): estágio, força e o que fazer. */
export function revStripHtml(r) {
  if (!r) return "";
  const fx = fastText(r.quick);
  const quick = fx
    ? `<a class="rvs warn quick" href="#hm-rv" title="${esc(fx.body)}"><b>${esc(fx.badge)}</b><small>${esc(fx.act)} · extremo ${hm(r.quick.tExt)}</small></a>`
    : "";
  if (quick && (r.stage === "none" || r.stage === "failed")) return quick;
  const tx = reversalText(r);
  const tone = toneOf(r);
  const pct = Math.max(0, Math.min(100, r.strength));
  const meter = `<i class="rvs-m" aria-hidden="true"><i class="${tone}" style="width:${pct}%"></i><b style="left:${REV.WATCH}%"></b><b style="left:${REV.CONF}%"></b></i>`; // prettier-ignore
  if (r.stage === "none")
    return `<a class="rvs quiet" href="#hm-rv" title="Radar de virada (força ${r.strength}/100): avisa ⚠ quando o pêndulo começa a voltar de um movimento e ‼ quando a volta se confirma."><span>Radar de virada: sem sinal</span>${meter}</a>`; // prettier-ignore
  return `${quick}<a class="rvs ${tone} ${r.stage}" href="#hm-rv"><b>${esc(tx.badge)}</b>${meter}<em>${r.strength}/100</em><small>${esc(tx.act)}${r.stage === "failed" ? "" : ` · desde ${hm(r.since ?? r.t)}`}</small></a>`; // prettier-ignore
}

/** Bloco do radar no detalhe do pêndulo (puro): linha das últimas 3 h e critérios. */
export function revDetailHtml(r) {
  if (!r) return "";
  const tx = reversalText(r);
  const checks = (r.checks ?? [])
    .map(
      (c) =>
        `<li class="${c.ok ? "ok" : c.half ? "half" : "no"}"><i aria-hidden="true">${c.ok ? "✓" : c.half ? "◐" : "·"}</i>${esc(c.label)}</li>`,
    ) // prettier-ignore
    .join("");
  return `<div class="hm-dg rv-dg" id="hm-rv"><span class="hm-dgh">Radar de virada · ${esc(cap(r.session))} · força ${r.strength}/100</span>
    ${fastText(r.quick) ? `<p class="rv-body"><b>${esc(fastText(r.quick).badge)}.</b> ${esc(fastText(r.quick).body)}</p>` : ""}
    ${r.stage === "none" ? (fastText(r.quick) ? "" : `<p class="rv-body muted">Nenhuma volta em formação nas últimas 3 h.</p>`) : `<p class="rv-body">${esc(tx.body)}</p>`}
    ${r.stage === "none" && /fechad/i.test(r.session ?? "") ? "" : revSpark(r)}
    <details class="rv-why"${r.stage === "none" ? "" : " open"}><summary>Critérios (ruído: ${r.sigma.toFixed(1).replace(".", decSep())} ponto por 5 min) ${it("⚠ tendência: devolveu ≥ 25% da perna com velocidade · ‼ confirmada: ≥ 50%, médias 15/60 min cruzadas, blocos e SPY juntos. Modo sombra, sem estudo fora da amostra; não é recomendação.")}</summary><ul class="rv-checks">${checks}</ul></details>
  </div>`;
}

let nqMemo = { bars: null, min: null, r: null };
/**
 * Nasdaq no pêndulo (30/11/2026, pedido do usuário: carteira concentrada em tech): risco de reversão da tendência
 * da última hora do Nasdaq 100 (^NDX) no pregão e do futuro (NQ=F) fora dele (assets/reversal-risk.js, barras de
 * 5 min) cruzado com o radar de virada do pêndulo (`rev`). "Concordam" = radar em ⚠/‼ na mesma direção com risco ≥ médio.
 * Modo sombra: só leitura, sem aviso nem ordem (estudo da reversão reprovado; hipótese registrada em
 * docs/MOTOR-REVERSAO.md).
 */
export function nasdaqRevHtml(rev, nowMs = Date.now()) {
  // pregão aberto: o próprio Nasdaq 100 (^NDX); fora dele, o futuro do Nasdaq (NQ=F, quase 24 h). Pedido do usuário.
  const open = usSession(nowMs) === "open";
  const sym = open ? "^NDX" : "NQ=F";
  const e = useBars(barsKey({ symbol: sym, prepost: true }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
  const bars = e?.data?.bars;
  const min = Math.floor(nowMs / 60000);
  if (nqMemo.bars !== bars || nqMemo.min !== min)
    nqMemo = { bars, min, r: reversalRisk(bars, nowMs) };
  const r = nqMemo.r;
  const line = reversalLine(open ? "Nasdaq 100" : "Futuro do Nasdaq (NQ)", r);
  if (!line) return "";
  const agree = r?.dir && rev && (rev.stage === "watch" || rev.stage === "confirmed") && rev.dir === -r.dir && ["medio", "alto", "confirmado"].includes(r.level); // prettier-ignore
  const tip =
    'Modo sombra: só leitura. Reversão da tendência da última hora do Nasdaq 100 no pregão e do futuro do Nasdaq (NQ) fora dele, por 7 sinais de barras de 5 min (docs/MOTOR-REVERSAO.md); "concordam" = o radar de virada do pêndulo aponta a mesma volta.';
  return `<p class="nq-rv ${line.tone === "warn" || agree ? "wait" : ""}" title="${esc(tip)}">${esc(line.text)}${agree ? ` · <b>⚠ radar do pêndulo concorda: possível virada para ${r.dir > 0 ? "baixo" : "cima"}</b>` : ""}</p>`; // prettier-ignore
}

let fcModel = null;
let fcLoading = false;
/**
 * Próxima hora do Nasdaq 100 na Início (30/11/2026, modo sombra): direção pelo modelo enxuto quando confiante
 * (acertou ~58% fora da amostra nos 20% mais confiantes) e pelo sinal da nota no resto (~54,5%); só no pregão,
 * de 10:30 às 15:00 de NY (onde foi medido). Estudo: docs/ESTUDO-PREVISAO-60MIN.md. Não gera ordem nem aviso.
 */
export function nextHourHtml({ score, move1h, quotes, flow, nowMs = Date.now() }) {
  if (!fcModel && !fcLoading) {
    fcLoading = true;
    fetchJSON("data/pend-forecast-model.json")
      .then((m) => ((fcModel = m), hooks.render()))
      .catch(() => {})
      .finally(() => (fcLoading = false));
  }
  if (!fcModel) return "";
  const { min } = nyClock(nowMs);
  if (usSession(nowMs) !== "open" || min < 630 || min > 900) return `<p class="nq-rv">Próxima hora (Nasdaq) <span class="tt" title="Previsão só no pregão, das 10:30 às 15:00 de NY." aria-label="fora do horário">⏳</span></p>`; // prettier-ignore
  // no pregão, o próprio Nasdaq 100 (^NDX); sem ele, o QQQ (mesma variação em %)
  const nd = quotes?.["^NDX"]?.p > 0 && flow?.close?.["^NDX"] ? "^NDX" : "QQQ";
  const r = nextHour(fcModel, { score, move1h, q: quotes?.[nd], vix: quotes?.["^VIX"], vix3: quotes?.["^VIX3M"], closeQQQ: flow?.close?.[nd], closeVIX: flow?.close?.["^VIX"] }); // prettier-ignore
  if (!r?.dir) return "";
  const f = fcModel.family ?? {};
  const acc = r.strong ? f.R5?.acc : f.R1?.acc;
  const tip = `Modo sombra. Medido em 2 anos de barras de 60 min, fora da amostra: sinal da nota ${f.R1?.acc}% (alta em ${f.R1?.up}% das horas), modelo nos 20% mais confiantes ${f.R5?.acc}%. Nenhuma regra passou em todos os critérios registrados (docs/ESTUDO-PREVISAO-60MIN.md).`; // prettier-ignore
  return `<p class="nq-rv nh ${r.strong ? "wait" : ""}" title="${esc(tip)}">Próxima hora (Nasdaq): <b>${r.dir > 0 ? "▲ alta" : "▼ queda"}</b>${r.strong ? ` · sinal forte (${Math.round(r.p * 100)}% de alta)` : ""} · acertou ${String(acc).replace(".", decSep())}% no histórico</p>`; // prettier-ignore
}

const TAPE_SYMS = ["SPY", "QQQ", "IWM"];
let tape = { at: 0, data: null, busy: false };
/**
 * Fita do pré/pós (Nasdaq) embaixo do pêndulo (30/11/2026): volume consolidado de SPY/QQQ/IWM em % do volume médio
 * diário e o lado dos últimos 100 negócios pela regra do tick. Volume < 1% do normal = preço do pré/pós pouco
 * confiável (o pêndulo dessas horas lê esse preço). Só no pré e no pós; atualiza a cada 60 s.
 */
export function extTapeHtml(quotes, nowMs = Date.now()) {
  const s = usSession(nowMs);
  if (s !== "pre" && s !== "post") return "";
  if (!tape.busy && nowMs - tape.at > 60000) {
    tape.busy = true;
    fetchJSON(`api/yields?ext=${TAPE_SYMS.join(",")}`)
      .then((d) => ((tape = { at: Date.now(), data: d, busy: false }), hooks.render()))
      .catch(() => (tape = { ...tape, at: Date.now(), busy: false }));
  }
  const reads = TAPE_SYMS.map((sym) => tapeRead(sym, tape.data?.kind, tape.data?.tape?.[sym], quotes?.[sym]?.av)).filter(Boolean); // prettier-ignore
  if (!reads.length) return "";
  const mi = (v) =>
    v >= 1e6 ? `${(v / 1e6).toFixed(1).replace(".", decSep())} mi` : `${Math.round(v / 1e3)} mil`;
  const pc = (x) => `${(x * 100).toFixed(1).replace(".", decSep())}%`;
  const parts = reads.map((r) => `${r.sym} ${mi(r.volume)}${r.pctAvg != null ? ` (${pc(r.pctAvg)} do dia)` : ""}${r.buy != null ? ` · ${Math.round(r.buy * 100)}% comprador` : ""}`); // prettier-ignore
  const thin = reads.some((r) => r.thin);
  const tip =
    "Fita do pré/pós da Nasdaq: volume consolidado e lado dos últimos 100 negócios pela regra do tick (estimativa, sem o livro). Volume abaixo de 1% do normal = preço do pré/pós fraco para ler o pêndulo.";
  return `<p class="nq-rv ${thin ? "wait" : ""}" title="${esc(tip)}">Fita do ${tape.data?.kind === "post" ? "pós" : "pré"}: ${esc(parts.join(" · "))}${thin ? " · ⚠ volume fraco: leia o pêndulo com cautela" : ""}</p>`; // prettier-ignore
}
