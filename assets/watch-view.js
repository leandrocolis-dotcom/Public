// Carteira › Watchlist (desde 02/12/2026; antes em Mercados › Offshore e Onshore): abas de listas como no Investing.com, colagem de
// tickers ou da tabela do Investing, e uma tabela com preço, dia, decisão do trader, nota, confiança e a velocidade
// do fluxo (quadrante, intensidade, força e momento contra o benchmark). Contas puras em watchlist.js.
import { MAX_LISTS, SESS_LABEL, WATCH_DEFAULT_WIN, WATCH_MAX, WATCH_WINDOWS, activeList, currentSession, normFilter, toggleFilter, itemsOf, benchOf, dailyTail, deleteList, mergeItems, newList, parseWatchlist, removeItem, renameList, watchLists } from "./watchlist.js"; // prettier-ignore
import { rotationIntraday } from "./rot-intraday.js";
import { latestSessionSpeeds } from "./speed-learn.js";
import { quadrantOf } from "./flow-engine.js";
import { an, ensureAnalysis } from "./analysis-data.js";
import { corrOf, loadReturns } from "./correl.js";
import { traderDecision } from "./decision.js";
import { quantOf } from "./quant-view.js";
import { sessionInfo } from "./ta-signals.js";
import { quoteOf } from "./asset-pop.js";
import { fetchQuotes, want } from "./quote-hub.js";
import { mkt } from "./market.js";
import { barsKey, useBars } from "./bars-hub.js";
import { accelAt, accelSignal } from "./accel.js";
import { strongTrend } from "./strong-trend.js";
import { POST_OPEN, nextPoWant, passPostOpen, postOpenWindows } from "./post-open-trend.js";
import { TREND, trendRead } from "./trend-id.js";
import { nyClock } from "./sessions.js";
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
/** Escada de alta (1 min a 2 h) de cada ativo: barras de 1 min (ou 5 min) com pré/pós + cotação ao vivo mais nova. */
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
const ST_TIP =
  "Tendência forte de 1–2 h (barras de 5 min do pregão de hoje). FORTE = força ≥ 70 de 100, preço fora da faixa de ruído normal daquele horário (média de 14 pregões, Zarattini-Aziz-Barbon 2024) e do lado certo do VWAP. Formando = força ≥ 50. A força soma: faixa de ruído 25, VWAP 15, inclinação da última hora 15, eficiência 15, ADX 10, volume relativo 10, 15 min/60 min/abertura juntos 10. Stop móvel = o mais próximo entre o VWAP e a borda da faixa (saída do artigo); zere até o fechamento. Depois das 15h: tarde para 1 h de tendência. Pré e pós não entram. Estudo (46 pregões, 137 ativos, set–nov/2026, docs/ESTUDO-TENDENCIA-FORTE.md): FORTE ganhou +0,14 p.p. por operação acima da deriva do ativo (líquido de 0,10%, acerto 50%), mas NÃO passou: p 0,31 e a 1ª metade do período perdeu (só a 2ª ganhou). Formando não é entrada (perdeu). Use como filtro, com stop e meta do dia. Modo sombra, não é recomendação.";
