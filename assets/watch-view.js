// Carteira › Watchlist (desde 02/12/2026; antes em Mercados › Offshore e Onshore): abas de listas como no Investing.com, colagem de
// tickers ou da tabela do Investing, e uma tabela com preço, dia, decisão do trader, nota, confiança e a velocidade
// do fluxo (quadrante, intensidade, força e momento contra o benchmark). Contas puras em watchlist.js.
import { MAX_LISTS, SESS_LABEL, WATCH_DEFAULT_WIN, WATCH_MAX, WATCH_WINDOWS, activeList, currentSession, normFilter, toggleFilter, itemsOf, benchOf, dailyTail, deleteList, mergeItems, newList, parseWatchlist, removeItem, renameList, watchLists } from "./watchlist.js"; // prettier-ignore
import { rotationIntraday } from "./rot-intraday.js";
import { latestSessionSpeeds } from "./speed-learn.js";
import { quadrantOf } from "./flow-engine.js";
import { an, ensureAnalysis } from "./analysis-data.js";
import { betaOf, corrOf, loadReturns } from "./correl.js";
import { traderDecision } from "./decision.js";
import { quantOf } from "./quant-view.js";
import { sessionInfo } from "./ta-signals.js";
import { quoteOf } from "./asset-pop.js";
import { fetchQuotes, want } from "./quote-hub.js";
import { mkt } from "./market.js";
import { barsKey, useBars } from "./bars-hub.js";
import { accelAt, accelSignal } from "./accel.js";
import { strongTrend } from "./strong-trend.js";
import { slopeOf } from "./slope.js";
import { rsiDaily } from "./watch-rsi.js";
import { frameValues, rsiFramesOf } from "./rsi-calc.js";
import { RSI_GROUPS, listGroups, rsiListApply } from "./rsi-watch.js";
import { rsiRead } from "./rsi-scores.js";
import { usSession } from "./sessions.js";
import { RSI4_PREF, RSI4_TF, RSI4_ZONES, passRsi4, rsi4Picks, rsiEntry } from "./watch-rsi4.js";
import { nyClock } from "./sessions.js";
import { sideways } from "./sideways.js";
import { NEEDLE, needleScore } from "./needle.js";
import { surfCmp, surfRead } from "./surf-motor.js";
import { barIndex } from "./strong-trend.js";
import { esc, num, signed } from "./format.js";
import { hooks, savePrefs, state } from "./state.js";
import { pushLists } from "./cloud-sync.js";
import { it, nameTip } from "./info-tips.js";
import { STREAK_WINDOWS, colLayout, moveCol, normStreakFilter, passStreak, starsTxt, streakFilterOn, streakOf, streakRank } from "./streak.js"; // prettier-ignore

const TTL = 10 * 60_000;
let loadingAn = false;
let parsed = null; // prévia da colagem { items, ignored, aliased, cut }
let draft = ""; // texto colado (sobrevive ao redesenho automático)
let pasteOpen = null; // caixa "Colar ativos" aberta? (null = automático: aberta com a lista vazia)
let colsOpen = false; // menu "Colunas" aberto?

// cotação dos ativos da lista que não estão no canal ao vivo nem no mercado inteiro: central de cotações
// (validade de 1 min por ativo); a lista aberta vai na presença e passa a chegar pelo canal
let watchLoading = false;
function loadQuotes(syms) {
  want("watch", syms);
  const miss = syms.filter((s) => !(state.live?.quotes?.[s] ?? mkt.quotes?.[s]));
  if (!miss.length || watchLoading) return;
  watchLoading = true;
  fetchQuotes(miss)
    .then((r) => r.fetched && hooks.render())
    .finally(() => (watchLoading = false));
}
const quoteFor = (s) => quoteOf(s);
// diário das ações da B3: o Ibovespa (^BVSP) não tem histórico na api/analyze; o BOVA11 replica o índice
const DAILY_BENCH = { "^BVSP": "BOVA11.SA" };

const winOf = (p) => (p.watchWin in WATCH_WINDOWS ? p.watchWin : WATCH_DEFAULT_WIN);

/** Pede a análise (preço, nota, decisão, séries diárias) do que falta; redesenha quando chega. */
function loadAnalysis(syms) {
  const need = syms.filter((s) => !an.at[s] || Date.now() - an.at[s] > TTL);
  if (!need.length || loadingAn) return;
  loadingAn = true;
  ensureAnalysis(syms, { parallel: 2, onLot: () => hooks.render() })
    .catch(() => {})
    .finally(() => {
      loadingAn = false;
      hooks.render();
    });
}

/** Barras intraday (com o benchmark) em lotes de até 39 ativos, pela central de barras (revalida na virada da barra). */
const rerender = () => hooks.render();
function loadIntra(syms, bench, src) {
  const out = [];
  for (let i = 0; i < syms.length; i += 39) {
    const key = barsKey({ symbols: [...syms.slice(i, i + 39), bench], win: src });
    out.push(useBars(key, { onUpdate: rerender }));
  }
  return out;
}

/** Caudas da rotação de cada ativo da lista na janela escolhida (agrupado pelo benchmark). */
function tailsFor(items, wk) {
  const win = WATCH_WINDOWS[wk];
  const groups = {};
  for (const it of items) (groups[benchOf(it.sym)] ??= []).push(it);
  const tails = [];
  let pending = false;
  let err = null;
  for (const [bench, its] of Object.entries(groups)) {
    const syms = its.map((x) => x.sym).filter((s) => s !== bench);
    if (!syms.length) continue;
    if (win.intra) {
      const lots = loadIntra(syms, bench, wk === "today" ? "short" : "long");
      const us = bench === "SPY";
      for (const c of lots) {
        if (!c?.data) {
          pending ||= !c?.err;
          err ??= c?.err ?? null;
          continue;
        }
        const members = its.map((x) => ({ sym: x.sym, label: x.sym, name: x.name ?? x.sym }));
        const r = rotationIntraday(c.data, { bench }, members, wk === "today" ? "today" : "5d", state.live?.quotes ?? {}, quadrantOf, { ext: us && (state.mode ?? "on") === "off", sessions: us }); // prettier-ignore
        for (const t of r) if (!tails.some((x) => x.sym === t.sym)) tails.push(t);
      }
    } else {
      const b = an.items[bench]?.series ?? an.items[DAILY_BENCH[bench]]?.series;
      for (const it of its) {
        const a = an.items[it.sym]?.series;
        if (!a || !b) {
          pending ||= !an.fail?.[it.sym] && (!an.at[it.sym] || !(an.at[bench] || an.at[DAILY_BENCH[bench]])); // prettier-ignore
          continue;
        }
        const tail = dailyTail(a, b, win);
        if (tail.length >= 2) tails.push({ sym: it.sym, label: it.sym, tail, quadrant: quadrantOf(tail.at(-1)) }); // prettier-ignore
      }
    }
  }
  return { tails, pending, err };
}

