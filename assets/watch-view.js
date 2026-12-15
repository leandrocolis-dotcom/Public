// Carteira › Watchlist (desde 02/12/2026; antes em Mercados › Offshore e Onshore): abas de listas como no Investing.com, colagem de
// tickers ou da tabela do Investing, e uma tabela com preço, dia, decisão do trader, nota, confiança e a velocidade
// do fluxo (quadrante, intensidade, força e momento contra o benchmark). Contas puras em watchlist.js.
import { MAX_LISTS, SESS_LABEL, WATCH_MAX, activeList, currentSession, itemsOf, benchOf, deleteList, mergeItems, newList, parseWatchlist, removeItem, renameList, watchLists } from "./watchlist.js"; // prettier-ignore
import { latestSessionSpeeds } from "./speed-learn.js";
import { an, ensureAnalysis } from "./analysis-data.js";
import { betaOf, corrOf, loadReturns } from "./correl.js";
import { traderDecision } from "./decision.js";
import { quantOf } from "./quant-view.js";
import { sessionInfo } from "./ta-signals.js";
import { latestQuote, quoteOf } from "./asset-pop.js";
import { fetchQuotes, want } from "./quote-hub.js";
import { mkt } from "./market.js";
import { barsKey, seriesAnywhere, useBars } from "./bars-hub.js";
import { accelAt, accelSignal } from "./accel.js";
import { strongTrend } from "./strong-trend.js";
import { slopeOf } from "./slope.js";
import { rsiDaily } from "./watch-rsi.js";
import { rsiFramesOf } from "./rsi-calc.js";
import { escRead } from "./escadinha.js";
import { RSI_GROUPS, listGroups, rsiListApply } from "./rsi-watch.js";
import { usSession } from "./sessions.js";
import { nyClock } from "./sessions.js";
import { sideways } from "./sideways.js";
import { NEEDLE, needleScore } from "./needle.js";
import { surfCmp, surfRead } from "./surf-motor.js";
import { barIndex } from "./strong-trend.js";
import { esc, num, signed } from "./format.js";
import { hooks, savePrefs, state } from "./state.js";
import { pushLists } from "./cloud-sync.js";
import { it, nameTip } from "./info-tips.js";
import { STREAK_WINDOWS, normStreakFilter, passStreak, starsTxt, streakFilterOn, streakOf, streakRank } from "./streak.js"; // prettier-ignore
import { COL_GROUPS, colNeeds, colsLayout, dropCol, setCols } from "./watch-cols.js";

const TTL = 10 * 60_000;
let loadingAn = false;
let parsed = null; // prévia da colagem { items, ignored, aliased, cut }
let draft = ""; // texto colado (sobrevive ao redesenho automático)
let pasteOpen = null; // caixa "Colar ativos" aberta? (null = automático: aberta com a lista vazia)
let openDd = null; // menu suspenso aberto ("cols", "filt" ou "rsi"): sobrevive ao redesenho automático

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