const ST_PART = { N: "faixa de ruído", V: "VWAP", T: "inclinação 1 h", E: "eficiência", A: "ADX", R: "volume relativo", M: "3 tempos" }; // prettier-ignore
function strongFor(syms) {
  const out = {};
  for (let k = 0; k < syms.length; k += 40) {
    const e = useBars(barsKey({ symbols: syms.slice(k, k + 40), win: "trend" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
    for (const [s, d] of Object.entries(e?.data?.series ?? {})) {
      const rd = strongTrend(d, { sig: d.sig, vcum: d.vcum }, d.pc);
      out[s] = rd ?? { wait: true, date: d.date };
    }
  }
  return out;
}
function strongCell(x) {
  if (!x) return `<span class="dim">…</span>`;
  if (x.wait) return `<span class="dim tt" title="Sem leitura: precisa de 30 min de pregão e de preço fora da abertura" aria-label="sem leitura">⏳</span>`; // prettier-ignore
  const arrow = x.dir > 0 ? "▲" : "▼";
  const tone = x.dir > 0 ? "up" : "dn";
  const parts = Object.entries(x.parts).map(([k, v]) => `${ST_PART[k]} ${Math.round(v * 100)}%`).join(" · "); // prettier-ignore
  const why = `Força ${Math.round(x.score)} · ${num(x.exc, 1)}σ desde a abertura · volume ${x.rvol ? num(x.rvol, 1) + "x" : "–"} · ${parts}`; // prettier-ignore
  const late = x.late ? ` <span class="dim">tarde</span>` : "";
  if (x.level === "forte") return `<b class="${tone}" title="${esc(why)}">${arrow} FORTE ${Math.round(x.score)}</b>${late}`; // prettier-ignore
  if (x.level === "formando") return `<span class="${tone}" title="${esc(why)}">${arrow} formando ${Math.round(x.score)}</span>${late}`; // prettier-ignore
  return `<span class="dim" title="${esc(why)}">sem (${Math.round(x.score)})</span>`;
}
const strongStop = (x) => (x?.stop && x.level !== "sem" ? num(x.stop, x.stop < 10 ? 3 : 2) : "–");

// Tendência pós-abertura (01/12/2026, assets/post-open-trend.js): preço contra a MÍNIMA dos 30 min iniciais do pregão.
// Usa as mesmas barras de 5 min da tendência forte (win=trend), sem pedido extra.
const PO_TIP =
  'Tendência desde a mínima da abertura, em 4 janelas: referência = menor preço de 9h30 a 10h de NY (não o preço de abertura). Em cada janela, ▲ = acima dessa mínima E subindo nos últimos 10 min, 20 min, 30 min ou 1 h; ▼ = abaixo dela ou sem subir na janela. O % de cada janela é a variação do preço nela; "vs mínima" é a distância até a mínima da abertura. Lê a partir de 10h05 (perto das 10h as janelas maiores comparam com 9h55); fora do pregão mostra a última leitura com a data. Estudo (60 pregões, 147 ativos, set–dez/2026, docs/ESTUDO-TENDENCIA-POS-ABERTURA.md): nas 4 janelas o ▲ rende mais que o ▼, mas comprar no ▲ NÃO passou: em 60 min ficou abaixo da deriva do ativo depois de 0,10% de custo em todas as janelas; até o fechamento o melhor foi 20 min com a mínima preservada (+0,09 p.p., p 0,34, 1ª metade negativa). Diário de pregões novos em data/post-open-journal.json. Use como leitura, com stop e meta do dia. Modo sombra, não é recomendação.';
const PO_WIN = Object.keys(POST_OPEN.windows);
const PO_LABEL = { "10m": "10 min", "20m": "20 min", "30m": "30 min", "1h": "1 h" };
function postOpenFor(syms) {
  const out = {};
  const today = nyClock(Date.now()).date;
  for (let k = 0; k < syms.length; k += 40) {
    const e = useBars(barsKey({ symbols: syms.slice(k, k + 40), win: "trend" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
    for (const [s, d] of Object.entries(e?.data?.series ?? {})) {
      const rd = postOpenWindows(d);
      out[s] = rd ? { ...rd, old: d.date !== today ? d.date : null } : { wait: true };
    }
  }
  return out;
}
const poDate = (x) =>
  x.old ? ` <span class="dim">${esc(x.old.slice(8, 10) + "/" + x.old.slice(5, 7))}</span>` : "";
/** Célula de uma janela (k = "10m" …) ou da distância até a mínima (k = "ref"). */
function postOpenCell(x, k) {
  if (!x) return `<span class="dim">…</span>`;
  if (x.wait) return k === "ref" ? `<span class="dim tt" title="Lê a partir de 10h05 de NY (precisa da mínima dos 30 min iniciais)">⏳ 10h05</span>` : `<span class="dim">–</span>`; // prettier-ignore
  const dp = x.ref < 10 ? 4 : 2;
  const fundo = x.held
    ? "a mínima da abertura segurou"
    : `furou a mínima da abertura (fundo ${num(x.low, dp)})`;
  if (k === "ref") {
    const why = `Mínima 9h30–10h: ${num(x.ref, dp)} · agora ${num(x.price, dp)} (${pctTxt(x.dist)}) · ${fundo}`;
    return `<span class="${cls(x.dist)}" title="${esc(why)}">${pctTxt(x.dist)}</span>${poDate(x)}`;
  }
  const w = x.w[k];
  const up = w.dir > 0;
  const why = `${PO_LABEL[k]}: ${pctTxt(w.mom)} · ${up ? "acima da mínima da abertura e subindo" : x.dist <= 0 ? "abaixo da mínima da abertura" : "sem subir na janela"}`; // prettier-ignore
  return `<b class="${up ? "pos" : "neg"}" title="${esc(why)}">${up ? "▲" : "▼"} ${pctTxt(w.mom)}</b>`;
}

// Tendência curta (30/11/2026, assets/trend-id.js): razão de variância de Lo-MacKinlay + t da inclinação nas
// últimas 3 h (36 barras de 5 min) do pregão de hoje, a mesma base do estudo scripts/trend-study.mjs.
const TR_TIP =
  "Tendência curta (barras de 5 min, últimas 3 h do pregão de hoje): ↑/↓ tendência = inclinação firme (|t| ≥ 2) e retornos que se reforçam (razão de variância VR ≥ 1,1); reversão = VR ≤ 0,9 (movimentos que se desfazem); aleatório = nenhum dos dois. Estudo em 60 pregões da sua lista (docs/ESTUDO-TENDENCIA-CURTA.md): seguir a tendência nos 60 min seguintes ganhou +0,23 p.p. por operação sobre entradas ao acaso (líquido de 0,10%, p 0,003, vale nas duas metades), acerto 48% (ganha mais do que perde); apostar contra na reversão PERDEU. Modo sombra, não é recomendação.";
const TR_TXT = { up: ["↑ tendência", "up"], dn: ["↓ tendência", "dn"], rev: ["reversão", "dim"], rnd: ["aleatório", "dim"] }; // prettier-ignore
function trendFor(syms) {
  const out = {};
  for (let k = 0; k < syms.length; k += 40) {
    const e = useBars(barsKey({ symbols: syms.slice(k, k + 40), win: "short" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
    for (const [s, b] of Object.entries(e?.data?.series ?? {})) {
      const t = b.t ?? [];
      const reg = t.map((x, i) => i).filter((i) => (b.s?.[i] ?? "reg") === "reg" && b.c[i] > 0);
      if (!reg.length) continue;
      const day = nyClock(t[reg.at(-1)] * 1000).date;
      const c = reg.filter((i) => nyClock(t[i] * 1000).date === day).map((i) => b.c[i]);
      const rd = trendRead(c);
      out[s] = rd ? { ...rd, key: rd.regime === "tendência" ? (rd.dir > 0 ? "up" : "dn") : rd.regime === "reversão" ? "rev" : "rnd" } : { wait: TREND.n + 1 - c.length }; // prettier-ignore
    }
  }
  return out;
}
function trendCell(x) {
  if (!x) return `<span class="dim">…</span>`;
  if (x.wait > 0) return `<span class="dim tt" title="Precisa de 3 h de pregão hoje; faltam estas horas">⏳ ${Math.ceil((x.wait * 5) / 60 * 10) / 10} h</span>`; // prettier-ignore
  const [txt, tone] = TR_TXT[x.key];
  return `<b class="${tone}">${esc(txt)}</b>`;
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
  const tr0 = trendFor(syms.filter((s) => !/\.SA$|^\^/.test(s)));
  const trd = strongFor(syms.filter((s) => !/\.SA$|^\^/.test(s)));
  const po = postOpenFor(syms.filter((s) => !/\.SA$|^\^/.test(s)));
  const unit = win.intra ? "h" : "pregão";
  // coluna única da sessão que está acontecendo agora (fora do horário: o último pós)
  const cur = currentSession(Date.now() / 1000, sessionInfo);
  const SESS_TIP = { pre: "pré-mercado (4h–9h30 de NY)", reg: "pregão regular (9h30–16h de NY)", post: "pós-mercado (16h–20h de NY)" }; // prettier-ignore
  const sessHead = `<th class="num" title="Velocidade no ${SESS_TIP[cur.id]}${cur.live ? ", até agora" : ", última sessão encerrada"}, contra o benchmark">${cur.live ? "● " : ""}${SESS_LABEL[cur.id]} ${isoBR(ss.iso[cur.id])}</th>`; // prettier-ignore
  // filtro único pelo sinal da aceleração (prefs.watchSig = lista de sinais marcados)
  const sigs = Array.isArray(p.watchSig) ? p.watchSig : [];
  const onlyStrong = p.watchStrong === "true";
  // janelas da coluna Tendência (prefs.watchPo = { "10m": "up"|"dn", ... }): qualquer combinação, ▲/▼ por janela
  const poWant = p.watchPo && typeof p.watchPo === "object" ? p.watchPo : {};
  const poOn = PO_WIN.some((k) => poWant[k]);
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
  const shown = items
    .filter((it) => !corMax || (corLvl(corr[it.sym]) != null && corLvl(corr[it.sym]) <= corMax))
    .filter(
      (it) =>
        (!sigs.length || sigs.includes(acc[it.sym]?.sig)) &&
        (!onlyStrong || trd[it.sym]?.level === "forte") &&
        passPostOpen(po[it.sym], poWant),
    ) // prettier-ignore
    .filter((it) => passStreak(stk[it.sym], sf))
    .map((it, i) => ({ it, i }))
    .sort((x, y) => streakRank(stk[x.it.sym], stk[y.it.sym]) || x.i - y.i)
    .map((x) => x.it);
  const poChip = (k) => {
    const v = poWant[k];
    const lab = v === "up" ? "▲" : v === "dn" ? "▼" : "·";
    return `<button class="wl-chip wl-po-chip${v ? ` ${v === "up" ? "pos" : "neg"}` : ""}" data-w-po="${k}" aria-pressed="${!!v}" title="${esc(PO_LABEL[k])}: toque para alternar entre qualquer (·), subindo (▲) e caindo (▼)">${esc(PO_LABEL[k])} ${lab}</button>`; // prettier-ignore
  };
  const poBar = `<span class="wl-fgrp"><span class="dim tt" title="Filtra pela coluna Tendência (mínima da abertura). Cada janela alterna entre qualquer (·), ▲ e ▼; as escolhidas valem juntas. Ex.: 30 min ▲ e 1 h ▲ = as duas mais longas subindo, as outras tanto faz.">Tendência</span>${PO_WIN.map(poChip).join("")}<button class="wl-chip" data-w-po="all-up" title="Todas as janelas subindo">Todas ▲</button><button class="wl-chip" data-w-po="all-dn" title="Todas as janelas caindo">Todas ▼</button></span>`; // prettier-ignore
  const chip = (id) => `<button class="wl-chip" data-w-sig="${id}" aria-pressed="${sigs.includes(id)}">${esc(ACC_TXT[id][0])}</button>`; // prettier-ignore
  const sChip = (key, label, on) => `<button class="wl-chip" data-w-s="${esc(key)}" aria-pressed="${on}">${esc(label)}</button>`; // prettier-ignore
  const streakBar = `<span class="wl-fgrp"><span class="dim tt" title="Estrelas = em quantas das 6 janelas (1 min, 5 min, 15 min, 30 min, 1 h, 2 h) o ativo está subindo">Estrelas mínimas</span>${STREAK_WINDOWS.map((w, i) => sChip(`min:${i + 1}`, `≥ ${i + 1}★`, sf.min === i + 1)).join("")}</span><span class="wl-fgrp"><span class="dim tt" title="Só quem está subindo em TODAS as janelas marcadas">Subindo em</span>${STREAK_WINDOWS.map((w) => sChip(`win:${w.id}`, w.label, sf.win.includes(w.id))).join("")}</span>`; // prettier-ignore
  const filterBar = items.length
    ? `<div class="wl-filters" role="group" aria-label="Filtros da lista">${streakBar}<span class="wl-fgrp"><span class="dim">Tendência 1–2 h</span><button class="wl-chip" data-setpref="watchStrong" data-val="${onlyStrong ? "false" : "true"}" aria-pressed="${onlyStrong}" title="Mostrar só os ativos com tendência FORTE agora">Só FORTE</button></span>${poBar}<span class="wl-fgrp"><span class="dim">Aceleração</span>${["entrar", "segurar", "sair", "repique", "aguardar"].map(chip).join("")}</span><span class="wl-fgrp"><span class="dim tt" title="Correlação dos retornos diários (~120 pregões) do ativo com a sua carteira, em 5 níveis (quintis entre ~1.000 ativos; 1 = menos correlacionado). Filtro: só os que diversificam">Correlação c/ carteira</span>${[["2", "Até baixa (1–2)"], ["3", "Até média (1–3)"]].map(([v, l]) => `<button class="wl-chip" data-setpref="watchCorr" data-val="${corMax === Number(v) ? "" : v}" aria-pressed="${corMax === Number(v)}">${l}</button>`).join("")}</span>${sigs.length || onlyStrong || poOn || sOn || corMax ? `<span class="wl-fgrp"><b>${shown.length} de ${items.length}</b><button class="btn small ghost" data-w-sig="clear">Limpar</button></span>` : ""}</div>` // prettier-ignore
    : "";

  const tabs = lists
    .map(
      (l) =>
        `<button class="wl-tab" data-w-tab="${esc(l.id)}" aria-pressed="${l.id === L.id}">📋 ${esc(l.name)} <span class="dim">${l.syms.length}</span></button>`,
    ) // prettier-ignore
    .join("");
  const chCell = (x) => `<td class="num ${cls(x)}">${x == null ? "–" : pctTxt(x)}</td>`;
  const usOnly = (sym) => !/\.SA$|^\^/.test(sym);
  // colunas: [id, cabeçalho, célula(ctx)]; ordem e visibilidade em prefs.watchCols (menu Colunas)
  const COLS = [
    ["price", `<th class="num">Preço</th>`, (c) => `<td class="num">${c.price > 0 ? num(c.price, c.price < 10 ? 4 : 2) : "–"}</td>`],
    ["day", `<th class="num">Dia %</th>`, (c) => `<td class="num ${cls(c.day)}">${pctTxt(c.day)}</td>`],
    ["stars", `<th title="Em quantas das 6 janelas (1 min a 2 h) o ativo está subindo; a lista vem ranqueada por aqui">Estrelas</th>`, (c) => `<td class="wl-stars s${c.st?.stars ?? 0}">${c.st ? starsTxt(c.st.stars) : "–"}</td>`],
    ...STREAK_WINDOWS.map((w) => [w.id, `<th class="num" title="Variação do preço nos últimos ${w.label} (agora ÷ ${w.label} antes)">${w.label}</th>`, (c) => chCell(c.st?.ch?.[w.id])]),
    ["res", `<th class="num" title="Resiliência: a menor variação entre as 6 janelas. Positiva = sobe em todas; quanto maior, mais firme a alta">Resiliência</th>`, (c) => chCell(c.st?.res)],
    ...[...PO_WIN, "ref"].map((k) => [`po${k}`, `<th class="num" title="${esc(PO_TIP)}">${k === "ref" ? "vs mínima" : `Tend. ${PO_LABEL[k]}`}</th>`, (c) => `<td class="num wl-po">${usOnly(c.sym) ? postOpenCell(po[c.sym], k) : "–"}</td>`]),
    ["acc", `<th title="${esc(ACC_TIP)}">Aceleração</th>`, (c) => `<td class="wl-acc">${accCell(acc[c.sym])}</td>`],
    ["strong", `<th title="${esc(ST_TIP)}">Tend. forte</th>`, (c) => `<td class="wl-trend">${strongCell(trd[c.sym])}</td>`],
    ["stop", `<th class="num" title="Stop móvel da tendência: o mais próximo entre o VWAP do pregão e a borda da faixa de ruído. Sobe (alta) ou desce (queda) com o preço; fechou do outro lado, saia.">Stop móvel</th>`, (c) => `<td class="num">${strongStop(trd[c.sym])}</td>`],
    ["trend3h", `<th title="${esc(TR_TIP)}">Tend. 3 h</th>`, (c) => `<td class="wl-trend">${trendCell(tr0[c.sym])}</td>`],
    ["sess", sessHead, (c) => `<td class="num wl-sess">${sessCell(ss.by[cur.id][c.sym])}</td>`],
    ["dec", `<th>Decisão do trader</th>`, (c) => `<td>${c.dec?.now ? `<span class="tag ${c.dec.now.tone}">${esc(c.dec.now.label)}</span>` : c.r ? `<span class="dim">sem decisão</span>` : `<span class="dim">${c.fail ? esc(c.fail).slice(0, 30) : "carregando…"}</span>`}</td>`],
    ["score", `<th class="num">Nota</th>`, (c) => `<td class="num">${Number.isFinite(c.r?.score) ? Math.round(c.r.score) : "–"}</td>`],
    ["conf", `<th>Confiança</th>`, (c) => `<td>${esc(c.dec?.final?.conf ?? c.r?.confidence ?? "–")}</td>`],
    ["corr", `<th class="num" title="Correlação dos retornos diários (~120 pregões) com a sua carteira. Nível 1–5 = quintil entre ~1.000 ativos (1 = menos correlacionado). ↓ = abaixo da correlação média da carteira (diversifica); ↑ = acima (concentra)">Correl. carteira</th>`, (c) => { const x = corr[c.sym]; return `<td class="num" data-sort="${x ? x.rho.toFixed(3) : ""}">${x ? `<span class="tag ${x.tone}">${x.arrow ? `${x.arrow} ` : ""}${esc(x.label)}</span><div class="muted small">ρ ${num(x.rho, 2)}</div>` : `<span class="dim">–</span>`}</td>`; }],
    ["sector", `<th>Setor / tipo</th>`, (c) => `<td class="muted">${esc((c.r?.sector ?? c.r?.type ?? "").slice(0, 22) || "–")}</td>`],
    ["bench", `<th>Contra</th>`, (c) => `<td class="muted">${esc(benchOf(c.sym) === "SPY" ? "S&P 500" : "Ibovespa")}</td>`],
  ]; // prettier-ignore
  const COL_NAME = { price: "Preço", day: "Dia %", stars: "Estrelas", res: "Resiliência", acc: "Aceleração", strong: "Tendência forte", stop: "Stop móvel", trend3h: "Tendência 3 h", sess: "Sessão (pré/pregão/pós)", dec: "Decisão do trader", score: "Nota", conf: "Confiança", corr: "Correlação c/ carteira", sector: "Setor / tipo", bench: "Contra", ...Object.fromEntries(STREAK_WINDOWS.map((w) => [w.id, `Variação ${w.label}`])), ...Object.fromEntries(PO_WIN.map((k) => [`po${k}`, `Tendência ${PO_LABEL[k]}`])), poref: "vs mínima" }; // prettier-ignore
  const lay = colLayout(
    COLS.map((c) => c[0]),
    p.watchCols,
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
        <span class="wl-head-acts"><button class="btn small ghost" data-w-act="rename">Renomear</button><button class="btn small ghost" data-w-act="drop">Excluir lista</button></span></div>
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
        )}</span>${status}<button class="btn small${colsOpen ? " on" : ""}" data-w-col="open" aria-expanded="${colsOpen}">Colunas</button></div>
      ${colMenu}
      ${filterBar}
      ${
        items.length && !shown.length
          ? `<div class="card empty">Nenhum ativo da lista passa nos filtros marcados. <button class="btn small ghost" data-w-sig="clear">Limpar filtros</button></div>`
          : items.length
            ? `<div class="tw"><table data-sortable="watch"><thead><tr><th>Ativo</th>${lay.shown.map((id) => byId[id][1]).join("")}<th></th></tr></thead><tbody>${rows}</tbody></table></div>`
            : `<div class="card empty">Lista vazia. Abra <b>Colar ativos</b> acima e cole os tickers ou a tabela do Investing.</div>`
      }
      <p class="note"><b>Estrelas</b> = em quantas das 6 janelas (1 min, 5 min, 15 min, 30 min, 1 h, 2 h) o preço está acima do que era (agora ÷ N minutos de negócio antes: pré, pregão e pós contam, a noite e o fim de semana não; barras de 1 min + cotação ao vivo mais nova). A lista vem ranqueada por estrelas e, no empate, pela <b>resiliência</b> (a menor alta entre as janelas: positiva = sobe em todas). Filtre por <b>estrelas mínimas</b> ou pelas janelas que precisam estar subindo; <b>Colunas</b> mostra, esconde e muda a ordem; o clique no cabeçalho ordena por qualquer coluna (3º clique volta ao ranking). Toque numa linha para ver a análise completa (decisão, escala de preço, motivos). <b>Quadrante e velocidade</b> usam a mesma conta da Rotação relativa da aba Fluxo, cada ativo contra o seu benchmark (S&P 500; ações da B3 contra o Ibovespa), na janela ${esc(win.label.toLowerCase())}: <b>força /${unit}</b> = pontos de força relativa ganhos (+) ou perdidos (−) por ${win.intra ? "hora" : "pregão"} (1 ponto ≈ 1% contra o benchmark); <b>momento</b> = acelerando (+) ou freando (−); <b>velocidade</b> = quanto o ativo andou no gráfico ÷ ritmo típico dos ativos da lista (lento &lt; 0,5x · normal · rápido ≥ 1,5x · muito rápido ≥ 3x). <b>Coluna da sessão</b> (Pré, Pregão ou Pós) = só a sessão que está acontecendo agora em Nova York (● = ao vivo; fora do horário, o último pós): velocidade (× ritmo típico da lista) em barras de 5 min, ↑ força subindo, ↓ caindo; "–" = o ativo não negociou nessa sessão (comum no pré e no pós de ETFs pequenos e nas ações da B3). <b>Filtros</b>: marque quadrante, velocidade ou momento (acelerando = momento positivo) para ver só quem se encaixa; dentro de um grupo vale qualquer um dos marcados, entre grupos valem todos; o clique no cabeçalho continua ordenando. Preço e dia % da cotação ao vivo (dia = preço ÷ fechamento anterior). Decisão e nota como na aba Análise (dados até 10 min). Material educacional; não é recomendação de investimento.</p>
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
        "[data-w-act],[data-w-tab],[data-w-f],[data-w-sig],[data-w-po],[data-w-s],[data-w-col]",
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
          p.watchStrong = "false";
          p.watchPo = {};
          p.watchStreak = normStreakFilter(null);
          p.watchCorr = "";
        }
        savePrefs();
        return hooks.render();
      }
      if (t.dataset.wPo) {
        e.stopPropagation();
        const k = t.dataset.wPo;
        const cur = p.watchPo && typeof p.watchPo === "object" ? p.watchPo : {};
        if (k === "all-up" || k === "all-dn") {
          p.watchPo = Object.fromEntries(PO_WIN.map((w) => [w, k.slice(4)]));
        } else {
          const v = nextPoWant(cur[k]);
          p.watchPo = { ...cur };
          if (v) p.watchPo[k] = v;
          else delete p.watchPo[k];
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