/** Velocidade no fim do pré, no pregão (até agora) e no pós, de cada ativo (barras de 5 min com pré/pós). */
function sessionsFor(items) {
  const groups = {};
  for (const it of items) (groups[benchOf(it.sym)] ??= []).push(it.sym);
  const out = { pre: {}, reg: {}, post: {} };
  const iso = {};
  for (const [bench, syms0] of Object.entries(groups)) {
    const syms = syms0.filter((s) => s !== bench);
    if (!syms.length) continue;
    for (const c of loadIntra(syms, bench, "short")) {
      if (!c?.data) continue;
      const ls = latestSessionSpeeds(c.data, bench, syms);
      for (const [k, v] of Object.entries(ls)) {
        Object.assign(out[k], v.by);
        if (bench === "SPY" || !iso[k]) iso[k] = v.iso;
      }
    }
  }
  return { by: out, iso };
}
/** Escada de alta (1 min a 5 h) de cada ativo: barras de 1 min (ou 5 min) com pré/pós + cotação ao vivo mais nova. */
function streaksFor(items) {
  const groups = {};
  for (const it of items) (groups[benchOf(it.sym)] ??= []).push(it.sym);
  const out = {};
  // barras de 1 min (janela de 1 min de verdade); ativo sem barra de 1 min usa as de 5 min
  for (const [win, bar] of [
    ["m1", 60],
    ["short", 300],
  ]) {
    for (const [bench, syms] of Object.entries(groups)) {
      const own = syms.filter((s) => s !== bench);
      const lots = loadIntra(own.length ? own : [], bench, win);
      for (const c of lots) {
        if (!c?.data) continue;
        for (const sym of syms) {
          if (out[sym] || !c.data.series?.[sym]?.t?.length) continue;
          const q = quoteFor(sym);
          out[sym] = streakOf(c.data.series[sym], [
            { price: q?.p, t: q?.t },
            { price: q?.xp, t: q?.xt },
          ], { bar }); // prettier-ignore
        }
      }
    }
  }
  return out;
}

const sessCell = (sp) =>
  sp
    ? `<span class="wl-ss ${sp.vx >= 0 ? "wl-up" : "wl-dn"} lv-${sp.level.id}" title="${esc(`${sp.level.label} · força ${signed(sp.vx, 2)}/h`)}">${num(sp.rel, 1)}x ${sp.vx >= 0 ? "↑" : "↓"}</span>`
    : `<span class="dim">–</span>`;
const isoBR = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

const pctTxt = (x) => (Number.isFinite(x) ? `${signed(x * 100, 2)}%` : "–");
const cls = (x) => (!Number.isFinite(x) || Math.abs(x) < 1e-9 ? "" : x > 0 ? "pos" : "neg");

// Aceleração unificada (30/11/2026, assets/accel.js): uma métrica no lugar de quadrante/força/momento/velocidade.
// Medida em 60 min só do pregão (lotes de 40 da api/intraday?win=hour), a mesma base do estudo scripts/accel-study.mjs.
const ACC_TIP =
  "Aceleração (−100 a +100): velocidade das últimas 6 h + quanto ela acelerou contra as últimas 24 h, em desvios da volatilidade do próprio ativo. Estudo em 2 anos da sua lista (docs/ESTUDO-ACELERACAO.md): comprar quando a aceleração dispara PERDEU para entradas ao acaso (−0,30 p.p. por operação); o único sinal com vantagem foi o repique depois de queda brusca (+0,11 p.p. no teste, 59% de acerto, não aprovado). Modo sombra.";