// barras pela central (revalida na virada da barra); `wait` conta os lotes ainda sem resposta (linha de status)
const rerender = () => hooks.render();
let wait = 0;
function bars(symbols, win) {
  const e = useBars(barsKey({ symbols, win }), { bg: true, onUpdate: rerender });
  if (!e?.data && !e?.err) wait++;
  return e;
}
/** Barras intraday (com o benchmark) em lotes de até 39 ativos. */
function loadIntra(syms, bench, src) {
  const out = [];
  for (let i = 0; i < syms.length; i += 39) out.push(bars([...syms.slice(i, i + 39), bench], src));
  return out;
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
    const e = bars(syms.slice(k, k + 40), "hour");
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
    const e = bars(syms.slice(k, k + 40), "trend");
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
const ESC_TIP =
  "Escadinha: sobe em 1, 5, 15 e 30 min nas barras de 1 min fechadas (pré, pregão e pós); desliga com 15 e 30 min caindo. 🪜 + hora (Brasília) em que ligou; N★ = janelas da escada (1 min a 5 h) subindo agora. Mesma regra da aba IFR (que avisa 1 vez por sessão, com o QQQ a favor). Só descreve o movimento: não é sinal de compra aprovado.";
/** Célula da escadinha: 🪜 HH:MM (Brasília) ligada, N★ apagada, – sem barras. */
function escCell(e, sym) {
  if (/\.SA$|^\^/.test(sym)) return `<td class="dim" title="Escadinha: só ativos dos EUA">–</td>`;
  if (!e || (e.stars == null && !e.on)) return `<td class="dim">–</td>`;
  if (e.on) {
    const hm = e.onAt ? new Date(e.onAt * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : ""; // prettier-ignore
    const why =
      e.mkt === true
        ? "com o QQQ a favor"
        : e.mkt === false
          ? "com o QQQ contra (a aba IFR não avisa)"
          : "sem barra do QQQ naquele minuto";
    return `<td class="wl-esc on"><span class="tt" role="button" tabindex="0" title="Subindo em escadinha desde ${hm}, ${why}.">🪜 <small>${hm}</small></span></td>`;
  }
  return `<td class="dim wl-esc">${e.stars ?? "–"}★</td>`;
}
/** Barras (win=rsix de 5 min ou m1 de 1 min) dos ativos dos EUA; reaproveita o que outra tela já baixou. */
function rsixFor(syms, win = "rsix") {
  const own = syms.filter((s) => !/\.SA$|^\^/.test(s));
  // ativo que a aba IFR (ou outro lote) já baixou não é pedido de novo
  const have = Object.fromEntries(own.map((s) => [s, seriesAnywhere(s, win)]).filter((x) => x[1]));
  const need = own.filter((s) => !have[s]);
  const got = { ...have };
  for (let k = 0; k < need.length; k += 40)
    Object.assign(got, bars(need.slice(k, k + 40), win)?.data?.series ?? {});
  return got;
}
/**
 * IFR 14 de 5 min pelo motor ÚNICO do IFR inteligente (rsiFramesOf, o mesmo da Alocação e do gráfico do ativo):
 * barras de 5 min de win=rsix, só fechadas; no pregão só o regular, fora dele com o pré/pós. Sem barras de 1 min.
 */
function rsi5For(got) {
  const nowS = Math.floor(Date.now() / 1000);
  const ses = usSession(Date.now());
  const out = {};
  {
    for (const [s, s5] of Object.entries(got)) {
      const fr = rsiFramesOf(s5, null, nowS, { regular: ses !== "closed", ext: ses !== "open" });
      const f = fr?.m5;
      out[s] = f?.ok ? { v: f.value, live: f.live, stale: !!f.stale, at: f.lastEnd } : { why: f?.reason ?? "sem barras" }; // prettier-ignore
    }
  }
  return out;
}
/** Menu "Avisos do IFR" da lista: marca os tipos de aviso que ESTA lista pode disparar (prefs.rsiLists). */
function rsiMenuHtml(L, p) {
  const sel = listGroups(p.rsiLists, L.id);
  const items = RSI_GROUPS.map((g) => `<label class="wl-dd-it"><input type="checkbox" data-rsil="${g.id}" data-rsil-list="${esc(L.id)}"${sel.includes(g.id) ? " checked" : ""}> ${esc(g.label)}</label>`).join(""); // prettier-ignore
  const tip =
    "Escolha quais avisos do IFR inteligente esta lista dispara (notificação do sistema, só com o app aberto e no pregão regular). Marque quantos quiser; nenhum marcado = a lista não avisa. Um ativo em várias listas avisa a união dos tipos. A chave geral 'Avisos' em Carteira › Alocação › IFR inteligente silencia tudo.";
  return `<details class="wl-dd" data-dd="rsi"${openDd === "rsi" ? " open" : ""} data-keep><summary title="${esc(tip)}">🔔 Avisos do IFR <b data-rsil-n>${sel.length ? `(${sel.length})` : "(nenhum)"}</b></summary><div class="wl-dd-box" role="group" aria-label="Tipos de aviso do IFR desta lista">${items}</div></details>`; // prettier-ignore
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
  // toque fora fecha o menu; abrir um fecha os outros (o evento toggle atualiza o estado guardado)
  document.addEventListener("click", (e) => {
    const inside = e.target.closest?.(".wl-dd");
    for (const d of document.querySelectorAll(".wl-dd[open]")) if (d !== inside) d.open = false;
  });
  document.addEventListener(
    "toggle",
    (e) => {
      const id = e.target?.classList?.contains("wl-dd") ? e.target.dataset.dd : null;
      if (!id) return;
      if (e.target.open) openDd = id;
      else if (openDd === id) openDd = null;
    },
    true,
  );
  // marcar/desmarcar coluna no menu Colunas
  document.addEventListener("change", (e) => {
    const c = e.target.closest?.("[data-wcol]");
    if (!c) return;
    state.prefs.watchCols = setCols(state.prefs.watchCols, [c.dataset.wcol], c.checked);
    savePrefs();
    hooks.render();
  });
}
const RSI_TIP =
  "IFR 14 de 5 min pelo MESMO motor do IFR inteligente (Carteira › Alocação) e do gráfico do ativo: barras de 5 min fechadas do pregão regular, 5 pregões de aquecimento. * = valor da barra ainda aberta (muda até fechar). Acima de 70 = sobrecompra; abaixo de 30 = sobrevenda. Leitura, não ordem.";
const RSID_TIP =
  "IFR 14 diário: fechamentos dos últimos pregões com o preço ao vivo no lugar do fechamento de hoje. Conta própria (fora do motor do IFR inteligente, que é intradiário); serve de pano de fundo.";
const rsiTone = (v) => (v >= 70 ? "dn" : v <= 30 ? "up" : "");
const hm = (t) => (t ? new Date(t * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/New_York" }) : ""); // prettier-ignore
function rsiCell(x) {
  if (!x) return `<td class="num"><span class="dim">…</span></td>`;
  if (!Number.isFinite(x.v)) return `<td class="num"><span class="dim" title="${esc(x.why ?? "sem dados")}">–</span></td>`; // prettier-ignore
  const live = Number.isFinite(x.live) && Math.round(x.live) !== Math.round(x.v) ? ` <small class="muted" title="Barra ainda aberta">${Math.round(x.live)}*</small>` : ""; // prettier-ignore
  const tip = `IFR 14 (5 min) da barra fechada às ${hm(x.at)} de NY${x.stale ? " · desatualizado" : ""}${x.v >= 70 ? " · sobrecompra" : x.v <= 30 ? " · sobrevenda" : ""}`; // prettier-ignore
  return `<td class="num" data-sort="${x.v.toFixed(1)}" title="${esc(tip)}"><b class="${x.stale ? "dim" : rsiTone(x.v)}">${Math.round(x.v)}</b>${live}</td>`; // prettier-ignore
}
function rsidCell(d) {
  if (!Number.isFinite(d)) return `<td class="num"><span class="dim" title="Sem histórico diário">–</span></td>`; // prettier-ignore
  return `<td class="num" data-sort="${d.toFixed(1)}"><span class="${rsiTone(d)}">${Math.round(d)}</span></td>`;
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
  const items = itemsOf(L);
  const syms = items.map((x) => x.sym);
  const usSyms = syms.filter((s) => !/\.SA$|^\^/.test(s));
  wait = 0;
  // filtros (prefs) e colunas à vista decidem o que é buscado: coluna escondida não pede nada à API
  const sigs = Array.isArray(p.watchSig) ? p.watchSig : [];
  const sf = normStreakFilter(p.watchStreak);
  const sOn = streakFilterOn(sf);
  const corMax = Number(p.watchCorr) || 0; // 0 = qualquer; 2 = até Baixa; 3 = até Média
  const hideFlat = p.watchFlat === "true";
  const onlyTop = p.watchNeedle === "true";
  const escF = p.watchEsc === "on" || p.watchEsc === "off" ? p.watchEsc : "";
  const nFilt = [sigs.length > 0, sOn, corMax > 0, hideFlat, onlyTop, !!escF].filter(
    Boolean,
  ).length;
  const lay = colsLayout(p.watchCols);
  const need = colNeeds(lay.shown, { streak: sOn, needle: onlyTop, flat: hideFlat, acc: sigs.length > 0, corr: corMax > 0, esc: !!escF }); // prettier-ignore
  const show = new Set(lay.shown);
  if (items.length) {
    loadQuotes(syms);
    if (need.analysis) loadAnalysis([...syms, ...(usSyms.length ? ["SPY"] : [])]);
  }
  const ss = need.sess && items.length ? sessionsFor(items) : { by: { pre: {}, reg: {}, post: {} }, iso: {} }; // prettier-ignore
  const acc = need.acc ? accelFor(usSyms) : {};
  const trd = need.trend && usSyms.length ? strongFor([...new Set([...usSyms, "SPY"])]) : {};
  const stk = need.streak && items.length ? streaksFor(items) : {};
  const rx = need.rsi || need.esc ? rsixFor(usSyms) : {};
  const r5 = need.rsi ? rsi5For(rx) : {};
  // escadinha: mesma regra da aba IFR (barras de 1 min fechadas + QQQ; estrelas nas de 5 min + preço de agora)
  const nowS = Math.floor(Date.now() / 1000);
  const m1 = need.esc && usSyms.length ? rsixFor([...new Set([...usSyms, "QQQ"])], "m1") : {};
  const escR = !need.esc
    ? {}
    : Object.fromEntries(
        usSyms.map((s) => {
          const q = latestQuote(quoteFor(s));
          const live = q?.p > 0 ? { px: q.p, at: q.t ?? null } : null;
          return [
            s,
            rx[s] || m1[s]
              ? escRead(rx[s] ?? null, nowS, live, m1[s] ?? null, m1.QQQ ?? null)
              : null,
          ];
        }),
      );
  const cur = currentSession(Date.now() / 1000, sessionInfo);
  const SESS_TIP = { pre: "pré-mercado (4h–9h30 de NY)", reg: "pregão regular (9h30–16h de NY)", post: "pós-mercado (16h–20h de NY)" }; // prettier-ignore
  const sessHead = `<th class="num" data-col="sess" title="Velocidade no ${SESS_TIP[cur.id]}${cur.live ? ", até agora" : ", última sessão encerrada"}, contra o benchmark">${cur.live ? "● " : ""}${SESS_LABEL[cur.id]} ${isoBR(ss.iso[cur.id])}</th>`; // prettier-ignore
  if (show.has("corr") || corMax) loadReturns();
  const corr = show.has("corr") || corMax ? Object.fromEntries(items.map((it) => [it.sym, corrOf(it.sym, an.items[it.sym]?.series)])) : {}; // prettier-ignore
  const corLvl = (c) => (c && !c.held ? Number(c.label[0]) : null);
  const spyBars = trd.SPY?.bars ?? null;
  const needle =
    show.has("needle") || onlyTop
      ? Object.fromEntries(
          items.map((it) => {
            const d = trd[it.sym]?.bars;
            if (!d?.c?.length) return [it.sym, null];
            const last = d.t.at(-1);
            const nyMin = last ? nyClock(last * 1000).min : null;
            const adv = d.vcum?.[77] > 0 ? d.vcum[77] * d.c.at(-1) : null;
            return [it.sym, needleScore({ day: d, spy: it.sym === "SPY" ? null : spyBars, beta: betaOf(it.sym, an.items[it.sym]?.series), nyMin, adv })]; // prettier-ignore
          }),
        )
      : {};
  // motor Surf (plano v2): tendência de 3 h aprovada + contexto diário em sombra + stop de referência
  const todayNY = nyClock(Date.now()).date;
  const closesFor = (ser, day) => (ser?.close?.length && day ? ser.close.filter((_, i) => String(ser.dates?.[i] ?? "").slice(0, 10) < day) : null); // prettier-ignore
  const priorCloses = (ser) => closesFor(ser, todayNY);
  const spyD = priorCloses(an.items.SPY?.series);
  const surf = !show.has("surf")
    ? {}
    : Object.fromEntries(
        items.map((it) => {
          const d = trd[it.sym]?.bars;
          const q = quoteOf(it.sym);
          const spreadBp = q?.b > 0 && q?.a > 0 ? ((q.a - q.b) / ((q.a + q.b) / 2)) * 1e4 : null;
          const adv = d?.vcum?.[77] > 0 ? d.vcum[77] * d.c.at(-1) : null;
          const nowMin = nyClock(Date.now()).min;
          const live = d?.date === todayNY && nowMin >= 9 * 60 + 30 && nowMin <= 15 * 60;
          // fora do horário do motor: a última leitura do pregão (até 15:00 NY), marcada com a data
          const cut = !d?.c?.length || live ? d?.c ?? null : d.c.filter((_, i) => nyClock(d.t[i] * 1000).min < 15 * 60); // prettier-ignore
          const prior = closesFor(
            an.items[it.sym]?.series,
            d?.date === todayNY ? todayNY : d?.date,
          );
          const x = surfRead({ c: cut, nyMin: live ? nowMin : 15 * 60, adv, spreadBp: live ? spreadBp : null, closesD: prior, spyD: d?.date === todayNY ? spyD : closesFor(an.items.SPY?.series, d?.date) }); // prettier-ignore
          return [it.sym, !live && d?.c?.length ? { ...x, closed: d.date } : x];
        }),
      );
  const shown = items
    .filter((it) => !onlyTop || needle[it.sym]?.agulha)
    .filter((it) => !hideFlat || trd[it.sym]?.side?.level !== "lateral")
    .filter((it) => !corMax || (corLvl(corr[it.sym]) != null && corLvl(corr[it.sym]) <= corMax))
    .filter((it) => !sigs.length || sigs.includes(acc[it.sym]?.sig))
    .filter((it) => !sOn || passStreak(stk[it.sym], sf))
    .filter(
      (it) =>
        !escF || (escF === "on" ? !!escR[it.sym]?.on : escR[it.sym] != null && !escR[it.sym].on),
    )
    .map((it, i) => ({ it, i }))
    .sort(
      (x, y) =>
        surfCmp(surf[x.it.sym], surf[y.it.sym]) ||
        (needle[y.it.sym]?.nota ?? -1) - (needle[x.it.sym]?.nota ?? -1) ||
        streakRank(stk[x.it.sym], stk[y.it.sym]) ||
        x.i - y.i,
    )
    .map((x) => x.it);

  // --- menu Filtros (suspenso; cada grupo numa linha) ---
  const chip = (id) => `<button class="wl-chip" data-w-sig="${id}" aria-pressed="${sigs.includes(id)}">${esc(ACC_TXT[id][0])}</button>`; // prettier-ignore
  const sChip = (key, label, on) => `<button class="wl-chip" data-w-s="${esc(key)}" aria-pressed="${on}">${esc(label)}</button>`; // prettier-ignore
  const fRow = (label, tip, body) => `<div class="wl-grp"><span class="wl-grp-l"${tip ? ` title="${esc(tip)}"` : ""}>${label}</span><span class="wl-grp-o">${body}</span></div>`; // prettier-ignore
  const filtBox = [
    fRow("Estrelas mínimas", "Em quantas das 9 janelas (1 min a 5 h) o ativo está subindo", STREAK_WINDOWS.map((w, i) => sChip(`min:${i + 1}`, `≥ ${i + 1}★`, sf.min === i + 1)).join("")), // prettier-ignore
    fRow("Subindo em", "Só quem está subindo em TODAS as janelas marcadas", STREAK_WINDOWS.map((w) => sChip(`win:${w.id}`, w.label, sf.win.includes(w.id))).join("")), // prettier-ignore
    fRow(
      "Aceleração",
      ACC_TIP,
      ["entrar", "segurar", "sair", "repique", "aguardar"].map(chip).join(""),
    ),
    fRow("Correl. carteira", "Correlação dos retornos diários (~120 pregões) com a sua carteira, em 5 níveis (1 = menos correlacionado). Só os que diversificam", [["2", "Até baixa (1–2)"], ["3", "Até média (1–3)"]].map(([v, l]) => `<button class="wl-chip" data-setpref="watchCorr" data-val="${corMax === Number(v) ? "" : v}" aria-pressed="${corMax === Number(v)}">${l}</button>`).join("")), // prettier-ignore
    fRow("Escadinha", ESC_TIP, [["on", "🪜 Subindo em escadinha"], ["off", "Sem escadinha"]].map(([v, l]) => `<button class="wl-chip" data-setpref="watchEsc" data-val="${escF === v ? "" : v}" aria-pressed="${escF === v}">${l}</button>`).join("")), // prettier-ignore
    fRow("Nota 0–10", NEEDLE_TIP, `<button class="wl-chip" data-setpref="watchNeedle" data-val="${onlyTop ? "false" : "true"}" aria-pressed="${onlyTop}">Só agulhas 🎯</button>`), // prettier-ignore
    fRow("Lateral", SIDE_TIP, `<button class="wl-chip" data-setpref="watchFlat" data-val="${hideFlat ? "false" : "true"}" aria-pressed="${hideFlat}">Esconder laterais</button>`), // prettier-ignore
  ].join("");
  const filtMenu = `<details class="wl-dd wl-dd-l" data-dd="filt"${openDd === "filt" ? " open" : ""} data-keep><summary>Filtros <b>${nFilt ? `(${nFilt})` : ""}</b> ▾</summary><div class="wl-dd-box wl-grid" role="group" aria-label="Filtros da lista">${filtBox}<div class="wl-dd-foot"><button class="btn small ghost" data-w-sig="clear" ${nFilt ? "" : "disabled"}>Limpar filtros</button></div></div></details>`; // prettier-ignore

  // --- menu Colunas (suspenso; cada grupo numa linha, marque as que quer ver) ---
  const colBox = COL_GROUPS.map((g) => {
    const on = g.cols.filter(([id]) => show.has(id)).length;
    const st = on === g.cols.length ? "true" : on ? "mixed" : "false";
    const opts = g.cols.map(([id, l]) => `<label class="wl-ck"><input type="checkbox" data-wcol="${id}"${show.has(id) ? " checked" : ""}><span>${esc(l)}</span></label>`).join(""); // prettier-ignore
    return `<div class="wl-grp"><button class="wl-grp-l wl-grp-b" data-wcolg="${g.id}" aria-pressed="${st}" title="${on === g.cols.length ? "Esconder" : "Mostrar"} todas de ${esc(g.label)}">${esc(g.label)}</button><span class="wl-grp-o">${opts}</span></div>`; // prettier-ignore
  }).join("");
  const colMenu = `<details class="wl-dd wl-dd-l" data-dd="cols"${openDd === "cols" ? " open" : ""} data-keep><summary>⚙ Colunas <b>(${lay.shown.length})</b> ▾</summary><div class="wl-dd-box wl-grid" role="group" aria-label="Colunas visíveis">${colBox}<div class="wl-dd-foot"><span class="muted small">Para mudar a ordem, arraste o título da coluna na tabela.</span><button class="btn small ghost" data-wcolg="reset">Voltar ao padrão</button></div></div></details>`; // prettier-ignore

  const tabs = lists
    .map(
      (l) =>
        `<button class="wl-tab" data-w-tab="${esc(l.id)}" aria-pressed="${l.id === L.id}">📋 ${esc(l.name)} <span class="dim">${l.syms.length}</span></button>`,
    ) // prettier-ignore
    .join("");
  const chCell = (x) => `<td class="num ${cls(x)}">${x == null ? "–" : pctTxt(x)}</td>`;
  const th = (id, html, extra = "") => `<th data-col="${id}"${extra}>${html}</th>`;
  // colunas: id → [cabeçalho, célula(ctx)]; ordem e visibilidade em prefs.watchCols (watch-cols.js)
  const COLS = {
    surf: [th("surf", "Surf", ` title="${esc(SURF_TIP)}"`), (c) => surfCell(surf[c.sym])],
    price: [th("price", "Preço", ` class="num"`), (c) => `<td class="num">${c.price > 0 ? num(c.price, c.price < 10 ? 4 : 2) : "–"}</td>`],
    day: [th("day", "Dia %", ` class="num"`), (c) => `<td class="num ${cls(c.day)}">${pctTxt(c.day)}</td>`],
    esc: [th("esc", "Escadinha", ` title="${esc(ESC_TIP)}"`), (c) => escCell(escR[c.sym], c.sym)],
    needle: [th("needle", "Nota 0–10", ` class="num" title="${esc(NEEDLE_TIP)}"`), (c) => needleCell(needle[c.sym])],
    stars: [th("stars", "Estrelas", ` title="Em quantas das 9 janelas (1 min a 5 h) o ativo está subindo"`), (c) => `<td class="wl-stars s${c.st?.stars ?? 0}">${c.st ? starsTxt(c.st.stars) : "–"}</td>`],
    ...Object.fromEntries(STREAK_WINDOWS.map((w) => [w.id, [th(w.id, w.label, ` class="num" title="Variação do preço nos últimos ${w.label} (agora ÷ ${w.label} antes)"`), (c) => chCell(c.st?.ch?.[w.id])]])),
    res: [th("res", "Resiliência", ` class="num" title="A menor variação entre as 9 janelas. Positiva = sobe em todas"`), (c) => chCell(c.st?.res)],
    rsi: [th("rsi", "IFR 14", ` class="num" title="${esc(RSI_TIP)}"`), (c) => rsiCell(r5[c.sym] ?? (/\.SA$|^\^/.test(c.sym) ? { why: "IFR do motor: só ativos dos EUA" } : null))],
    rsid: [th("rsid", "IFR diário", ` class="num" title="${esc(RSID_TIP)}"`), (c) => rsidCell(rsiDaily(priorCloses(an.items[c.sym]?.series), c.price))],
    acc: [th("acc", "Aceleração", ` title="${esc(ACC_TIP)}"`), (c) => `<td class="wl-acc">${accCell(acc[c.sym])}</td>`],
    slope: [th("slope", "Inclinação", ` class="num" title="${esc(SL_TIP)}"`), (c) => slopeCell(trd[c.sym])],
    side: [th("side", "Lateral", ` class="num" title="${esc(SIDE_TIP)}"`), (c) => sideCell(trd[c.sym])],
    stop: [th("stop", "Stop móvel", ` class="num" title="O mais próximo entre o VWAP do pregão e a borda da faixa de ruído; fechou do outro lado, saia"`), (c) => `<td class="num">${strongStop(trd[c.sym])}</td>`],
    sess: [sessHead, (c) => `<td class="num wl-sess">${sessCell(ss.by[cur.id][c.sym])}</td>`],
    dec: [th("dec", "Decisão"), (c) => `<td>${c.dec?.now ? `<span class="tag ${c.dec.now.tone}">${esc(c.dec.now.label)}</span>` : c.r ? `<span class="dim">sem decisão</span>` : `<span class="dim">${c.fail ? esc(c.fail).slice(0, 30) : "carregando…"}</span>`}</td>`],
    score: [th("score", "Nota", ` class="num"`), (c) => `<td class="num">${Number.isFinite(c.r?.score) ? Math.round(c.r.score) : "–"}</td>`],
    conf: [th("conf", "Confiança"), (c) => `<td>${esc(c.dec?.final?.conf ?? c.r?.confidence ?? "–")}</td>`],
    corr: [th("corr", "Correl. carteira", ` class="num" title="Correlação dos retornos diários (~120 pregões) com a sua carteira. Nível 1–5 = quintil entre ~1.000 ativos (1 = menos correlacionado)"`), (c) => { const x = corr[c.sym]; return `<td class="num" data-sort="${x ? x.rho.toFixed(3) : ""}">${x ? `<span class="tag ${x.tone}">${x.arrow ? `${x.arrow} ` : ""}${esc(x.label)}</span><div class="muted small">ρ ${num(x.rho, 2)}</div>` : `<span class="dim">–</span>`}</td>`; }],
    sector: [th("sector", "Setor / tipo"), (c) => `<td class="muted">${esc((c.r?.sector ?? c.r?.type ?? "").slice(0, 22) || "–")}</td>`],
    bench: [th("bench", "Contra"), (c) => `<td class="muted">${esc(benchOf(c.sym) === "SPY" ? "S&P 500" : "Ibovespa")}</td>`],
  }; // prettier-ignore
  const needDec = show.has("dec") || show.has("conf");
  // no computador a tabela rola de lado (com o ativo fixo à esquerda) em vez de virar blocos: o título fica à vista
  // para ordenar e arrastar; no celular estreito segue a regra geral (blocos com o nome da coluna)
  const wide = typeof window === "undefined" || window.innerWidth > 700;
  const rows = shown
    .map((it, rank) => {
      const r = an.items[it.sym];
      const q = latestQuote(quoteFor(it.sym)); // pré/pós/noite mais novo que o regular (igual à janela do ativo)
      const price = q?.p > 0 ? q.p : (r?.price ?? null);
      const day = q?.p > 0 && q?.pc > 0 ? q.p / q.pc - 1 : null; // variação do dia = p / pc (igual em todas as telas)
      const dec = needDec && r ? traderDecision(price > 0 ? { ...r, price } : r, { regime: state.snap?.regime, spy: state.prices?.series?.SPY, quantOf }, { gate: true }) : null; // prettier-ignore
      const c = { sym: it.sym, r, price, day, dec, fail: an.fail?.[it.sym], st: stk[it.sym] };
      return `<tr class="click" data-an-sym="${esc(it.sym)}" data-rank="${rank}" tabindex="0">
        <td class="wl-sym"><b>${esc(it.sym)}</b>${nameTip(it.name ?? r?.name)}${it.note ? `<div class="dim wl-note">${esc(it.note)}</div>` : ""}</td>
        ${lay.shown.map((id) => COLS[id][1](c)).join("")}
        <td><button class="btn small ghost" data-w-act="del" data-w-sym="${esc(it.sym)}" title="Tirar ${esc(it.sym)} da lista" aria-label="Tirar ${esc(it.sym)} da lista">✕</button></td></tr>`;
    })
    .join("");
  const status = !items.length
    ? ""
    : loadingAn || wait
      ? `<span class="muted small">Carregando… ${wait ? `${wait} lote${wait > 1 ? "s" : ""} de barras` : "análise"}</span>`
      : "";
  const count = nFilt
    ? `<span class="small"><b>${shown.length} de ${items.length}</b> <button class="btn small ghost" data-w-sig="clear">Limpar</button></span>`
    : "";
  const prev = parsed
    ? `<div class="wl-prev"><b>${parsed.items.length} ativo(s) reconhecido(s):</b> ${parsed.items.map((x) => esc(x.sym)).join(", ") || "nenhum"}
        ${parsed.aliased.length ? `<div class="dim">Convertidos para o código do Yahoo: ${parsed.aliased.map(([a, b]) => `${esc(a)} → ${esc(b)}`).join(", ")}</div>` : ""}
        ${parsed.ignored.length ? `<div class="dim">Linhas ignoradas: ${esc(parsed.ignored.slice(0, 5).join(" | "))}${parsed.ignored.length > 5 ? "…" : ""}</div>` : ""}
        ${parsed.cut ? `<div class="warn-txt">Limite de ${WATCH_MAX} por lista: ${parsed.cut} ficaram de fora.</div>` : ""}
        <div class="wl-acts"><button class="btn" data-w-act="add" ${parsed.items.length ? "" : "disabled"}>Adicionar a "${esc(L.name)}"</button><button class="btn ghost" data-w-act="replace" ${parsed.items.length ? "" : "disabled"}>Substituir a lista</button><button class="btn ghost" data-w-act="cancel">Cancelar</button></div></div>`
    : "";
  const HELP =
    "Ranking: Surf (PRONTO primeiro), depois a nota 0–10 e as estrelas, quando essas colunas estão à vista. O clique no título ordena por qualquer coluna (3º clique volta ao ranking); arrastar o título muda a ordem das colunas. Coluna escondida não busca dados (a tela fica mais leve). Toque numa linha para a análise completa. Preço e Dia % da cotação ao vivo (dia = preço ÷ fechamento anterior). Material educacional; não é recomendação de investimento.";
  return `<div class="wl-tabs" role="tablist" aria-label="Watchlists">${tabs}<button class="wl-tab wl-new" data-w-act="new" title="Criar uma nova watchlist">＋ Nova lista</button></div>
    <div class="card wl-card">
      <div class="wl-head"><h2>${esc(L.name)}</h2>
        <span class="wl-head-acts">${rsiMenuHtml(L, p)}<button class="btn small ghost" data-w-act="rename">Renomear</button><button class="btn small ghost" data-w-act="drop">Excluir lista</button></span></div>
      <details class="wl-paste"${(pasteOpen ?? !items.length) ? " open" : ""}><summary>Colar ativos ${it("Tickers soltos ou a tabela da watchlist do Investing.com.")}</summary>
        <textarea id="wlInput" rows="4" placeholder="AAPL, MSFT, NVDA, VOO, PETR4&#10;ou copie a tabela da watchlist do Investing (Name, Symbol, Last…) e cole aqui">${esc(draft)}</textarea>
        <div class="wl-acts"><button class="btn" data-w-act="preview">Ler colagem</button>${it(`Códigos dos EUA como no Yahoo; ações da B3 sem sufixo viram .SA (PETR4 → PETR4.SA); VIX → ^VIX, SPX → ^GSPC. Sem limite de ativos por lista (listas grandes demoram mais a carregar); até ${MAX_LISTS} listas.`)}</div>
        ${prev}</details>
      ${items.length ? `<div class="toolbar wl-bar">${colMenu}${filtMenu}${count}${status}${it(HELP)}</div>` : ""}
      ${
        items.length && !shown.length
          ? `<div class="card empty">Nenhum ativo da lista passa nos filtros marcados. <button class="btn small ghost" data-w-sig="clear">Limpar filtros</button></div>`
          : items.length
            ? `<div class="tw"><table data-sortable="watch" class="wl-t${wide ? " nostk" : ""}"><thead><tr><th>Ativo</th>${lay.shown.map((id) => COLS[id][0]).join("")}<th></th></tr></thead><tbody>${rows}</tbody></table></div>`
            : `<div class="card empty">Lista vazia. Abra <b>Colar ativos</b> acima e cole os tickers ou a tabela do Investing.</div>`
      }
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

/**
 * Arrastar o título da coluna muda a ordem (mouse: clicar e arrastar; dedo: segurar ~0,35 s e arrastar, para não
 * brigar com a rolagem lateral da tabela). Soltar sobre outra coluna põe antes ou depois dela (metade esquerda ou
 * direita); o clique que vem depois de soltar não ordena a tabela.
 */
function initColDrag() {
  let live = false;
  let active = null;
  document.addEventListener(
    "touchmove",
    (e) => {
      if (!live) return;
      e.preventDefault();
      const t = e.touches[0];
      if (t) active?.move({ clientX: t.clientX, clientY: t.clientY, preventDefault() {} });
    },
    { passive: false },
  );
  document.addEventListener("touchend", () => live && active?.up());
  document.addEventListener("contextmenu", (e) => {
    if (live || e.target.closest?.("table.wl-t thead th[data-col]")) e.preventDefault();
  });
  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const th = e.target.closest?.("table.wl-t thead th[data-col]");
    if (!th) return;
    const row = th.parentElement;
    const wrap = th.closest(".tw");
    const id = th.dataset.col;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const touch = e.pointerType === "touch";
    let armed = !touch;
    let moved = false;
    let drop = null; // { th, after }
    let ghost = null;
    const start = () => {
      moved = true;
      live = true;
      th.classList.add("wl-drag");
      ghost = document.createElement("div");
      ghost.className = "wl-ghost";
      ghost.textContent = th.textContent.trim();
      document.body.appendChild(ghost);
    };
    const timer = touch
      ? setTimeout(() => {
          armed = true;
          start();
          navigator.vibrate?.(15);
        }, 350)
      : null;
    const mark = (d) => {
      for (const x of row.querySelectorAll(".wl-drop-l,.wl-drop-r")) x.classList.remove("wl-drop-l", "wl-drop-r"); // prettier-ignore
      drop = d;
      if (d) d.th.classList.add(d.after ? "wl-drop-r" : "wl-drop-l");
    };
    const move = (ev) => {
      if (!armed) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) cleanup(false); // dedo andou antes de segurar: rolagem
        return;
      }
      if (!moved) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
        start();
      }
      ev.preventDefault();
      if (ghost) ghost.style.transform = `translate(${ev.clientX + 12}px, ${ev.clientY - 14}px)`;
      if (wrap) {
        const r0 = wrap.getBoundingClientRect();
        if (ev.clientX < r0.left + 40) wrap.scrollLeft -= 14;
        else if (ev.clientX > r0.right - 40) wrap.scrollLeft += 14;
      }
      const over = [...row.querySelectorAll("th[data-col]")].find((b) => {
        const r = b.getBoundingClientRect();
        return ev.clientX >= r.left && ev.clientX <= r.right;
      });
      if (!over || over === th) return mark(null);
      const r = over.getBoundingClientRect();
      mark({ th: over, after: ev.clientX > r.left + r.width / 2 });
    };
    const cleanup = (done) => {
      active = null;
      clearTimeout(timer);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", cancel);
      th.classList.remove("wl-drag");
      ghost?.remove();
      const d = drop;
      mark(null);
      live = false;
      if (!moved) return;
      // o clique que vem depois de soltar não ordena a tabela
      const stop = (c) => {
        c.stopPropagation();
        c.preventDefault();
      };
      document.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => document.removeEventListener("click", stop, { capture: true }), 400);
      if (done && d) {
        state.prefs.watchCols = dropCol(state.prefs.watchCols, id, d.th.dataset.col, d.after);
        savePrefs();
        hooks.render();
      }
    };
    const up = () => cleanup(true);
    const cancel = () => (live ? null : cleanup(false));
    active = { move, up };
    document.addEventListener("pointermove", move, { passive: false });
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
  });
}

export function initWatch() {
  initColDrag();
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
      const t = e.target.closest("[data-w-act],[data-w-tab],[data-w-sig],[data-w-s],[data-wcolg]");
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
          p.watchEsc = "";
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
      if (t.dataset.wcolg) {
        e.stopPropagation();
        const g = COL_GROUPS.find((x) => x.id === t.dataset.wcolg);
        if (!g)
          p.watchCols = null; // "Voltar ao padrão"
        else {
          const ids = g.cols.map((c) => c[0]);
          const all = ids.every((id) => colsLayout(p.watchCols).shown.includes(id));
          p.watchCols = setCols(p.watchCols, ids, !all);
        }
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