const ACC_TXT = { entrar: ["▲ arrancou", "wait"], segurar: ["forte", ""], sair: ["▼ perdeu força: saída", "dn"], aguardar: ["fraca", "dim"], repique: ["↺ queda brusca: repique", "up"] }; // prettier-ignore
function accelFor(syms) {
  const out = {};
  for (let k = 0; k < syms.length; k += 40) {
    const e = useBars(barsKey({ symbols: syms.slice(k, k + 40), win: "hour" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
    for (const [s, b] of Object.entries(e?.data?.series ?? {})) {
      const c = (b.c ?? []).filter((x) => x > 0);
      const now = accelAt(c, c.length - 1);
      const prev = accelAt(c, c.length - 2);
      if (!now) continue;
      const sig = now.U <= -40 && (prev?.U ?? 0) > -40 ? "repique" : accelSignal(prev, now);
      out[s] = { ...now, sig };
    }
  }
  return out;
}
function accCell(a) {
  if (!a) return `<span class="dim">…</span>`;
  const [txt, tone] = ACC_TXT[a.sig] ?? ["", "dim"];
  const w = Math.min(50, Math.abs(a.U) / 2);
  return `<span class="acc-bar"><i class="${a.U >= 0 ? "up" : "dn"}" style="${a.U >= 0 ? "left:50%" : `left:${50 - w}%`};width:${w}%"></i></span> <b class="${a.U >= 0 ? "up" : "dn"}">${Math.round(a.U)}</b> <span class="${tone}">${esc(txt)}</span>`; // prettier-ignore
}

// Tendência forte de 1–2 h (01/12/2026, assets/strong-trend.js; desenho e fontes em docs/TENDENCIA-FORTE.md):
// faixa de ruído do horário (14 pregões), VWAP, t e eficiência da última hora, ADX, volume relativo e 3 tempos.
function strongFor(syms) {
  const out = {};
  for (let k = 0; k < syms.length; k += 40) {
    const e = useBars(barsKey({ symbols: syms.slice(k, k + 40), win: "trend" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
    for (const [s, d] of Object.entries(e?.data?.series ?? {})) {
      const rd = strongTrend(d, { sig: d.sig, vcum: d.vcum }, d.pc);
      out[s] = {
        ...(rd ?? { wait: true, date: d.date }),
        bars: d,
        slope: slopeOf(d.t, d.c),
        side: d.c?.length
          ? sideways(d, d.sig?.[Math.min(77, Math.max(0, barIndex(d.t.at(-1))))])
          : null,
      };
    }
  }
  return out;
}
/** IFR nas 4 camadas (1m IFR 9; 5/15/60m IFR 14) pelo mesmo motor do IFR inteligente; barras pela central. */
function rsi4For(items) {
  const syms = items.map((it) => it.sym).filter((s) => !/\.SA$|^\^/.test(s));
  const m1 = {};
  const groups = {};
  for (const s of syms) (groups[benchOf(s)] ??= []).push(s);
  for (const [bench, ss] of Object.entries(groups))
    for (const c of loadIntra(ss.filter((x) => x !== bench), bench, "m1")) Object.assign(m1, c?.data?.series ?? {}); // prettier-ignore
  const nowS = Math.floor(Date.now() / 1000);
  const regular = usSession(Date.now()) === "open";
  const out = {};
  for (let k = 0; k < syms.length; k += 40) {
    const e = useBars(barsKey({ symbols: syms.slice(k, k + 40), win: "rsi" }), { bg: true, onUpdate: rerender }); // prettier-ignore
    for (const [s, s5] of Object.entries(e?.data?.series ?? {})) {
      const frames = rsiFramesOf(s5, m1[s], nowS, { regular });
      const read = rsiRead(frames);
      const values = frameValues(frames);
      (state.rsiVals ??= {})[s] = values;
      out[s] = { values, entry: rsiEntry(read) };
    }
  }
  return out;
}
/** Menu "Avisos do IFR" da lista: marca os tipos de aviso que ESTA lista pode disparar (prefs.rsiLists). */
let rsiMenuOpen = false;
function rsiMenuHtml(L, p) {
  const sel = listGroups(p.rsiLists, L.id);
  const items = RSI_GROUPS.map((g) => `<label class="wl-dd-it"><input type="checkbox" data-rsil="${g.id}" data-rsil-list="${esc(L.id)}"${sel.includes(g.id) ? " checked" : ""}> ${esc(g.label)}</label>`).join(""); // prettier-ignore
  const tip =
    "Escolha quais avisos do IFR inteligente esta lista dispara (notificação do sistema, só com o app aberto e no pregão regular). Marque quantos quiser; nenhum marcado = a lista não avisa. Um ativo em várias listas avisa a união dos tipos. A chave geral 'Avisos' em Carteira › Alocação › IFR inteligente silencia tudo.";
  return `<details class="wl-dd"${rsiMenuOpen ? " open" : ""} data-keep><summary title="${esc(tip)}">🔔 Avisos do IFR <b data-rsil-n>${sel.length ? `(${sel.length})` : "(nenhum)"}</b></summary><div class="wl-dd-box" role="group" aria-label="Tipos de aviso do IFR desta lista">${items}</div></details>`; // prettier-ignore
}
if (typeof document !== "undefined") {
  document.addEventListener("change", (e) => {
    const c = e.target.closest?.("[data-rsil]");
    if (!c) return;
    state.prefs.rsiLists = rsiListApply(
      state.prefs.rsiLists,
      c.dataset.rsilList,
      c.dataset.rsil,
      c.checked,
    );
    savePrefs();
    const n = listGroups(state.prefs.rsiLists, c.dataset.rsilList).length;
    const el = c.closest(".wl-dd")?.querySelector("[data-rsil-n]");
    if (el) el.textContent = n ? `(${n})` : "(nenhum)";
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest?.(".wl-dd")) return;
    const d = document.querySelector(".wl-dd[open]");
    if (d) d.open = false; // toque fora fecha o menu (o evento toggle atualiza o estado guardado)
  });
  document.addEventListener("toggle", (e) => { if (e.target?.classList?.contains("wl-dd")) rsiMenuOpen = e.target.open; }, true); // prettier-ignore
}
const RSI4_TIP =
  "IFR nas 4 camadas do gráfico: 1m (IFR 9), 5m, 15m e 60m (IFR 14), só barras fechadas do pregão regular. Acima de 70 = sobrecompra (vermelho), abaixo de 30 = sobrevenda (verde). ✅ = bom ponto de entrada pelo IFR inteligente: regime e momento a favor da alta, sem exaustão/divergência contra, e 5m abaixo de 70. Leitura em modo sombra (regra sem validação estatística aprovada), não é ordem.";
function rsi4Cell(x) {
  if (!x) return `<td class="num"><span class="dim">…</span></td>`;
  const v = (t, l) => { const n = x.values[t]; return `<span title="IFR ${t === "m1" ? 9 : 14} em ${l}" style="white-space:nowrap"><small class="muted">${l}</small> <b class="${Number.isFinite(n) ? rsiTone(n) : "dim"}">${Number.isFinite(n) ? Math.round(n) : "–"}</b></span>`; }; // prettier-ignore
  const ic = x.entry?.ok ? `<span title="${esc(`Bom ponto de entrada (IFR inteligente): ${x.entry.why.join(", ")}`)}">✅ </span>` : ""; // prettier-ignore
  return `<td class="num" data-sort="${(x.entry?.ok ? 1000 : 0) + (Number.isFinite(x.values.m5) ? x.values.m5 : 0)}" style="min-width:120px">${ic}${RSI4_TF.slice(0, 2).map(([t, l]) => v(t, l)).join(" ")}<div>${RSI4_TF.slice(2).map(([t, l]) => v(t, l)).join(" ")}</div></td>`; // prettier-ignore
}
const RSI_TIP =
  "IFR 14 (índice de força relativa de Wilder). Número grande = diário (fechamentos dos últimos pregões com o preço ao vivo no lugar do fechamento de hoje). Embaixo, 5m = o mesmo motor do IFR inteligente e do gráfico do ativo (barras de 5 min fechadas do pregão regular, com 5 pregões de aquecimento). Acima de 70 = sobrecompra; abaixo de 30 = sobrevenda. Leitura, não ordem.";
const rsiTone = (v) => (v >= 70 ? "dn" : v <= 30 ? "up" : "");
function rsiCell(m, d) {
  const has = Number.isFinite(m);
  if (!Number.isFinite(d) && !has) return `<td class="num"><span class="dim" title="Sem histórico diário e sem barras de 5 min suficientes">–</span></td>`; // prettier-ignore
  const top = Number.isFinite(d) ? `<b class="${rsiTone(d)}" title="IFR 14 diário${d >= 70 ? " · sobrecompra" : d <= 30 ? " · sobrevenda" : ""}">${Math.round(d)}</b>` : `<span class="dim">–</span>`; // prettier-ignore
  const low = has ? `<div class="muted small" title="IFR 14 de 5 min do motor do IFR inteligente (o mesmo do gráfico e da Alocação)">5m <span class="${rsiTone(m)}">${Math.round(m)}</span></div>` : ""; // prettier-ignore
  return `<td class="num" data-sort="${Number.isFinite(d) ? d.toFixed(1) : has ? m.toFixed(1) : ""}">${top}${low}</td>`; // prettier-ignore
}
const SL_TIP =
  "Inclinação do dia: reta ajustada (regressão linear do log do preço) nas barras de 5 min do pregão de hoje, em % por hora. Confiança = R² da reta (quanto da curva do dia ela explica): alta ≥ 0,8 = subindo ou caindo quase em linha reta; média ≥ 0,5; baixa = vai e volta. Precisa de 30 min de pregão. Modo sombra, não é recomendação.";
function slopeCell(x) {
  if (!x) return `<td class="num"><span class="dim">…</span></td>`;
  if (!x.slope)
    return `<td class="num"><span class="dim tt" title="Precisa de 30 min de pregão hoje">⏳</span></td>`;
  const { pctH, r2, level } = x.slope;
  const tone = level === "baixa" ? "dim" : pctH > 0 ? "up" : "dn";
  return `<td class="num" data-sort="${(pctH * r2).toFixed(4)}"><b class="${tone}">${pctH > 0 ? "↗" : "↘"} ${signed(pctH, 2)}%/h</b><div class="muted small">conf. ${esc(level)} · R² ${num(r2, 2)}</div></td>`; // prettier-ignore
}
const NEEDLE_TIP =
  "Nota 0–10 v2 (agulha no palheiro): quem sobe com força PRÓPRIA e de forma eficiente AGORA (barras de 5 min do pregão regular). Momentum 35% (t de Newey-West em 60 e 120 min: retorno ÷ ruído do próprio ativo), eficiência de Kaufman 60 min 20%, força relativa contra o SPY ajustada pelo beta 20%, VWAP (acima e subindo) 15%, volume relativo ao mesmo horário 10%. 🎯 agulha = nota ≥ 7 e elegível: 10h–15h30 de NY, giro ≥ US$ 20 mi/dia e até 3 ATR acima da VWAP (não esticado). Lista ranqueada por esta nota. Hipótese sem estudo; modo sombra, não é recomendação.";
function needleCell(n) {
  if (!n) return `<td class="num"><span class="dim">…</span></td>`;
  const P = { T: "momentum", P: "eficiência", RS: "força vs SPY", V: "VWAP", VOL: "volume" };
  const parts = Object.entries(n.parts).filter(([, v]) => v != null).map(([k, v]) => `${P[k]} ${Math.round(v * 100)}%`).join(" · "); // prettier-ignore
  const why = `${parts} · t60 ${n.t60 == null ? "–" : num(n.t60, 1)}${n.rvol ? ` · volume ${num(n.rvol, 1)}x` : ""}${n.why.length ? ` · fora: ${n.why.join("; ")}` : ""}`; // prettier-ignore
  const tone = n.agulha ? "up" : n.nota < 3 ? "dim" : "";
  const flag = n.nota >= NEEDLE.top && !n.agulha ? ` <span class="amber">⚠</span>` : "";
  return `<td class="num" data-sort="${n.nota}" title="${esc(why)}"><b class="${tone}">${n.agulha ? "🎯 " : ""}${num(n.nota, 1)}</b>${flag}</td>`;
}
const SIDE_TIP =
  "Lateral (andando de lado hoje), nota 0–100 nas barras de 5 min do pregão: eficiência (quanto do caminho virou deslocamento) 35, faixa do dia apertada contra o normal daquele horário (14 pregões) 30, falta de direção (R² baixo da reta) 20, preço cruzando a própria média várias vezes por hora 15. ↔ LATERAL ≥ 65; meio de lado 45–64. Precisa de 1 h de pregão. Use o filtro 'Esconder laterais' para tirá-los da lista. Modo sombra.";
function sideCell(x) {
  const sd = x?.side;
  if (!x || !sd) return `<td class="num"><span class="dim">…</span></td>`;
  if (sd.wait)
    return `<td class="num"><span class="dim tt" title="Precisa de 1 h de pregão hoje">⏳</span></td>`;
  const why = `Eficiência ${num(sd.er, 2)} · faixa ${sd.comp == null ? "–" : num(sd.comp, 2) + "× o normal"} · R² ${num(sd.r2, 2)} · ${num(sd.xh, 1)} travessias da média/h`; // prettier-ignore
  const txt = sd.level === "lateral" ? `<b class="amber">↔ LATERAL ${sd.score}</b>` : sd.level === "meio" ? `<span>meio de lado ${sd.score}</span>` : `<span class="dim">anda ${sd.score}</span>`; // prettier-ignore
  return `<td class="num" data-sort="${sd.score}" title="${esc(why)}">${txt}</td>`;
}
const strongStop = (x) => (x?.stop && x.level !== "sem" ? num(x.stop, x.stop < 10 ? 3 : 2) : "–");

const SURF_SHOW = ["surf", "price", "day", "rsi", "rsi4"];
const SURF_TIP =
  "Motor Surf (único sinal provado): tendência das últimas 3 h (36 barras de 5 min do pregão) com |t| ≥ 2 e razão de variância ≥ 1,1, saída em 60 min (estudo aprovado: +0,23 p.p./op. sobre o sorteio). Lê das 12:30 às 15:00 de NY. Contexto diário (MM50 + força vs SPY em 20 pregões) e stop (0,5 × movimento diário médio) em teste, modo sombra. Não é recomendação.";
const SURF_TONE = {
  PRONTO: "up",
  ARMANDO: "amber",
  EVITAR: "dim",
  NEUTRO: "dim",
  SEM_LEITURA: "dim",
};
const SURF_LBL = {
  PRONTO: "PRONTO",
  ARMANDO: "ARMANDO",
  EVITAR: "EVITAR",
  NEUTRO: "neutro",
  SEM_LEITURA: "aguardando",
};
function surfCell(x) {
  if (!x) return `<td><span class="dim">…</span></td>`;
  const arrow = x.dir > 0 ? "▲ " : x.dir < 0 ? "▼ " : "";
  const ctx = { ALTA: "diário a favor da alta", QUEDA: "diário de queda", NEUTRO: "diário neutro", INDEFINIDO: "diário sem dados" }[x.ctx]; // prettier-ignore
  const nums = x.t != null ? `t ${num(x.t, 1)} · VR ${num(x.vr, 2)}` : "";
  const stop =
    x.stop != null && x.estado === "PRONTO"
      ? ` · stop ref. ${num(x.stop, x.stop < 10 ? 3 : 2)}`
      : "";
  const when = x.closed
    ? `leitura das 15:00 de ${x.closed.slice(8, 10)}/${x.closed.slice(5, 7)} (pregão fechado) · `
    : "";
  const why = `${when}${x.motivo} · ${ctx} · sombra: ${x.sombra} (${x.motivoSombra}) · ${x.ver}`;
  return `<td data-sort="${{ PRONTO: 4, ARMANDO: 3, NEUTRO: 2, SEM_LEITURA: 1, EVITAR: 0 }[x.estado]}" title="${esc(why)}"><b class="${x.closed ? "dim" : SURF_TONE[x.estado]}">${arrow}${SURF_LBL[x.estado]}</b><div class="muted small">${x.closed ? `fechou ${x.closed.slice(8, 10)}/${x.closed.slice(5, 7)} · ` : ""}${esc(nums ? nums + stop : x.motivo)}</div></td>`; // prettier-ignore
}

export function viewWatch() {
  const p = state.prefs;
  const lists = watchLists(p);
  const L = activeList(p);
  const wk = winOf(p);
  const win = WATCH_WINDOWS[wk];
  const items = itemsOf(L);
  const syms = items.map((x) => x.sym);
  const benches = [...new Set(syms.map(benchOf))].flatMap((b) => (DAILY_BENCH[b] ? [b, DAILY_BENCH[b]] : [b])); // prettier-ignore
  loadAnalysis([...syms, ...benches]);
  loadQuotes(syms);
  const { pending, err } = items.length ? tailsFor(items, wk) : { tails: [] };
  const ss = items.length ? sessionsFor(items) : { by: { pre: {}, reg: {}, post: {} }, iso: {} };
  const acc = accelFor(syms.filter((s) => !/\.SA$|^\^/.test(s)));
  const trd = strongFor([...new Set([...syms.filter((s) => !/\.SA$|^\^/.test(s)), "SPY"])]);
  const unit = win.intra ? "h" : "pregão";
  // coluna única da sessão que está acontecendo agora (fora do horário: o último pós)
  const cur = currentSession(Date.now() / 1000, sessionInfo);
  const SESS_TIP = { pre: "pré-mercado (4h–9h30 de NY)", reg: "pregão regular (9h30–16h de NY)", post: "pós-mercado (16h–20h de NY)" }; // prettier-ignore
  const sessHead = `<th class="num" title="Velocidade no ${SESS_TIP[cur.id]}${cur.live ? ", até agora" : ", última sessão encerrada"}, contra o benchmark">${cur.live ? "● " : ""}${SESS_LABEL[cur.id]} ${isoBR(ss.iso[cur.id])}</th>`; // prettier-ignore
  // filtro único pelo sinal da aceleração (prefs.watchSig = lista de sinais marcados)
  const sigs = Array.isArray(p.watchSig) ? p.watchSig : [];
  // escada de alta (estrelas mínimas, janelas subindo) + ranking automático pelas estrelas
  const stk = items.length ? streaksFor(items) : {};
  const sf = normStreakFilter(p.watchStreak);
  const sOn = streakFilterOn(sf);
  // correlação com a carteira (mesmo motor da coluna de Sinais: retornos diários de ~120 pregões)
  loadReturns();
  const corMax = Number(p.watchCorr) || 0; // 0 = qualquer; 2 = até Baixa; 3 = até Média
  const corr = Object.fromEntries(
    items.map((it) => [it.sym, corrOf(it.sym, an.items[it.sym]?.series)]),
  );
  const corLvl = (c) => (c && !c.held ? Number(c.label[0]) : null);
  const hideFlat = p.watchFlat === "true";
  const spyBars = trd.SPY?.bars ?? null;
  const needle = Object.fromEntries(
    items.map((it) => {
      const d = trd[it.sym]?.bars;
      if (!d?.c?.length) return [it.sym, null];
      const last = d.t.at(-1);
      const nyMin = last ? nyClock(last * 1000).min : null;
      const adv = d.vcum?.[77] > 0 ? d.vcum[77] * d.c.at(-1) : null;
      return [it.sym, needleScore({ day: d, spy: it.sym === "SPY" ? null : spyBars, beta: betaOf(it.sym, an.items[it.sym]?.series), nyMin, adv })]; // prettier-ignore
    }),
  );
  const onlyTop = p.watchNeedle === "true";
  const r4 = items.length ? rsi4For(items) : {};
  const r4Picks = rsi4Picks(p);
  const onlyEntry = p.watchRsiEntry === "true";
  const r4On = Object.keys(r4Picks).length > 0 || onlyEntry;
  // motor Surf (plano v2): tendência de 3 h aprovada + contexto diário em sombra + stop de referência
  const todayNY = nyClock(Date.now()).date;
  const closesFor = (ser, day) => (ser?.close?.length && day ? ser.close.filter((_, i) => String(ser.dates?.[i] ?? "").slice(0, 10) < day) : null); // prettier-ignore
  const priorCloses = (ser) => (ser?.close?.length ? ser.close.filter((_, i) => String(ser.dates?.[i] ?? "").slice(0, 10) < todayNY) : null); // prettier-ignore
  const spyD = priorCloses(an.items.SPY?.series);
  const surf = Object.fromEntries(
    items.map((it) => {
      const d = trd[it.sym]?.bars;
      const q = quoteOf(it.sym);
      const spreadBp = q?.b > 0 && q?.a > 0 ? ((q.a - q.b) / ((q.a + q.b) / 2)) * 1e4 : null;
      const adv = d?.vcum?.[77] > 0 ? d.vcum[77] * d.c.at(-1) : null;
      const nowMin = nyClock(Date.now()).min;
      const live = d?.date === todayNY && nowMin >= 9 * 60 + 30 && nowMin <= 15 * 60;
      // fora do horário do motor: a última leitura do pregão (até 15:00 NY), marcada com a data
      const cut = !d?.c?.length || live ? d?.c ?? null : d.c.filter((_, i) => nyClock(d.t[i] * 1000).min < 15 * 60); // prettier-ignore
      const prior = d?.date === todayNY ? closesFor(an.items[it.sym]?.series, todayNY) : closesFor(an.items[it.sym]?.series, d?.date); // prettier-ignore
      const x = surfRead({ c: cut, nyMin: live ? nowMin : 15 * 60, adv, spreadBp: live ? spreadBp : null, closesD: prior, spyD: d?.date === todayNY ? spyD : closesFor(an.items.SPY?.series, d?.date) }); // prettier-ignore
      return [it.sym, !live && d?.c?.length ? { ...x, closed: d.date } : x];
    }),
  );
  const shown = items
    .filter((it) => !onlyTop || needle[it.sym]?.agulha)
    .filter((it) => !onlyEntry || r4[it.sym]?.entry?.ok)
    .filter((it) => passRsi4(r4[it.sym]?.values, r4Picks))
    .filter((it) => !hideFlat || trd[it.sym]?.side?.level !== "lateral")
    .filter((it) => !corMax || (corLvl(corr[it.sym]) != null && corLvl(corr[it.sym]) <= corMax))
    .filter((it) => !sigs.length || sigs.includes(acc[it.sym]?.sig)) // prettier-ignore
    .filter((it) => passStreak(stk[it.sym], sf))
    .map((it, i) => ({ it, i }))
    .sort(
      (x, y) =>
        surfCmp(surf[x.it.sym], surf[y.it.sym]) ||
        (needle[y.it.sym]?.nota ?? -1) - (needle[x.it.sym]?.nota ?? -1) ||
        streakRank(stk[x.it.sym], stk[y.it.sym]) ||
        x.i - y.i,
    )
    .map((x) => x.it);
  const chip = (id) => `<button class="wl-chip" data-w-sig="${id}" aria-pressed="${sigs.includes(id)}">${esc(ACC_TXT[id][0])}</button>`; // prettier-ignore
  const sChip = (key, label, on) => `<button class="wl-chip" data-w-s="${esc(key)}" aria-pressed="${on}">${esc(label)}</button>`; // prettier-ignore
  const streakBar = `<span class="wl-fgrp"><span class="dim tt" title="Estrelas = em quantas das 9 janelas (1, 5, 15 e 30 min, 1, 2, 3, 4 e 5 h) o ativo está subindo">Estrelas mínimas</span>${STREAK_WINDOWS.map((w, i) => sChip(`min:${i + 1}`, `≥ ${i + 1}★`, sf.min === i + 1)).join("")}</span><span class="wl-fgrp"><span class="dim tt" title="Só quem está subindo em TODAS as janelas marcadas">Subindo em</span>${STREAK_WINDOWS.map((w) => sChip(`win:${w.id}`, w.label, sf.win.includes(w.id))).join("")}</span>`; // prettier-ignore
  const filterBar = items.length
    ? `<div class="wl-filters" role="group" aria-label="Filtros da lista">${streakBar}<span class="wl-fgrp"><span class="dim">Aceleração</span>${["entrar", "segurar", "sair", "repique", "aguardar"].map(chip).join("")}</span><span class="wl-fgrp"><span class="dim tt" title="Correlação dos retornos diários (~120 pregões) do ativo com a sua carteira, em 5 níveis (quintis entre ~1.000 ativos; 1 = menos correlacionado). Filtro: só os que diversificam">Correlação c/ carteira</span>${[["2", "Até baixa (1–2)"], ["3", "Até média (1–3)"]].map(([v, l]) => `<button class="wl-chip" data-setpref="watchCorr" data-val="${corMax === Number(v) ? "" : v}" aria-pressed="${corMax === Number(v)}">${l}</button>`).join("")}</span><span class="wl-fgrp"><span class="dim tt" title="${esc(NEEDLE_TIP)}">Nota</span><button class="wl-chip" data-setpref="watchNeedle" data-val="${onlyTop ? "false" : "true"}" aria-pressed="${onlyTop}">Só agulhas 🎯</button></span><span class="wl-fgrp"><span class="dim tt" title="${esc(RSI4_TIP)}">IFR</span>${RSI4_TF.map(([t, l]) => `<label class="dim small">${l} <select data-setpref-sel="${RSI4_PREF[t]}" aria-label="Faixa do IFR ${l}"><option value="">qualquer</option>${Object.entries(RSI4_ZONES).map(([z, o]) => `<option value="${z}"${p[RSI4_PREF[t]] === z ? " selected" : ""}>${o.label}</option>`).join("")}</select></label>`).join(" ")}<button class="wl-chip" data-setpref="watchRsiEntry" data-val="${onlyEntry ? "false" : "true"}" aria-pressed="${onlyEntry}">Só entrada ✅</button></span><span class="wl-fgrp"><span class="dim tt" title="${esc(SIDE_TIP)}">Lateral</span><button class="wl-chip" data-setpref="watchFlat" data-val="${hideFlat ? "false" : "true"}" aria-pressed="${hideFlat}">Esconder laterais</button></span>${sigs.length || sOn || corMax || hideFlat || onlyTop || r4On ? `<span class="wl-fgrp"><b>${shown.length} de ${items.length}</b><button class="btn small ghost" data-w-sig="clear">Limpar</button></span>` : ""}</div>` // prettier-ignore
    : "";

  const tabs = lists
    .map(
      (l) =>
        `<button class="wl-tab" data-w-tab="${esc(l.id)}" aria-pressed="${l.id === L.id}">📋 ${esc(l.name)} <span class="dim">${l.syms.length}</span></button>`,
    ) // prettier-ignore
    .join("");
  const chCell = (x) => `<td class="num ${cls(x)}">${x == null ? "–" : pctTxt(x)}</td>`;
  // colunas: [id, cabeçalho, célula(ctx)]; ordem e visibilidade em prefs.watchCols (menu Colunas)
  const COLS = [
    ["surf", `<th title="${esc(SURF_TIP)}">Surf</th>`, (c) => surfCell(surf[c.sym])],
    ["price", `<th class="num">Preço</th>`, (c) => `<td class="num">${c.price > 0 ? num(c.price, c.price < 10 ? 4 : 2) : "–"}</td>`],
    ["day", `<th class="num">Dia %</th>`, (c) => `<td class="num ${cls(c.day)}">${pctTxt(c.day)}</td>`],
    ["needle", `<th class="num" title="${esc(NEEDLE_TIP)}">Nota 0–10</th>`, (c) => needleCell(needle[c.sym])],
    ["stars", `<th title="Em quantas das 9 janelas (1 min a 5 h) o ativo está subindo; a lista vem ranqueada por aqui">Estrelas</th>`, (c) => `<td class="wl-stars s${c.st?.stars ?? 0}">${c.st ? starsTxt(c.st.stars) : "–"}</td>`],
    ...STREAK_WINDOWS.map((w) => [w.id, `<th class="num" title="Variação do preço nos últimos ${w.label} (agora ÷ ${w.label} antes)">${w.label}</th>`, (c) => chCell(c.st?.ch?.[w.id])]),
    ["res", `<th class="num" title="Resiliência: a menor variação entre as 9 janelas. Positiva = sobe em todas; quanto maior, mais firme a alta">Resiliência</th>`, (c) => chCell(c.st?.res)],
    ["acc", `<th title="${esc(ACC_TIP)}">Aceleração</th>`, (c) => `<td class="wl-acc">${accCell(acc[c.sym])}</td>`],
    ["slope", `<th class="num" title="${esc(SL_TIP)}">Inclinação</th>`, (c) => slopeCell(trd[c.sym])],
    ["rsi", `<th class="num" title="${esc(RSI_TIP)}">IFR 14</th>`, (c) => rsiCell(r4[c.sym]?.values?.m5, rsiDaily(priorCloses(an.items[c.sym]?.series), c.price))],
    ["rsi4", `<th class="num" title="${esc(RSI4_TIP)}">IFR 4 camadas</th>`, (c) => rsi4Cell(r4[c.sym])],
    ["side", `<th class="num" title="${esc(SIDE_TIP)}">Lateral</th>`, (c) => sideCell(trd[c.sym])],
    ["stop", `<th class="num" title="Stop móvel da tendência: o mais próximo entre o VWAP do pregão e a borda da faixa de ruído. Sobe (alta) ou desce (queda) com o preço; fechou do outro lado, saia.">Stop móvel</th>`, (c) => `<td class="num">${strongStop(trd[c.sym])}</td>`],
    ["sess", sessHead, (c) => `<td class="num wl-sess">${sessCell(ss.by[cur.id][c.sym])}</td>`],
    ["dec", `<th>Decisão do trader</th>`, (c) => `<td>${c.dec?.now ? `<span class="tag ${c.dec.now.tone}">${esc(c.dec.now.label)}</span>` : c.r ? `<span class="dim">sem decisão</span>` : `<span class="dim">${c.fail ? esc(c.fail).slice(0, 30) : "carregando…"}</span>`}</td>`],
    ["score", `<th class="num">Nota</th>`, (c) => `<td class="num">${Number.isFinite(c.r?.score) ? Math.round(c.r.score) : "–"}</td>`],
    ["conf", `<th>Confiança</th>`, (c) => `<td>${esc(c.dec?.final?.conf ?? c.r?.confidence ?? "–")}</td>`],
    ["corr", `<th class="num" title="Correlação dos retornos diários (~120 pregões) com a sua carteira. Nível 1–5 = quintil entre ~1.000 ativos (1 = menos correlacionado). ↓ = abaixo da correlação média da carteira (diversifica); ↑ = acima (concentra)">Correl. carteira</th>`, (c) => { const x = corr[c.sym]; return `<td class="num" data-sort="${x ? x.rho.toFixed(3) : ""}">${x ? `<span class="tag ${x.tone}">${x.arrow ? `${x.arrow} ` : ""}${esc(x.label)}</span><div class="muted small">ρ ${num(x.rho, 2)}</div>` : `<span class="dim">–</span>`}</td>`; }],
    ["sector", `<th>Setor / tipo</th>`, (c) => `<td class="muted">${esc((c.r?.sector ?? c.r?.type ?? "").slice(0, 22) || "–")}</td>`],
    ["bench", `<th>Contra</th>`, (c) => `<td class="muted">${esc(benchOf(c.sym) === "SPY" ? "S&P 500" : "Ibovespa")}</td>`],
  ]; // prettier-ignore
  const COL_NAME = { surf: "Surf (motor)", needle: "Nota 0–10 (agulha)", price: "Preço", day: "Dia %", stars: "Estrelas", res: "Resiliência", acc: "Aceleração", slope: "Inclinação (% /h + confiança)", rsi: "IFR 14 (diário + 5 min)", rsi4: "IFR 4 camadas (1/5/15/60 min + ✅ entrada)", side: "Lateral (andando de lado)", stop: "Stop móvel", sess: "Sessão (pré/pregão/pós)", dec: "Decisão do trader", score: "Nota", conf: "Confiança", corr: "Correlação c/ carteira", sector: "Setor / tipo", bench: "Contra", ...Object.fromEntries(STREAK_WINDOWS.map((w) => [w.id, `Variação ${w.label}`])) }; // prettier-ignore
  const lay = colLayout(
    COLS.map((c) => c[0]),
    p.watchCols?.v === 2 ? p.watchCols : { order: p.watchCols?.order, hide: COLS.map((c) => c[0]).filter((id) => !SURF_SHOW.includes(id)) }, // prettier-ignore
  );
  const byId = Object.fromEntries(COLS.map((c) => [c[0], c]));
  const colMenu = colsOpen
    ? `<div class="wl-cols" role="group" aria-label="Colunas: mostrar, esconder e mudar a ordem">${lay.order
        .map((id, i) => `<span class="wl-col"><button class="wl-chip" data-w-col="toggle:${id}" aria-pressed="${!lay.hide.has(id)}">${lay.hide.has(id) ? "○" : "●"} ${esc(COL_NAME[id])}</button><button class="btn small ghost" data-w-col="move:${id}:-1" ${i ? "" : "disabled"} aria-label="Mover ${esc(COL_NAME[id])} para a esquerda">◀</button><button class="btn small ghost" data-w-col="move:${id}:1" ${i < lay.order.length - 1 ? "" : "disabled"} aria-label="Mover ${esc(COL_NAME[id])} para a direita">▶</button></span>`)
        .join("")}<button class="btn small ghost" data-w-col="reset">Voltar ao padrão</button></div>`
    : ""; // prettier-ignore
  const rows = shown
    .map((it, rank) => {
      const r = an.items[it.sym];
      const q = quoteFor(it.sym);
      const price = q?.p > 0 ? q.p : (r?.price ?? null);
      const day = q?.p > 0 && q?.pc > 0 ? q.p / q.pc - 1 : null; // variação do dia = p / pc (igual em todas as telas)
      const dec = r ? traderDecision(price > 0 ? { ...r, price } : r, { regime: state.snap?.regime, spy: state.prices?.series?.SPY, quantOf }, { gate: true }) : null; // prettier-ignore
      const c = { sym: it.sym, r, price, day, dec, fail: an.fail?.[it.sym], st: stk[it.sym] };
      return `<tr class="click" data-an-sym="${esc(it.sym)}" data-rank="${rank}" tabindex="0">
        <td class="wl-sym"><b>${esc(it.sym)}</b>${nameTip(it.name ?? r?.name)}${it.note ? `<div class="dim wl-note">${esc(it.note)}</div>` : ""}</td>
        ${lay.shown.map((id) => byId[id][2](c)).join("")}
        <td><button class="btn small ghost" data-w-act="del" data-w-sym="${esc(it.sym)}" title="Tirar ${esc(it.sym)} da lista" aria-label="Tirar ${esc(it.sym)} da lista">✕</button></td></tr>`;
    })
    .join("");
  const status = !items.length
    ? ""
    : loadingAn || pending
      ? `<span class="muted">Carregando dados… (análise em lotes de 15${win.intra ? "; barras intraday" : ""})</span>`
      : err
        ? `<span class="muted">Intraday indisponível agora (${esc(err)}); use 8 sem ou 3 meses.</span>`
        : "";
  const prev = parsed
    ? `<div class="wl-prev"><b>${parsed.items.length} ativo(s) reconhecido(s):</b> ${parsed.items.map((x) => esc(x.sym)).join(", ") || "nenhum"}
        ${parsed.aliased.length ? `<div class="dim">Convertidos para o código do Yahoo: ${parsed.aliased.map(([a, b]) => `${esc(a)} → ${esc(b)}`).join(", ")}</div>` : ""}
        ${parsed.ignored.length ? `<div class="dim">Linhas ignoradas: ${esc(parsed.ignored.slice(0, 5).join(" | "))}${parsed.ignored.length > 5 ? "…" : ""}</div>` : ""}
        ${parsed.cut ? `<div class="warn-txt">Limite de ${WATCH_MAX} por lista: ${parsed.cut} ficaram de fora.</div>` : ""}
        <div class="wl-acts"><button class="btn" data-w-act="add" ${parsed.items.length ? "" : "disabled"}>Adicionar a "${esc(L.name)}"</button><button class="btn ghost" data-w-act="replace" ${parsed.items.length ? "" : "disabled"}>Substituir a lista</button><button class="btn ghost" data-w-act="cancel">Cancelar</button></div></div>`
    : "";
  return `<div class="wl-tabs" role="tablist" aria-label="Watchlists">${tabs}<button class="wl-tab wl-new" data-w-act="new" title="Criar uma nova watchlist">＋ Nova lista</button></div>
    <div class="card wl-card">
      <div class="wl-head"><h2>${esc(L.name)}</h2>
        <span class="wl-head-acts">${rsiMenuHtml(L, p)}<button class="btn small ghost" data-w-act="rename">Renomear</button><button class="btn small ghost" data-w-act="drop">Excluir lista</button></span></div>
      <details class="wl-paste"${(pasteOpen ?? !items.length) ? " open" : ""}><summary>Colar ativos ${it("Tickers soltos ou a tabela da watchlist do Investing.com.")}</summary>
        <textarea id="wlInput" rows="4" placeholder="AAPL, MSFT, NVDA, VOO, PETR4&#10;ou copie a tabela da watchlist do Investing (Name, Symbol, Last…) e cole aqui">${esc(draft)}</textarea>
        <div class="wl-acts"><button class="btn" data-w-act="preview">Ler colagem</button>${it(`Códigos dos EUA como no Yahoo; ações da B3 sem sufixo viram .SA (PETR4 → PETR4.SA); VIX → ^VIX, SPX → ^GSPC. Sem limite de ativos por lista (listas grandes demoram mais a carregar); até ${MAX_LISTS} listas.`)}</div>
        ${prev}</details>
      <div class="toolbar wl-bar"><span class="seg" role="group" aria-label="Janela da velocidade">${Object.entries(
        WATCH_WINDOWS,
      )
        .map(
          ([k, w]) =>
            `<button data-setpref="watchWin" data-val="${k}" aria-pressed="${k === wk}">${w.label}</button>`,
        )
        .join(
          "",
        )}</span>${status}<button class="btn small${colsOpen ? " on" : ""}" data-w-col="open" aria-expanded="${colsOpen}" title="Escolher quais colunas aparecem e em que ordem">⚙ Colunas (${lay.order.length - lay.hide.size} de ${lay.order.length})</button></div>
      ${colMenu}
      ${filterBar}
      ${
        items.length && !shown.length
          ? `<div class="card empty">Nenhum ativo da lista passa nos filtros marcados. <button class="btn small ghost" data-w-sig="clear">Limpar filtros</button></div>`
          : items.length
            ? `<div class="tw"><table data-sortable="watch"><thead><tr><th>Ativo</th>${lay.shown.map((id) => byId[id][1]).join("")}<th></th></tr></thead><tbody>${rows}</tbody></table></div>`
            : `<div class="card empty">Lista vazia. Abra <b>Colar ativos</b> acima e cole os tickers ou a tabela do Investing.</div>`
      }
      <p class="note"><b>Estrelas</b> = em quantas das 9 janelas (1, 5, 15 e 30 min, 1, 2, 3, 4 e 5 h) o preço está acima do que era (agora ÷ N minutos de negócio antes: pré, pregão e pós contam, a noite e o fim de semana não; barras de 1 min + cotação ao vivo mais nova). A lista vem ranqueada por estrelas e, no empate, pela <b>resiliência</b> (a menor alta entre as janelas: positiva = sobe em todas). Filtre por <b>estrelas mínimas</b> ou pelas janelas que precisam estar subindo; <b>Colunas</b> mostra, esconde e muda a ordem; o clique no cabeçalho ordena por qualquer coluna (3º clique volta ao ranking). Toque numa linha para ver a análise completa (decisão, escala de preço, motivos). <b>Quadrante e velocidade</b> usam a mesma conta da Rotação relativa da aba Fluxo, cada ativo contra o seu benchmark (S&P 500; ações da B3 contra o Ibovespa), na janela ${esc(win.label.toLowerCase())}: <b>força /${unit}</b> = pontos de força relativa ganhos (+) ou perdidos (−) por ${win.intra ? "hora" : "pregão"} (1 ponto ≈ 1% contra o benchmark); <b>momento</b> = acelerando (+) ou freando (−); <b>velocidade</b> = quanto o ativo andou no gráfico ÷ ritmo típico dos ativos da lista (lento &lt; 0,5x · normal · rápido ≥ 1,5x · muito rápido ≥ 3x). <b>Coluna da sessão</b> (Pré, Pregão ou Pós) = só a sessão que está acontecendo agora em Nova York (● = ao vivo; fora do horário, o último pós): velocidade (× ritmo típico da lista) em barras de 5 min, ↑ força subindo, ↓ caindo; "–" = o ativo não negociou nessa sessão (comum no pré e no pós de ETFs pequenos e nas ações da B3). <b>Filtros</b>: marque quadrante, velocidade ou momento (acelerando = momento positivo) para ver só quem se encaixa; dentro de um grupo vale qualquer um dos marcados, entre grupos valem todos; o clique no cabeçalho continua ordenando. Preço e dia % da cotação ao vivo (dia = preço ÷ fechamento anterior). Decisão e nota como na aba Análise (dados até 10 min). Material educacional; não é recomendação de investimento.</p>
    </div>`;
}

/** Grava as listas , envia para a nuvem e redesenha. */
function setLists(lists, active) {
  state.prefs.watchlists = lists;
  if (active) state.prefs.watchActive = active;
  savePrefs();
  pushLists();
  hooks.render();
}

export function initWatch() {
  // 3º clique no cabeçalho: volta na hora ao ranking por estrelas
  // (o redesenho automático mantém a ordem da tela quando o HTML não muda, então reordena aqui pela posição)
  document.addEventListener("tt-reset", () => {
    const body = document.querySelector('table[data-sortable="watch"] tbody');
    if (!body) return;
    [...body.rows]
      .sort((a, b) => a.dataset.rank - b.dataset.rank)
      .forEach((r) => body.appendChild(r));
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "wlInput") draft = e.target.value;
  });
  document.addEventListener(
    "toggle",
    (e) => {
      if (e.target.classList?.contains("wl-paste")) pasteOpen = e.target.open;
    },
    true,
  );
  // captura: o ✕ da linha não abre a análise (a linha inteira abre)
  document.addEventListener(
    "click",
    (e) => {
      const t = e.target.closest(
        "[data-w-act],[data-w-tab],[data-w-f],[data-w-sig],[data-w-s],[data-w-col]",
      );
      if (!t) return;
      const p = state.prefs;
      if (t.dataset.wSig) {
        e.stopPropagation();
        const cur = Array.isArray(p.watchSig) ? p.watchSig : [];
        const id = t.dataset.wSig;
        p.watchSig =
          id === "clear" ? [] : cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
        if (id === "clear") {
          p.watchStreak = normStreakFilter(null);
          p.watchCorr = "";
          p.watchFlat = "false";
          p.watchNeedle = "false";
          p.watchRsiEntry = "false";
          for (const k of Object.values(RSI4_PREF)) p[k] = "";
        }
        savePrefs();
        return hooks.render();
      }
      if (t.dataset.wS) {
        e.stopPropagation();
        const sf = normStreakFilter(p.watchStreak);
        const [k, v] = t.dataset.wS.split(":");
        if (k === "min") sf.min = sf.min === Number(v) ? 0 : Number(v);
        else sf.win = sf.win.includes(v) ? sf.win.filter((w) => w !== v) : [...sf.win, v];
        p.watchStreak = sf;
        savePrefs();
        return hooks.render();
      }
      if (t.dataset.wCol) {
        e.stopPropagation();
        const [k, id, dir] = t.dataset.wCol.split(":");
        if (k === "open") colsOpen = !colsOpen;
        else if (k === "reset") p.watchCols = null;
        else {
          const ids = [...document.querySelectorAll("[data-w-col^='toggle:']")].map((b) =>
            b.dataset.wCol.slice(7),
          );
          const lay = colLayout(ids, p.watchCols);
          if (k === "toggle") lay.hide.has(id) ? lay.hide.delete(id) : lay.hide.add(id);
          p.watchCols = {
            order: k === "move" ? moveCol(lay.order, id, Number(dir)) : lay.order,
            hide: [...lay.hide],
            v: 2,
          };
        }
        savePrefs();
        return hooks.render();
      }
      if (t.dataset.wF) {
        e.stopPropagation();
        p.watchFilter = t.dataset.wF === "clear" ? normFilter(null) : toggleFilter(p.watchFilter, t.dataset.wF); // prettier-ignore
        savePrefs();
        return hooks.render();
      }
      const lists = watchLists(p);
      const L = activeList(p);
      if (t.dataset.wTab) {
        parsed = null;
        pasteOpen = null;
        return setLists(lists, t.dataset.wTab);
      }
      const act = t.dataset.wAct;
      e.stopPropagation(); // só este controle reage (nem a linha, nem outros atalhos)
      if (act === "del") {
        return setLists(lists.map((l) => (l.id === L.id ? removeItem(l, t.dataset.wSym) : l)));
      }
      if (act === "new") {
        const name = globalThis.prompt?.("Nome da nova watchlist:", `Lista ${lists.length + 1}`);
        if (name == null) return;
        const next = newList(lists, name);
        if (!next) return globalThis.alert?.(`Limite de ${MAX_LISTS} listas: exclua uma antes de criar outra.`); // prettier-ignore
        parsed = null;
        pasteOpen = null; // lista nova (vazia): a caixa de colar abre sozinha
        return setLists(next, next.at(-1).id);
      }
      if (act === "rename") {
        const name = globalThis.prompt?.("Novo nome da lista:", L.name);
        if (name == null) return;
        return setLists(renameList(lists, L.id, name));
      }
      if (act === "drop") {
        if (!globalThis.confirm?.(`Excluir a watchlist "${L.name}" (${L.syms.length} ativos)?`)) return; // prettier-ignore
        const next = deleteList(lists, L.id);
        return setLists(next, next[0].id);
      }
      if (act === "preview") {
        draft = document.getElementById("wlInput")?.value ?? draft;
        parsed = parseWatchlist(draft);
        return hooks.render();
      }
      if (act === "cancel") {
        parsed = null;
        return hooks.render();
      }
      if ((act === "add" || act === "replace") && parsed?.items.length) {
        const items = parsed.items;
        parsed = null;
        draft = "";
        pasteOpen = false;
        return setLists(lists.map((l) => (l.id === L.id ? mergeItems(l, items, { replace: act === "replace" }) : l))); // prettier-ignore
      }
    },
    true,
  );
}
