// IFR inteligente — 5/5: tabela "IFR inteligente" na aba IFR (seção própria do menu, 10/12/2026; id da aba "alloc") + avisos com o
// app aberto (osNotify, transição de estado com cooldown). Ativos = só os ligados em prefs.rsiWatch (rsi-watch.js).
// Barras pela central (bars-hub): api/intraday?symbols=…&win=rsi (5 min, 5 pregões) e win=m1 (1 min). Modo sombra:
// não gera ordem nem bloqueia operação; o filtro LONG/SHORT só informa.
import { barsKey, useBars } from "./bars-hub.js";
import { esc, num, signed } from "./format.js";
import { nameTip } from "./info-tips.js";
import { frameValues, rsiFramesOf, tailInfo } from "./rsi-calc.js";
import { rsiRead } from "./rsi-scores.js";
import { STATES, candidateState, stateLabel } from "./rsi-state.js";
import { divSignal } from "./rsi-divergence.js";
import { RSI_ALERT_CFG, entryAlert, rsiTransitions } from "./rsi-alerts.js";
import { liveMove, quotePx, screenTodo, steadyTodo } from "./rsi-live.js";
import { fetchQuotes, hub, hubQuote, liveQuote } from "./quote-hub.js";
import { gridHtml, initGrid } from "./data-grid.js";
import { usSession } from "./sessions.js";
import { osNotify } from "./signal-center.js";
import { hooks, savePrefs, state } from "./state.js";
import {
  RSI_GROUPS,
  listGroups,
  rsiListApply,
  rsiActiveSyms,
  rsiMayNotify,
  listSymMap,
  rsiListMayNotify,
  rsiWatchApply,
  rsiWatchCfg,
  rsiWatchList,
} from "./rsi-watch.js";
import { rsiEntry } from "./watch-rsi4.js";
import { parseWatchlist, watchLists } from "./watchlist.js";
import { SIDE_LABEL, trigAlert, trigCfg, trigOn, trigSet, trigStep } from "./trig-list.js";
import { RANK_LABEL, strongDown } from "./ifr-rank.js";
import { TR_OPTS, TR_RANK, shortTrend } from "./ifr-trend.js";
import { BAND_LABEL, decide, rsiBand } from "./ifr-decide.js";
import { SWING_RANK, SWING_TIP, dailyOf, swingCell, swingFor } from "./ifr-swing-view.js";
import { pendScore } from "./pend-float.js";
import { ixLive } from "./ix-view.js";
import { IX_OPTS, IX_RANK } from "./ix-summary.js";
import { escAlerts, escCellData, escRead, escSort, escSyms } from "./escadinha.js";
import { speedRank, speedRead, speedTip, speedTxt } from "./ifr-speed.js";
import { LIQ, LIQ_OPTS, liqArrow, liqIs, liqRank, liqRead, liqTip, usdTxt } from "./ifr-liquidity.js"; // prettier-ignore
import { DIV_OPTS, RNG_VAL, RSI_WINS, SIDE_OPTS, ZONE_OPTS, divKey, ifrPass, matchQ, normIfrF, setRng, sideKey, toggleIn, zoneKey } from "./ifr-filter.js"; // prettier-ignore

const STATE_KEY = "pendulo.rsiState"; // estado dos avisos (só no aparelho: evita gravação a cada cotação na nuvem)
const LOG_KEY = "pendulo.rsiLog"; // eventos registrados para validação posterior
const MAX_SYMS = 120;
const CHUNK = 40; // lote de ativos por pedido de barras
const rerender = () => hooks.render();
const offshore = (s) => !/\.SA$|[\^=]/.test(s);

const portSyms = () =>
  (state.valuation?.rows ?? [])
    .filter((r) => r.qty > 0)
    .map((r) => r.sym)
    .filter(offshore);

/** Lista da Watchlist escolhida na tabela do IFR (null = "Acompanhados"). */
const selList = () => {
  const id = normIfrF(state.prefs?.ifrF).list;
  if (id === "port") return { id: "port", name: "Carteira", syms: portSyms() };
  if (id === "trig") return trigListOf();
  return id === "track" ? null : (watchLists(state.prefs).find((l) => l.id === id) ?? null);
};
const upSyms = (l) => (l?.syms ?? []).map((s) => String(s).toUpperCase()).filter(offshore);

/** Lista fixa "🎯 Gatilhos" (prefs.trig): ativo + lado escolhido; avisa o momento a favor do lado. */
const trigListOf = () => ({
  id: "trig",
  name: "🎯 Gatilhos",
  syms: Object.keys(trigCfg(state.prefs?.trig)),
});

/** Ativos calculados: acompanhados + lista aberta na tabela + listas com avisos do IFR ligados (até MAX_SYMS). */
export function rsiSymbols() {
  const tracked = rsiActiveSyms(portSyms(), state.prefs?.rsiWatch).filter(offshore);
  const shown = upSyms(selList()); // lista aberta na tabela do IFR
  const fromLists = [...listMap().keys()].filter(offshore); // listas da Watchlist com avisos do IFR ligados
  const esc = escSyms(state.prefs ?? {}, portSyms(), watchLists(state.prefs)).filter(offshore); // escadinha: carteira + listas
  const trig = trigListOf().syms.filter(offshore);
  return [...new Set([...trig, ...tracked, ...shown, ...fromLists, ...esc])].slice(0, MAX_SYMS);
}
const listMap = () => listSymMap(watchLists(state.prefs), state.prefs?.rsiLists);

/** Controle "Ativos acompanhados no IFR": chave por ativo, adicionar ticker, atalhos e chave geral de avisos. */
function watchCtlHtml() {
  const cfg = rsiWatchCfg(state.prefs?.rsiWatch);
  const list = rsiWatchList(portSyms(), cfg);
  const sw = (on, attrs, label) => `<button type="button" class="rsi-sw${on ? " on" : ""}" role="switch" aria-checked="${on}" ${attrs}>${label}</button>`; // prettier-ignore
  const items = list.map((x) => `<li class="rsi-w-it">${sw(x.on, `data-rsiw="toggle" data-asym="${esc(x.sym)}"`, `${esc(x.sym)}${x.port ? "" : " <small>extra</small>"}`)}${x.port ? "" : `<button type="button" class="rsi-w-x" data-rsiw="remove" data-asym="${esc(x.sym)}" aria-label="Remover ${esc(x.sym)}">×</button>`}</li>`).join(""); // prettier-ignore
  return `<div class="rsi-watch" data-keep><p><b>Ativos acompanhados no IFR</b> ${sw(cfg.notify, 'data-rsiw="notify"', `Avisos ${cfg.notify ? "ligados" : "desligados"}`)}</p>
  <ul class="rsi-w-list">${items || '<li class="dim">Nenhum ativo na carteira.</li>'}</ul>
  <form class="rsi-w-add" data-rsiw-form><input name="sym" placeholder="Adicionar ticker" autocapitalize="characters" aria-label="Adicionar ticker"><button type="submit">Adicionar</button></form>
  <p class="rsi-w-btns"><button type="button" data-rsiw="only-port">Só a carteira</button> <button type="button" data-rsiw="all-off">Desligar todos</button></p></div>`; // prettier-ignore
}

/** Editor de uma lista da Watchlist dentro da aba IFR (11/12/2026, pedido do usuário: adicionar e tirar ativos). */
function listEditHtml(l) {
  const items = (l.syms ?? []).map((x) => `<li class="rsi-w-it"><span>${esc(x)}</span><button type="button" class="rsi-w-x" data-ifr-lsym="${esc(x)}" data-list="${esc(l.id)}" aria-label="Tirar ${esc(x)}">×</button></li>`).join(""); // prettier-ignore
  return `<div class="rsi-watch" data-keep><p><b>Ativos da lista ${esc(l.name)}</b></p>
  <ul class="rsi-w-list">${items || '<li class="dim">Lista vazia.</li>'}</ul>
  <form class="rsi-w-add" data-ifr-lform="${esc(l.id)}"><input name="sym" placeholder="Tickers (ex.: NVDA, TSLA)" autocapitalize="characters" aria-label="Adicionar tickers"><button type="submit">Adicionar</button></form></div>`; // prettier-ignore
}

/** Editor da lista 🎯 Gatilhos: ativo, lado (Comprar/Vender), situação agora e ×. */
function trigEditHtml(rows) {
  const cfg = trigCfg(state.prefs?.trig);
  const by = new Map(rows.map((r) => [r.sym, r]));
  const items = Object.entries(cfg)
    .map(([sym, side]) => {
      const r = by.get(sym);
      const on = r ? trigOn(side, trigTodo(r, side), r.live) : false;
      const st = !r ? '<small class="dim">carregando…</small>' : on ? `<small class="up">✅ momento de ${SIDE_LABEL[side].toLowerCase()}</small>` : '<small class="dim">aguardando</small>'; // prettier-ignore
      const b = (sd) => `<button type="button" class="rsi-sw${side === sd ? " on" : ""}" data-trig-side="${sd}" data-asym="${esc(sym)}" aria-pressed="${side === sd}">${SIDE_LABEL[sd]}</button>`; // prettier-ignore
      return `<li class="rsi-w-it"><b>${esc(sym)}</b> ${b("buy")}${b("sell")} ${st}<button type="button" class="rsi-w-x trig-rm" data-trig-rm="${esc(sym)}" aria-label="Excluir ${esc(sym)}" title="Excluir ${esc(sym)} da lista">🗑 Excluir</button></li>`; // prettier-ignore
    })
    .join("");
  return `<div class="rsi-watch" data-keep><p><b>🎯 Gatilhos</b> <small class="dim">Escolha o lado; o app avisa (aberto ou fechado, pré/pregão/pós) quando IFR, momento, tendência curta e nota ficam a favor. Lembrete, não garantia.</small></p>
  <ul class="rsi-w-list">${items || '<li class="dim">Nenhum ativo: adicione abaixo.</li>'}</ul>
  ${items ? '<p class="rsi-w-btns"><button type="button" data-trig-clear>Excluir todos</button></p>' : ""}
  <form class="rsi-w-add" data-trig-form><input name="sym" placeholder="Tickers (ex.: NVDA, TSLA)" autocapitalize="characters" aria-label="Adicionar tickers"><select name="side" aria-label="Lado"><option value="buy">Comprar</option><option value="sell">Vender</option></select><button type="submit">Adicionar</button></form></div>`; // prettier-ignore
}

/** Decisão da linha para o lado: vender é calculado como se tivesse o ativo (proteger vale). */
function trigTodo(r, side) {
  if (side !== "sell" || portSyms().includes(r.sym) || !r.read?.ok) return r.todo;
  const sm = r.sm;
  return decide({ read: r.read, sm, entry: r.entry, div: r.div, live: r.live, tr: r.tr, band: r.band, mkt: null, held: true, warm60: false }, screenTodo(r.read, sm?.st ?? null, r.entry, r.div, r.live)).todo; // prettier-ignore
}

/** Na aba 🎯 Gatilhos, a própria linha da tabela troca o lado e tira o ativo (16/12/2026, pedido do usuário). */
function trigRowCtl(r) {
  const sd = r.trigSide === "buy" ? "sell" : "buy";
  return ` <button type="button" class="trig-side ${r.trigSide === "buy" ? "up" : "down"}" data-trig-side="${sd}" data-asym="${esc(r.sym)}" title="Trocar para ${SIDE_LABEL[sd]}">${SIDE_LABEL[r.trigSide]}</button><button type="button" class="trig-rm" data-trig-rm="${esc(r.sym)}" title="Excluir ${esc(r.sym)} da lista" aria-label="Excluir ${esc(r.sym)} da lista">🗑</button>`; // prettier-ignore
}

function setTrig(sym, side) {
  state.prefs.trig = trigSet(state.prefs.trig, sym, side);
  savePrefs();
  hooks.render();
}

if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-trig-side],[data-trig-rm],[data-trig-clear]");
    if (!b) return;
    if ("trigClear" in b.dataset) {
      if (!confirm("Excluir todos os ativos da lista 🎯 Gatilhos?")) return;
      state.prefs.trig = {};
      savePrefs();
      return hooks.render();
    }
    if (b.dataset.trigRm) return setTrig(b.dataset.trigRm, null);
    setTrig(b.dataset.asym, b.dataset.trigSide);
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest?.("[data-trig-form]");
    if (!f) return;
    e.preventDefault();
    let t = state.prefs.trig;
    for (const x of parseWatchlist(f.elements.sym.value).items)
      t = trigSet(t, x.sym, f.elements.side.value);
    state.prefs.trig = t;
    savePrefs();
    hooks.render();
  });
}

/** Tira (`rm`) ou acrescenta (`add` = lista de tickers) na lista `id` de prefs.watchlists. */
export function editList(lists, id, { rm, add } = {}) {
  return (lists ?? []).map((l) => {
    if (l.id !== id) return l;
    let syms = (l.syms ?? []).filter((x) => x !== rm);
    for (const x of add ?? []) if (!syms.includes(x)) syms = [...syms, x];
    return { ...l, syms };
  });
}

const ddOpen = new Set(); // quadros "Adicionar / tirar" abertos (sobrevivem ao redesenho)
if (typeof document !== "undefined")
  document.addEventListener("toggle", (e) => { const d = e.target?.dataset?.ifrDd; if (d) e.target.open ? ddOpen.add(d) : ddOpen.delete(d); }, true); // prettier-ignore

function setList(id, op) {
  state.prefs.watchlists = editList(state.prefs.watchlists, id, op);
  savePrefs();
  hooks.render();
}

if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-ifr-lsym]");
    if (b) setList(b.dataset.list, { rm: b.dataset.ifrLsym });
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest?.("[data-ifr-lform]");
    if (!f) return;
    e.preventDefault();
    const add = parseWatchlist(f.elements.sym.value).items.map((x) => x.sym);
    if (add.length) setList(f.dataset.ifrLform, { add });
  });
}

function setWatch(act, sym) {
  state.prefs.rsiWatch = rsiWatchApply(state.prefs.rsiWatch, act, sym, portSyms());
  savePrefs();
  hooks.render();
}

if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-rsiw]");
    if (b) setWatch(b.dataset.rsiw, b.dataset.asym);
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest?.("[data-rsiw-form]");
    if (!f) return;
    e.preventDefault();
    setWatch("add", f.elements.sym.value);
  });
}

function seriesFor(syms, win) {
  if (!syms.length) return { series: {}, loading: false, at: null };
  const out = { series: {}, loading: false, err: null, at: null };
  for (let k = 0; k < syms.length; k += CHUNK) {
    const e = useBars(barsKey({ symbols: syms.slice(k, k + CHUNK), win }), { bg: true, onUpdate: rerender }); // prettier-ignore
    Object.assign(out.series, e.data?.series ?? {});
    out.loading ||= !e.data && (e.loading || !e.err);
    out.err ||= e.err;
    out.at = e.data?.fetched_at ?? out.at;
  }
  return out;
}

/** Leitura do IFR de UM ativo (mesma conta da tabela): frames, read, preço ao vivo, máxima da sessão, faixa, tendência curta. */
function readOne(sym, s5, s1, { now, nowS, ses, ext, loading = false, q1 = null }) {
  const frames = s5 ? rsiFramesOf(s5, s1, nowS, { regular: ses !== "closed", ext }) : null;
  const read = frames ? rsiRead(frames) : { ok: false, reason: loading ? "carregando" : "sem barras", values: {} }; // prettier-ignore
  if (frames) (state.rsiVals ??= {})[sym] = frameValues(frames);
  const lp = quotePx(liveQuote(sym, now) ?? hubQuote(sym));
  const mv = lp && frames?.m5?.ok ? liveMove(lp.px, frames.m5.closed.c, read.ctx?.atr) : null;
  const live = mv
    ? { ...mv, ses: lp.ses, at: lp.at }
    : lp
      ? { px: lp.px, ses: lp.ses, at: lp.at }
      : null;
  // máxima da sessão atual (barras de 5 min contínuas) para o stop de day trade da tabela Stops
  const cl = frames?.m5?.closed;
  let hi = null;
  if (cl?.h?.length && read.ok) {
    let j = cl.t.length - 1;
    while (j > 0 && cl.t[j] - cl.t[j - 1] <= 900) j--;
    hi = Math.max(...cl.h.slice(j), live?.px ?? 0);
    (state.rsiStop ??= {})[sym] = { hi, atr: read.ctx?.atr ?? null, read, st: shownState(sym, read)?.st ?? null }; // prettier-ignore
  }
  return {
    sym,
    read,
    live,
    hi,
    tail: ext ? tailInfo(s5) : null,
    tr: s5 ? shortTrend(s5) : null,
    // escadinha v4 (30 min contínuos + momentum) e velocidade dos últimos 10 min: barras de 1 min fechadas (s1)
    esc: s1 ? escRead(s1, q1, nowS) : null,
    spd: s1 ? speedRead(s1, nowS) : null,
    escA: s1 && ses !== "closed" ? escAlerts(sym, s1, q1, nowS, live?.px ?? null) : [],
    band: frames ? rsiBand(frames) : null,
    warm60: !!frames?.m60?.warming,
  };
}

/**
 * IFR de uma posição para a aba Decisão (14/12/2026): mesma leitura e mesma decisão da tabela do IFR (decide +
 * histerese + queda forte), sobre as barras que a aba já tem (s5 = win=rsix, s1 = 1 min). Devolve a linha do IFR
 * (todo, rank, alarm, read, sm) + tr, band, live, hi e o estado mostrado (st) para o stop do dia.
 */
export function ifrPosition(sym, s5, s1, now = Date.now()) {
  const ses = usSession(now);
  const x = readOne(sym, s5, s1, { now, nowS: Math.floor(now / 1000), ses, ext: ses !== "open" });
  const mkt = pendScore(state.flow, state.live?.quotes, ses);
  const row = ifrRow(sym, x.read, x.tail, x.live, {
    tr: x.tr,
    band: x.band,
    warm60: x.warm60,
    mkt,
  });
  return { ...row, tr: x.tr, band: x.band, live: x.live, hi: x.hi, st: row.sm?.st ?? null };
}

/** Liquidez de hoje: volume oficial da cotação (canal ou central, com a hora dela) + volume diário + curva do horário. */
function liqOf(sym, s5, now) {
  const lq = liveQuote(sym, now);
  const at = lq ? Date.parse(state.live.fetched_at) : hub.okAt[sym];
  return liqRead({ sym, q: lq ?? hubQuote(sym), hist: dailyOf(sym), s5, at });
}

/** Leituras de todos os ativos acompanhados (sincrono; barras chegam em segundo plano). */
export function rsiReads(now = Date.now()) {
  const syms = rsiSymbols();
  const trackedSet = new Set(rsiActiveSyms(portSyms(), state.prefs?.rsiWatch));
  const b5 = seriesFor(syms, "rsix");
  const b1 = seriesFor(syms, "m1");
  // QQQ em 1 min para a escadinha (mercado a favor); só busca à parte se não está na lista
  const q1 = b1.series.QQQ ?? (escSyms(state.prefs ?? {}, portSyms(), watchLists(state.prefs)).length ? seriesFor(["QQQ"], "m1").series.QQQ : null); // prettier-ignore
  const ses = usSession(now);
  const regular = ses === "open";
  const ext = !regular; // fora do pregão: regular + pré/pós depois do último fechamento
  const nowS = Math.floor(now / 1000);
  // preço AO VIVO (pregão, pré e pós): canal do app ou central de cotações; o motor segue nas barras fechadas
  if (syms.length && typeof window !== "undefined")
    fetchQuotes(syms, { id: "ifr", ttl: 30_000 }).then((r) => r?.fetched && rerender()).catch(() => {}); // prettier-ignore
  const rows = syms.map((sym) => ({ ...readOne(sym, b5.series[sym], b1.series[sym], { now, nowS, ses, ext, loading: b5.loading, q1 }), liq: liqOf(sym, b5.series[sym], now), tracked: trackedSet.has(sym) })); // prettier-ignore
  // resumo para a janela do ativo (painel do IFR): sem importar esta tela de lá
  state.rsiBrief = Object.fromEntries(rows.filter((x) => x.read.ok).map(({ sym, read }) => { const sm = shownState(sym, read); return [sym, { label: sm ? stateLabel(sm.st, read.side) : null, prov: !!sm?.prov, m60: read.mtf?.v?.m60 ?? null, mtf: read.mtf?.kind, pr: read.pr?.label }]; })); // prettier-ignore
  return { rows, regular, ses, loading: b5.loading, at: b5.at, src: "Yahoo (api/intraday)" };
}

const n0 = (x) => (Number.isFinite(x) ? Math.round(x) : "–");
const sgn = (x) => (Number.isFinite(x) ? `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(Math.round(x))}` : "–"); // prettier-ignore
const tone = (x, a = 25) =>
  !Number.isFinite(x) ? "dim" : x >= a ? "up" : x <= -a ? "down" : "dim";
const risk = (x) => (!Number.isFinite(x) ? "dim" : x >= 70 ? "down" : x >= 50 ? "wait" : "dim");
const SEV = { REVERSAO: 0, EXAUSTAO: 1, CORRECAO: 2, DETERIORACAO: 3, ATENCAO: 4, NORMALIZACAO: 5, RECUPERACAO: 6, RETOMADA: 7, NORMAL: 8 }; // prettier-ignore
const TONE_CLS = { buy: "up", sell: "down", wait: "wait", hold: "dim" };
const TONE_RANK = { sell: 0, buy: 1, wait: 2, hold: 3 }; // prioridade padrão: proteger, entrar, aguardar, manter
// chips = cor da pílula da coluna "O que fazer" (verde comprar, rosado proteger, âmbar aguardar, cinza manter)
const TONES = [["all", "Todos"], ["buy", "Comprar"], ["sell", "Proteger"], ["wait", "Aguardar"], ["hold", "Manter"]]; // prettier-ignore

/** Estado mostrado: o confirmado pela máquina (gravado pelo trackRsi) se é da barra atual; senão o candidato, marcado provisório. */
function shownState(sym, read) {
  const sm = loadJ(STATE_KEY, {})[sym]?._sm;
  if (sm?.st && read?.bar != null && sm.lastBar != null && read.bar - sm.lastBar <= 600)
    return { st: sm.st, prov: !!sm.cand, cand: sm.cand };
  const c = candidateState(read);
  return c ? { st: c.st, prov: true, why: c.why } : null;
}

/** Uma linha por ativo: leitura, estado mostrado e o "o que fazer" (rsi-alerts.js, linguagem de ação). */
function ifrRow(sym, read, tail = null, live = null, ext = {}) {
  const sm = read.ok ? shownState(sym, read) : null;
  const entry = !!rsiEntry(read)?.ok;
  const div = read.ok ? divSignal(read) : null;
  const held = portSyms().includes(sym);
  // decisão única (ifr-decide.js): estados + trava do preço + faixa do IFR + nota coerente + pêndulo secundário
  const dec = decide({ read, sm, entry, div, live, tr: ext.tr, band: ext.band, mkt: ext.mkt, held, warm60: ext.warm60 }, screenTodo(read, sm?.st ?? null, entry, div, live)); // prettier-ignore
  let todo = dec.todo;
  if (read.ok) {
    // histerese: indicação nova só depois de 2 barras fechadas seguidas (memória da sessão, por ativo)
    const memo = (state.ifrTodoMem ??= {});
    const r = steadyTodo(memo[sym], todo, read.bar);
    memo[sym] = r.mem;
    todo = r.todo;
  }
  const name = state.valuation?.rows?.find((x) => x.sym === sym)?.name;
  // ativo da carteira em queda forte: sobe ao topo e vira "Proteger" (10/12/2026, pedido do usuário)
  const alarm = portSyms().includes(sym) && strongDown(read, sm?.st ?? null);
  if (alarm) todo = { label: "Proteger: queda forte", tone: "sell", tip: `Você tem este ativo e a tendência virou forte para baixo (tendência ≤ −50 e momento vendedor). Confira o stop na corretora; se não tem stop, considere reduzir.${div?.dir > 0 && !div.forming ? " A divergência altista indica que a queda perdeu força e pode repicar: proteger com stop, não vender no desespero." : ""}` }; // prettier-ignore
  const rank = dec.rank;
  return {
    band: ext.band,
    swing: swingFor(sym, live?.px ?? read.price),
    id: sym,
    sym,
    name,
    read,
    sm,
    entry,
    todo,
    div,
    tail,
    live,
    rank,
    alarm,
    tone: alarm ? "dg-alarm" : todo.tone === "buy" && (rank.score ?? 0) >= 70 ? "dg-hot" : "",
  };
}

const HDR_SES = { open: "pregão aberto", pre: "pré-mercado: leitura com o pós e o pré", post: "pós-mercado: leitura com o pós" }; // prettier-ignore
const SES_TXT = { pre: "pré", post: "pós", night: "noite" };
/** Selo da sessão estendida no preço (fora do pregão): "pós · 14" = 14 barras de 5 min do pós já na conta do IFR. */
function sesTag(tail) {
  if (!tail?.ses || !SES_TXT[tail.ses]) return "";
  const at = new Date(tail.t * 1000 + 5 * 60_000).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }); // prettier-ignore
  return ` <small class="ifr-ses" title="Leitura com ${tail.n} barra(s) de 5 min do ${SES_TXT[tail.ses]}-mercado depois do último fechamento; última às ${at} (Brasília)">${SES_TXT[tail.ses]}</small>`; // prettier-ignore
}

/** Preço AO VIVO (pregão, pré ou pós) com seta quando andou ≥ 0,5 ATR em ~15 min; sem cotação, o fechamento da barra. */
function pxCell(r) {
  const px = r.live?.px ?? r.read.price;
  if (!Number.isFinite(px)) return "–";
  const mv = r.live?.falling ? ["down", "▼"] : r.live?.rising ? ["up", "▲"] : null;
  const d = Number.isFinite(r.live?.d)
    ? ` · ${(r.live.d * 100).toFixed(1).replace("-", "−")}% em ~15 min`
    : "";
  const tip = `Preço ao vivo${r.live?.ses && r.live.ses !== "reg" ? ` (${SES_TXT[r.live.ses] ?? r.live.ses}-mercado)` : ""}${d}${Number.isFinite(r.read.price) ? ` · última barra de 5 min fechada US$ ${r.read.price.toFixed(2)}` : ""}`; // prettier-ignore
  const ses = r.live?.ses && SES_TXT[r.live.ses] ? { ses: r.live.ses, n: r.tail?.n ?? 0, t: r.tail?.t ?? r.live.at } : r.tail; // prettier-ignore
  return `<span title="${esc(tip)}"${mv ? ` class="${mv[0]}"` : ""}>US$ ${px.toFixed(2)}${mv ? ` ${mv[1]}` : ""}</span>${sesTag(ses)}`; // prettier-ignore
}

const ifrVal = (k) => (r) => r.read.values?.[k]?.v ?? null;
function ifrCell(k) {
  return (r) => {
    const v = r.read.values?.[k];
    const x = v?.v;
    if (!Number.isFinite(x)) return '<span class="dim">–</span>';
    const z = x >= 70 ? "down" : x <= 30 ? "up" : "";
    const live = Number.isFinite(v.live) && Math.round(v.live) !== Math.round(x) ? ` · agora ${n0(v.live)}` : ""; // prettier-ignore
    return `<b class="dg-n ${z}${v.stale ? " dim" : ""}" title="${esc(`${v.stale ? "Desatualizado" : "Barra fechada"}${live}`)}">${n0(x)}</b>`; // prettier-ignore
  };
}
/** Célula da divergência: compra com força (altista forte ou ✓✓) em destaque verde cheio; baixista em rosado. */
function divCell(r) {
  const d = r.div;
  if (!d) return '<span class="dim">–</span>';
  if (d.forming)
    return `<span class="dim" title="${esc(`${d.label}: sem pivô confirmado, não conta`)}">…</span>`;
  const cls = d.dir > 0 ? (d.hot ? "dg-div buy hot" : "dg-div buy") : "dg-div sell";
  const ico = d.dir > 0 ? (d.hot ? "▲▲" : "▲") : "▼";
  const tip = `${d.label}${d.multiTf ? ", confirmada no 5 e no 15 min" : ""}: ${d.what}.${d.hot ? " Força confirmando a tendência: sinal de compra." : ""}`; // prettier-ignore
  return `<span class="${cls}" title="${esc(tip)}" aria-label="${esc(tip)}"><b>${ico}${d.multiTf ? " ✓✓" : ""}</b></span>`; // prettier-ignore
}

/** Balões dos cabeçalhos: o que é, como ler e como combina com as outras colunas. */
const TIP = {
  esc: "Escadinha: 🪜 = subiu QUASE SEM PARAR nos últimos 30 min e AINDA tem força (barras de 1 min fechadas; pré, pregão e pós). Liga quando: subiu ≥ 0,2% em 30 min, em linha quase reta (regularidade ≥ 80%), com ≥ 5 dos 6 degraus de 5 min para cima e sem recuo maior que 35% da alta; e os últimos 15 min mantêm ao menos metade do ritmo, 5 min sem cair e preço perto do topo. Apaga assim que 15 min param de subir, devolve mais de 35% da alta ou a subida perde a forma. Ao lado da 🪜, quanto subiu em 30 min; sem ela, quantos dos 6 degraus subiram (N/6; o balão diz o que falta). – = sem 30 min seguidos de negócios. Avisa 1 vez por ativo por sessão, com o Nasdaq (QQQ) subindo. No estudo de 23/12/2026 a janela de 30 min avisou ~17 min antes da de 1 hora, com ~80% mais avisos e um pouco mais de falsos positivos (62% contra 58%); o aviso sai DEPOIS de boa parte da alta e comprar nele não deu vantagem: descreve, não é sinal de compra.",
  spd: "Velocidade: quem está subindo MAIS RÁPIDO agora, em % por MINUTO. Ritmo de alta dos últimos 10 min × regularidade (0 a 100%): subida firme conta inteira, salto único ou zigue-zague perde pontos. Ex.: +0.050%/min = meio por cento a cada 10 min. 1º, 2º, 3º… = posição entre os que sobem nesta lista. ↑ = acelerando (últimos 3 min mais rápidos), ↓ = perdendo força. Clique no título para pôr os mais rápidos no topo; o ▾ filtra por faixa. ETF alavancado (2x, 3x) anda mais por natureza: o balão do número compara com o normal do próprio ativo. Barras de 1 min fechadas. No estudo de 23/12/2026 o ativo apareceu entre os 5 primeiros ~10 min depois do fundo (com 30 min eram ~25), mas a lista muda mais: só 1 em cada 3 segue nela 5 min depois, e os 5 mais rápidos NÃO renderam mais que a média: serve para achar movimento, não é sinal de compra.",
  liq: "Liquidez de HOJE: quanto dinheiro já girou neste ativo no pregão, em US$ (volume oficial × preço médio do dia). 1º, 2º, 3º… = posição nesta lista. O número com x compara o volume com o normal do próprio ativo ATÉ ESTE HORÁRIO (mediana dos 20 pregões anteriores): 1x = normal, 0.5x = metade, ↑ = acima do normal (≥ 1.2x), ↓ = bem abaixo (< 0.7x). Clique no título para pôr os mais líquidos no topo; o ▾ filtra os 10 mais líquidos, por tamanho, por volume acima do normal ou por faixa em US$ milhões. Níveis pelo ritmo de um dia inteiro: muito alta ≥ 1 bi, alta ≥ 100 mi, média ≥ 10 mi, baixa < 10 mi. Só o pregão: no pré, no pós e à noite a fonte não informa volume, então mostra o último pregão. Mais liquidez = entra e sai mais fácil; NÃO quer dizer que vai andar: em dia parado, combine com a Velocidade. Só descreve; não entra na Nota.",
  tr: "SINAL PRINCIPAL. Tendência das últimas 3 h de pregão de hoje (36 barras de 5 min): ▲ Alta / ▼ Baixa = tendência estatística (t ≥ 2 e razão de variância ≥ 1,1); ↔ vai e volta; – sem tendência. Única leitura que bateu a entrada sorteada no teste de 55 pregões (+0,2% por operação, melhor deixando correr até ~2% sem stop curto), mas ainda sem pagar o custo com folga: use como filtro, não como garantia. Lê só a partir de ~12h30 de NY.",
  todo: "JANELA: AGORA, minutos a algumas horas (day trade). A decisão do motor, já juntando TODAS as colunas: fase do movimento, tendência curta, faixa do IFR, nota de entrada, preço ao vivo (não compra caindo nem esticado) e, como dado secundário, o pêndulo do mercado. Compra só aparece com nota ≥ 55; em faixa de baixa só com nota ≥ 70. Verde = comprar, rosado = proteger (só para quem tem o ativo: subir stop, realizar ou reduzir), âmbar = aguardar, cinza = manter. Troca só após 2 barras de 5 min confirmando (⋯ = mudando). Passe o mouse na pílula para ver o porquê. Para operações de 2 a 5 dias, use a coluna Swing.",
  rank: "0 a 100: quão boa é a COMPRA agora (50 = neutro; janela de minutos a horas). Junta tudo: tendência curta 12, tendência 5/15/60 min 16, momento 12, faixa do IFR 9, exaustão baixa 10, movimento comprador 8, correção baixa 8, IFR 5 min com espaço 6, fase 6, divergência 4, pêndulo do mercado 4 (secundário), ✅ 3, preço agora 2. ≥ 70 = forte (linha realçada), 55–69 = compra possível, < 55 = o O que fazer não compra. A tabela vem ordenada por tendência curta e depois por ela. Passe o mouse no número: mostra o que ajuda e o que trava. Pesos pela teoria, sem estudo que os aprove.",
  entry:
    "✅ = ponto de entrada: filtro de compra favorável (tendência e momento a favor, sem exaustão) e IFR 5 min abaixo de 70.",
  band: "Faixa do IFR 15 min nas últimas ~8 h (Cardwell/Brown). Alta = o IFR fica entre ~40 e 80: o recuo a 40–55 é a compra, e passar de 70 é força, não venda. Baixa = fica entre ~20 e 60: repique a 55–68 costuma falhar (hora de proteger quem tem). Lateral = entre 40 e 60. Transição = rompeu os dois lados ou o 60 min discorda. ↺ = recuo na alta agora; ↯ = repique na baixa agora. Já está na nota e no O que fazer.",
  swing: SWING_TIP,
  div: "SÓ ALERTA, não decide (não há estudo científico que valide a divergência; ela já entra na nota com peso pequeno, 4 de 100). Divergência = preço e IFR discordando. Altista ▲: preço faz fundo mais baixo e o IFR não (a queda perdeu força) ou, oculta, preço sobe e o IFR recua (correção saudável na alta). ▲▲ = forte ou confirmada no 5 e 15 min (✓✓). Baixista ▼: preço faz topo mais alto e o IFR não: a alta está perdendo força, cuidado. Quando ela discorda do O que fazer, vale o O que fazer.",
  st: "Fase do movimento, confirmada em 2 barras de 5 min (* = ainda não confirmado). Bons para comprar: Retomada (tendência voltou), Recuperação (força voltando). Neutros: Normal, Normalização (IFR esfriando com preço parado, não é venda). Cuidado: Atenção (começando a esticar ou sinais em conflito). Ruins: Deterioração (preço e IFR contra), Exaustão (esticado demais), Correção (recuo dentro da tendência), Possível reversão (pode virar).",
  side: "Quem manda nos tempos maiores (5, 15 e 60 min): comprador ▲ ou vendedor ▼. Para day trade de compra, só ▲.",
  mom: "Momento, −100 a +100: a força AGORA (inclinação do IFR de 1 e 5 min). +30 ou mais = acelerando para cima; −30 ou menos = acelerando para baixo. É o primeiro a virar.",
  reg: "Tendência, −100 a +100: a direção pelos 5, 15 e 60 min juntos. Longe de 0 = firme; perto de 0 = pode virar. Para comprar, prefira ≥ +40 e com Momento também positivo.",
  exh: "Exaustão, 0 a 100: quanto o movimento está cansado (IFR muito alto, preço longe da média, divergência contra). Para comprar, quanto MENOR melhor: < 25 tranquilo, 50+ cuidado, ≥ 70 alta esticada (melhor proteger do que entrar).",
  corr: "Risco de correção, 0 a 100: chance de um recuo agora (letra = estágio A–G do ciclo). Para comprar, menor é melhor; ≥ 70 = espere o recuo.",
  comp: "Composto, −100 a +100: soma ponderada de momento, tendência, exaustão e divergência (motor antigo).",
  ix: 'MOTOR INTRADAY (velas de 1 e 5 min de hoje; roda no pré 4h–9h30, no pregão e no pós 16h–20h de NY, cada trecho com leitura própria: "Pré ·"/"Pós ·"; abertura só no pregão; modo sombra). Acompanha os candles e marca cedo a tendência para entrar no começo. ▲ Alta confirmada = escada de 3 blocos de 5 min ou pivô de fundo; o fundo protegido sobe junto e fechar 5 min abaixo dele invalida (⋯ = sob pressão no 1 min). ↗ Alta emergente = fechou acima da máxima dos 5 min anteriores (vale 30 min; fechar abaixo da base = falhou). ◆ Abertura = repique depois de queda forte no início (A/B/D, até 60 min). ⚠ Risco = só para quem tem: fechamento abaixo das mínimas recentes ou do último fundo; ⛔ = seu limite da Alocação. Push no celular só para ALTA (abertura, emergente, confirmada, invalidada) e risco. Passe o mouse para ver as 3 linhas (abertura, tendência, risco). Sem estudo que aprove: use como alerta, não como garantia.',
  m5: "IFR 14 em 5 min: a referência para operar. 50–68 = força com espaço; ≥ 70 sobrecomprado (vermelho); ≤ 30 sobrevendido (verde).",
};
const BAND_RANK = { up: 0, flat: 1, trans: 2, down: 3 };
const BAND_CLS = { up: "up", down: "down", flat: "dim", trans: "wait" };
function bandCell(r) {
  const b = r.band;
  if (!b) return '<span class="dim" title="Precisa de ~4 h de barras de 15 min">–</span>';
  const mark = b.pull ? " ↺" : b.rally ? " ↯" : "";
  const now = b.pull ? " Agora: recuo na alta (IFR 5 min voltou a 40–55 e virou para cima)." : b.rally ? " Agora: repique na baixa (IFR 5 min subiu a 55–68 e virou para baixo)." : ""; // prettier-ignore
  const m60 = b.m60 ? ` 60 min: ${BAND_LABEL[b.m60]}.` : "";
  return `<span class="${BAND_CLS[b.key] ?? "dim"}" title="${esc(`IFR 15 min entre ${b.lo} e ${b.hi} nas últimas ~8 h.${m60}${now}`)}">${esc(b.label)}${mark}</span>`; // prettier-ignore
}

/** Célula da nota de entrada: número colorido + balão com o que ajuda e o que trava. */
function rankCell(r) {
  const k = r.rank?.score;
  if (k == null) return '<span class="dim">–</span>';
  const cls = k >= 70 ? "up" : k <= 35 ? "down" : k >= 55 ? "" : "dim";
  const lab = (a) => a.map((x) => RANK_LABEL[x]).join(", ") || "nada";
  return `<b class="dg-n ${cls}" title="${esc(`Ajuda: ${lab(r.rank.pros)}. Trava: ${lab(r.rank.cons)}.`)}">${k}</b>`;
}

const IX_CLS = { up: "up", down: "down", wait: "wait", dim: "dim" };
/** Célula do motor intraday: estado + hora; balão com as 3 linhas (abertura, tendência, risco). */
function ixCell(r) {
  const x = r.ix;
  if (!x) return '<span class="dim">–</span>';
  const at = Number.isFinite(x.t) ? ` <small>${new Date(x.t * 1000).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}</small>` : ""; // prettier-ignore
  const cls = x.tone === "dim" ? "dim" : `dg-todo ${IX_CLS[x.tone] ?? "dim"}`;
  return `<span class="${cls} tt" role="button" tabindex="0" title="${esc(x.lines.join("\n"))}" aria-label="${esc(x.lines.join(". "))}">${esc(x.label)}</span>${at}`; // prettier-ignore
}

/** Colunas da tabela do IFR: a 1ª (ativo) fica fixa; as demais se movem, escondem e ordenam. */
// versão do layout padrão (12/12/2026): layouts salvos antes voltam UMA vez ao padrão novo (8 colunas à vista)
export const IFR_LAY_V = 2;
export const IFR_COLS = [
  { id: "sym", th: "Ativo", val: (r) => r.sym, td: (r) => `<button class="dg-tk" data-sym="${esc(r.sym)}" title="Abrir o gráfico">${esc(r.sym)}</button>${nameTip(r.name)}${r.trigSide ? trigRowCtl(r) : ""}` }, // prettier-ignore
  { id: "todo", th: "O que fazer (agora)", tip: TIP.todo, val: (r) => TONE_RANK[r.todo.tone] ?? 9, td: (r) => `<span class="dg-todo ${TONE_CLS[r.todo.tone] ?? "dim"}" title="${esc((r.todo.tip ?? "") + (r.todo.pending ? ` Mudando para "${r.todo.pending}": confirma no fechamento da próxima barra.` : ""))}">${esc(r.todo.label)}${r.todo.pending ? " ⋯" : ""}</span>` }, // prettier-ignore
  { id: "ix", th: "Motor intraday", tip: TIP.ix, val: (r) => IX_RANK[r.ix?.key] ?? 9, td: ixCell }, // prettier-ignore
  { id: "rank", th: "Nota de entrada", num: true, tip: TIP.rank, val: (r) => r.rank?.score ?? null, td: rankCell }, // prettier-ignore
  { id: "tr", th: "Tendência curta", tip: TIP.tr, val: (r) => TR_RANK[r.tr?.key] ?? 4, td: trCell }, // prettier-ignore
  { id: "esc", th: "Escadinha", tip: TIP.esc, val: (r) => escSort(r.esc), td: escCell }, // prettier-ignore
  { id: "spd", th: "Velocidade", num: true, tip: TIP.spd, val: (r) => r.spd?.v ?? null, td: spdCell }, // prettier-ignore
  { id: "liq", th: "Liquidez hoje", num: true, tip: TIP.liq, val: (r) => r.liq?.usd ?? null, td: liqCell }, // prettier-ignore
  { id: "entry", th: "Entrada", tip: TIP.entry, val: (r) => (r.entry ? 1 : 0), td: (r) => (r.entry ? "✅" : '<span class="dim">–</span>') }, // prettier-ignore
  { id: "div", th: "Divergência", tip: TIP.div, val: (r) => r.div?.score ?? null, td: divCell }, // prettier-ignore
  { id: "px", th: "Preço", num: true, val: (r) => r.live?.px ?? r.read.price ?? null, td: pxCell }, // prettier-ignore
  { id: "m5", th: "IFR 5m", num: true, tip: TIP.m5, val: ifrVal("m5"), td: ifrCell("m5") }, // prettier-ignore
  { id: "m1", hide: true, th: "IFR 1m", num: true, tip: "IFR 9 em barras de 1 min (complementar). ≥ 70 vermelho, ≤ 30 verde.", val: ifrVal("m1"), td: ifrCell("m1") }, // prettier-ignore
  { id: "m15", hide: true, th: "IFR 15m", num: true, tip: "IFR 14 em 15 min: confirma o 5 min.", val: ifrVal("m15"), td: ifrCell("m15") }, // prettier-ignore
  { id: "m60", hide: true, th: "IFR 60m", num: true, tip: "IFR 14 em 60 min: o contexto.", val: ifrVal("m60"), td: ifrCell("m60") }, // prettier-ignore
  { id: "side", hide: true, th: "Movimento", tip: TIP.side, val: (r) => r.read.side ?? null, td: (r) => (r.read.side > 0 ? '<span class="up">▲ comprador</span>' : r.read.side < 0 ? '<span class="down">▼ vendedor</span>' : '<span class="dim">–</span>') }, // prettier-ignore
  { id: "st", hide: true, th: "Estado", tip: TIP.st, val: (r) => SEV[r.sm?.st] ?? 9, td: (r) => (r.sm ? `<span class="${STATES[r.sm.st]?.tone ?? "dim"}" title="${esc(r.sm.why ?? STATES[r.sm.st]?.entry ?? "")}">${esc(STATES[r.sm.st]?.label ?? "–")}${r.sm.prov ? "*" : ""}</span>` : '<span class="dim">–</span>') }, // prettier-ignore
  { id: "mom", hide: true, th: "Momento", num: true, tip: TIP.mom, val: (r) => r.read.mom?.score ?? null, td: (r) => `<span class="${tone(r.read.mom?.score, 30)}">${sgn(r.read.mom?.score)}</span>` }, // prettier-ignore
  { id: "reg", hide: true, th: "Tendência", num: true, tip: TIP.reg, val: (r) => r.read.reg?.score ?? null, td: (r) => `<span class="${tone(r.read.reg?.score)}">${sgn(r.read.reg?.score)}</span>` }, // prettier-ignore
  { id: "exh", hide: true, th: "Exaustão", num: true, tip: TIP.exh, val: (r) => r.read.exh?.score ?? null, td: (r) => `<span class="${risk(r.read.exh?.score)}">${n0(r.read.exh?.score)}</span>` }, // prettier-ignore
  { id: "corr", hide: true, th: "Correção", num: true, tip: TIP.corr, val: (r) => r.read.corr?.score ?? null, td: (r) => `<span class="${risk(r.read.corr?.score)}">${n0(r.read.corr?.score)}${r.read.corr && r.read.corr.key !== "-" ? ` <small>${esc(r.read.corr.key)}</small>` : ""}</span>` }, // prettier-ignore
  { id: "comp", th: "Composto", num: true, hide: true, tip: TIP.comp, val: (r) => r.read.comp?.score ?? null, td: (r) => `<span class="${tone(r.read.comp?.score)}">${sgn(r.read.comp?.score)}</span>` }, // prettier-ignore
  { id: "swing", hide: true, th: "Swing 2–5 dias", tip: TIP.swing, val: (r) => SWING_RANK[r.swing?.key] ?? 9, td: swingCell }, // prettier-ignore
  { id: "band", hide: true, th: "Faixa do IFR", tip: TIP.band, val: (r) => BAND_RANK[r.band?.key] ?? 9, td: bandCell }, // prettier-ignore
];

const ifrF = () => normIfrF(state.prefs.ifrF);
const setF = (f) => {
  state.prefs.ifrF = f;
  savePrefs();
  hooks.render();
};
let openMenu = null; // "col:<coluna>" | "rsil" | null: menu de filtro aberto (sobrevive ao redesenho)

const chip = (on, attrs, label, n, cls = "") =>
  `<button type="button" class="dg-chip${on ? " on" : ""}${cls ? ` ${cls}` : ""}" ${attrs} aria-pressed="${on}">${label}${n == null ? "" : ` <small>${n}</small>`}</button>`; // prettier-ignore

/** Abas de lista: Acompanhados + cada lista da Watchlist (as mesmas de prefs.watchlists). */
function listTabsHtml(f, lists, nTrack, rows = []) {
  const tab = (id, label, n) => chip(f.list === id, `data-ifr-list="${esc(id)}"`, esc(label), n);
  const cur = lists.find((l) => l.id === f.list && l.id !== "port" && l.id !== "trig");
  const bell = cur ? listGroups(state.prefs.rsiLists, cur.id).length : 0;
  const side = f.list === "trig"
    ? `<details class="ifr-assets" data-ifr-dd="trig" open><summary class="btn small ghost">🎯 Escolher ativos e lado</summary>${trigEditHtml(rows)}</details>`
    : cur
    ? `<button type="button" class="btn small ghost${openMenu === "rsil" ? " on" : ""}" data-ifr-menu="rsil" aria-expanded="${openMenu === "rsil"}" title="Avisos do IFR desta lista (app aberto, pregão regular)">🔔 Avisos ${bell ? `(${bell})` : "(nenhum)"}</button>` // prettier-ignore
    : `<details class="ifr-assets" data-ifr-dd="assets"${ddOpen.has("assets") ? " open" : ""}><summary class="btn small ghost">✎ Adicionar / tirar ativos</summary>${watchCtlHtml()}</details>`; // prettier-ignore
  const edit = cur ? `<details class="ifr-assets" data-ifr-dd="ledit"${ddOpen.has("ledit") ? " open" : ""}><summary class="btn small ghost">✎ Adicionar / tirar ativos</summary>${listEditHtml(cur)}</details>` : ""; // prettier-ignore
  const menu =
    cur && openMenu === "rsil"
      ? `<div class="dg-menu" role="group" aria-label="Avisos do IFR da lista ${esc(cur.name)}">${RSI_GROUPS.map((g) => `<label><input type="checkbox" data-ifr-rsil="${g.id}" data-list="${esc(cur.id)}"${listGroups(state.prefs.rsiLists, cur.id).includes(g.id) ? " checked" : ""}> ${esc(g.label)}</label>`).join("")}<small class="dim">Nenhum marcado = a lista não avisa. A chave geral fica em Acompanhados › Escolher ativos.</small></div>` // prettier-ignore
      : "";
  return `<div class="ifr-lists" role="tablist" aria-label="Lista" data-no-swipe>${lists.slice(0, 1).map((l) => tab(l.id, l.name, upSyms(l).length)).join("")}${tab("trig", "🎯 Gatilhos", upSyms(trigListOf()).length)}${tab("track", "Acompanhados", nTrack)}${lists.slice(1).map((l) => tab(l.id, l.name, upSyms(l).length)).join("")}${edit}${side}</div>${menu}`; // prettier-ignore
}

/**
 * Filtros nos cabeçalhos (11/12/2026, pedido do usuário: menu suspenso ao lado do título, várias escolhas):
 * O que fazer, Entrada, Divergência e Estado ganham "▾"; o menu abre embaixo da barra da tabela. Contagem = o que
 * ficaria com a opção (os outros filtros valendo).
 */
function trCell(r) {
  const x = r.tr;
  if (!x || x.key === "wait") return `<span class="dim" title="Precisa de 3 h de pregão de hoje">⏳${x?.need ? ` faltam ${x.need * 5} min` : ""}</span>`; // prettier-ignore
  const t = Number.isFinite(x.t) ? ` <small>t ${x.t.toFixed(1)}</small>` : "";
  if (x.key === "up") return `<b class="dg-todo up">▲ Alta</b>${t}`;
  if (x.key === "down") return `<b class="dg-todo down">▼ Baixa</b>${t}`;
  return `<span class="dim">${x.key === "rev" ? "↔ Vai e volta" : "– Sem tendência"}</span>`;
}
/** Escadinha: 🪜 + alta dos últimos 30 min; apagada, degraus de 5 min subindo (N/6). */
function escCell(r) {
  const x = escCellData(r.esc);
  if (!x)
    return '<span class="dim" title="Sem leitura agora: precisa de 60 min seguidos de negócios e do último há menos de 15 min">–</span>';
  const at = `role="button" tabindex="0" title="${esc(x.tip)}" aria-label="${esc(x.tip)}"`;
  return x.on
    ? `<b class="dg-todo up tt" ${at}>${x.main} <small>${x.small}</small></b>`
    : `<span class="dim tt" ${at}>${x.main}</span>`;
}
/** Velocidade: posição entre os que sobem na lista + ritmo × regularidade (%/min); ↑ acelerando, ↓ perdendo força. */
function spdCell(r) {
  const x = r.spd;
  if (!x)
    return '<span class="dim" title="Sem leitura agora: precisa de 10 min seguidos de negócios e do último há menos de 15 min">–</span>';
  const n = r.spdPos;
  const tip = speedTip(x, n);
  const at = `tabindex="0" role="button" title="${esc(tip)}" aria-label="${esc(tip)}"`;
  if (!n) return `<span class="dim tt" ${at}>${signed(x.v, 3)}</span>`;
  return `<span class="ifr-spd tt" ${at}><b class="dg-n${n <= 3 ? " up" : ""}">${n}º</b> <small>${speedTxt(x.v)}${x.acc > 0 ? " ↑" : x.acc < 0 ? " ↓" : ""}</small></span>`; // prettier-ignore
}
/** Liquidez: posição na lista + giro de hoje em US$ + volume contra o normal do horário. */
function liqCell(r) {
  const l = r.liq;
  if (!l) return '<span class="dim" title="Sem volume deste pregão na fonte (ainda não negociou, carregando ou não é ação/ETF dos EUA)">–</span>'; // prettier-ignore
  const n = r.liqPos;
  const tip = liqTip(l, n);
  const c = l.x == null ? "" : l.x >= LIQ.hot ? "up" : "";
  const x = l.x == null ? "" : ` · <span class="${c}">${num(l.x, 1)}x${liqArrow(l.x)}</span>`;
  return `<span class="ifr-spd tt" tabindex="0" role="button" title="${esc(tip)}" aria-label="${esc(tip)}">${n ? `<b class="dg-n${n <= 3 ? " up" : ""}">${n}º</b> ` : ""}<small>US$ ${usdTxt(l.usd)}${x}</small></span>`; // prettier-ignore
}
const ESC_OPTS = [["on", "🪜 Subindo em escadinha"], ["off", "Sem escadinha"]]; // prettier-ignore
const FLT_COLS = { ix: "ix", esc: "esc", liq: "liq", tr: "tr", todo: "tone", entry: "entry", div: "div", st: "st", side: "side", m1: "m1", m5: "m5", m15: "m15", m60: "m60" }; // prettier-ignore
const WIN_TITLE = { m1: "IFR 1m", m5: "IFR 5m", m15: "IFR 15m", m60: "IFR 60m" };
const ZONE_CLS = { lo: "up", ob: "down", na: "dim" };
const RNG_TITLE = { liq: "Liquidez (US$ mi)", spd: "Velocidade", rank: "Nota de entrada", px: "Preço", mom: "Momento", reg: "Tendência", exh: "Exaustão", corr: "Correção", comp: "Composto" }; // prettier-ignore
function fltBtn(f, id) {
  const k = FLT_COLS[id];
  if (!k && !RNG_VAL[id]) return "";
  const n = (!k ? 0 : k === "tone" ? f.tones.length : k === "entry" ? (f.entry ? 1 : 0) : f[k].length) + (f.rng[id] ? 1 : 0); // prettier-ignore
  const open = openMenu === `col:${id}`;
  return ` <button type="button" class="dg-flt${n ? " on" : ""}" data-no-sort data-ifr-menu="col:${id}" aria-expanded="${open}" aria-label="Filtrar esta coluna" title="Filtrar esta coluna (várias escolhas)">▾${n ? `<small>${n}</small>` : ""}</button>`; // prettier-ignore
}
let menuPos = null; // posição do filtro aberto (fica ao marcar opções)
function placeMenu(at) {
  const m = document.querySelector(".ifr-fmenu");
  if (!m) return;
  const w = Math.min(m.offsetWidth, innerWidth - 16);
  m.style.left = `${Math.max(8, Math.min(at.left, innerWidth - w - 8))}px`;
  const below = at.bottom + 6;
  m.style.top = `${below + m.offsetHeight > innerHeight - 8 ? Math.max(8, at.top - m.offsetHeight - 6) : below}px`;
  m.style.visibility = "visible";
  menuPos = { left: m.style.left, top: m.style.top };
}
function fltMenu(f, all) {
  const id = openMenu?.startsWith("col:") ? openMenu.slice(4) : null;
  if (!id || (!FLT_COLS[id] && !RNG_VAL[id])) return "";
  const cnt = (skip, ok) => all.filter((r) => ifrPass(r, f, skip) && ok(r)).length;
  const box = (attr, on, label, n, cls = "") => `<label><input type="checkbox" ${attr}${on ? " checked" : ""}> <span class="${cls}">${label}</span> <small class="dim">${n}</small></label>`; // prettier-ignore
  let opts = "";
  let title = "";
  if (id === "liq") {
    title = "Liquidez hoje";
    opts = LIQ_OPTS.map(([k, l]) => box(`data-ifr-chk="liq" value="${k}"`, f.liq.includes(k), l, cnt("liq", (r) => liqIs(r, k)), k === "lo" ? "dim" : k === "hot" ? "up" : "")).join(""); // prettier-ignore
  } else if (RNG_TITLE[id]) {
    title = RNG_TITLE[id];
  } else if (id === "todo") {
    title = "O que fazer";
    opts = TONES.filter(([t]) => t !== "all").map(([t, l]) => box(`data-ifr-chk="tones" value="${t}"`, f.tones.includes(t), l, cnt("tone", (r) => r.todo.tone === t), TONE_CLS[t] ?? "")).join(""); // prettier-ignore
  } else if (id === "ix") {
    title = "Motor intraday";
    opts = IX_OPTS.map(([k, l]) => box(`data-ifr-chk="ix" value="${k}"`, f.ix.includes(k), l, cnt("ix", (r) => (r.ix?.key ?? "na") === k), k === "up_conf" || k === "up_emerg" || k === "open" ? "up" : k === "down" || k === "risk" ? "down" : "dim")).join(""); // prettier-ignore
    // chave do push do motor com o app fechado (prefs.ixPush, nuvem); desligada = só tela e registro
    opts += `<label class="ifr-ixpush"><input type="checkbox" data-ix-push${state.prefs?.ixPush !== false ? " checked" : ""}> 🔔 Push no celular (alta e risco, app fechado)</label>`; // prettier-ignore
  } else if (id === "tr") {
    title = "Tendência curta";
    opts = TR_OPTS.map(([k, l]) => box(`data-ifr-chk="tr" value="${k}"`, f.tr.includes(k), l, cnt("tr", (r) => (r.tr?.key ?? "wait") === k), k === "up" ? "up" : k === "down" ? "down" : "dim")).join(""); // prettier-ignore
  } else if (id === "esc") {
    title = "Escadinha";
    opts = ESC_OPTS.map(([k, l]) => box(`data-ifr-chk="esc" value="${k}"`, f.esc.includes(k), l, cnt("esc", (r) => (r.esc?.on ? "on" : "off") === k), k === "on" ? "up" : "dim")).join(""); // prettier-ignore
  } else if (id === "entry") {
    title = "Entrada";
    opts = box('data-ifr-chk="entry" value="1"', f.entry, "✅ Só bom ponto de entrada", cnt("entry", (r) => r.entry), "up"); // prettier-ignore
  } else if (id === "div") {
    title = "Divergência";
    opts = [...DIV_OPTS, ["none", "Sem divergência"]].map(([k, l]) => box(`data-ifr-chk="div" value="${k}"`, f.div.includes(k), l, cnt("div", (r) => divKey(r.div) === k), k === "down" ? "down" : k === "none" ? "dim" : "up")).join(""); // prettier-ignore
  } else if (id === "side") {
    title = "Movimento";
    opts = SIDE_OPTS.map(([k, l]) => box(`data-ifr-chk="side" value="${k}"`, f.side.includes(k), l, cnt("side", (r) => sideKey(r) === k), k === "up" ? "up" : k === "down" ? "down" : "dim")).join(""); // prettier-ignore
  } else if (WIN_TITLE[id]) {
    title = WIN_TITLE[id];
    opts = ZONE_OPTS.map(([k, l]) => box(`data-ifr-chk="${id}" value="${k}"`, f[id].includes(k), l, cnt(id, (r) => zoneKey(r, id) === k), ZONE_CLS[k] ?? "")).join(""); // prettier-ignore
  } else {
    title = "Estado";
    const sts = Object.keys(STATES).map((k) => [k, cnt("st", (r) => r.sm?.st === k)]).filter(([k, n]) => n || f.st.includes(k)); // prettier-ignore
    opts = sts.map(([k, n]) => box(`data-ifr-chk="st" value="${k}"`, f.st.includes(k), esc(STATES[k].label), n, STATES[k].tone)).join("") || '<span class="dim">Sem estado calculado ainda.</span>'; // prettier-ignore
  }
  if (RNG_VAL[id]) {
    const [lo, hi] = f.rng[id] ?? [null, null];
    const vs = all.map((r) => RNG_VAL[id](r)).filter(Number.isFinite);
    const span = vs.length ? `<small class="dim">nesta lista: ${Math.round(Math.min(...vs) * 100) / 100} a ${Math.round(Math.max(...vs) * 100) / 100}</small>` : ""; // prettier-ignore
    const inp = (side, v, ph) => `<input type="number" step="any" inputmode="decimal" class="ifr-rng" data-ifr-rng="${id}" data-side="${side}" value="${v ?? ""}" placeholder="${ph}" aria-label="${ph}">`; // prettier-ignore
    opts += `<span class="ifr-rngrow">Faixa${id === "liq" ? " em US$ milhões" : ""}: de ${inp(0, lo, "mín.")} até ${inp(1, hi, "máx.")} <small class="dim">${all.filter((r) => ifrPass(r, f)).length} ficam</small> ${span}</span>`; // prettier-ignore
  }
  return `<div class="dg-menu ifr-fmenu pop" style="${menuPos ? `left:${menuPos.left};top:${menuPos.top}` : "visibility:hidden"}" role="group" aria-label="Filtrar pela coluna ${title}"><b>${title}</b>${opts}<span class="ifr-fmenu-ft"><button type="button" class="btn small ghost" data-ifr-colclear="${id}">Limpar coluna</button><button type="button" class="btn small" data-ifr-menu="${openMenu}">Fechar</button></span></div>`; // prettier-ignore
}

/** Resumo dos filtros ligados (pílulas que removem) + Limpar filtros. */
/** Linha-resumo acima da tabela: quantos ativos em cada tom do "O que fazer". */
export function toneSum(rows) {
  const n = { sell: 0, buy: 0, wait: 0, hold: 0 };
  for (const r of rows) if (r.todo?.tone in n) n[r.todo.tone]++;
  return `<b class="down">${n.sell} proteger</b> · <b class="up">${n.buy} comprar</b> · <b class="wait">${n.wait} aguardar</b> · <span class="dim">${n.hold} manter</span>`; // prettier-ignore
}

function filtersHtml(f, all = []) {
  const pills = [
    ...f.tones.map((t) => [`tones:${t}`, `O que fazer: ${TONES.find(([k]) => k === t)?.[1] ?? t}`]),
    ...(f.entry ? [["entry:1", "✅ Entrada"]] : []),
    ...f.div.map((k) => [
      `div:${k}`,
      `Divergência: ${[...DIV_OPTS, ["none", "sem"]].find(([x]) => x === k)?.[1] ?? k}`,
    ]),
    ...f.st.map((k) => [`st:${k}`, `Estado: ${STATES[k]?.label ?? k}`]),
    ...f.ix.map((k) => [`ix:${k}`, `Motor: ${IX_OPTS.find(([x]) => x === k)?.[1] ?? k}`]),
    ...f.esc.map((k) => [`esc:${k}`, `Escadinha: ${ESC_OPTS.find(([x]) => x === k)?.[1] ?? k}`]),
    ...f.liq.map((k) => [`liq:${k}`, `Liquidez: ${LIQ_OPTS.find(([x]) => x === k)?.[1] ?? k}`]),
    ...f.tr.map((k) => [`tr:${k}`, `Tendência: ${TR_OPTS.find(([x]) => x === k)?.[1] ?? k}`]),
    ...f.side.map((k) => [`side:${k}`, `Movimento: ${SIDE_OPTS.find(([x]) => x === k)?.[1] ?? k}`]),
    ...RSI_WINS.flatMap((w) =>
      f[w].map((k) => [
        `${w}:${k}`,
        `${WIN_TITLE[w]}: ${ZONE_OPTS.find(([x]) => x === k)?.[1] ?? k}`,
      ]),
    ),
    ...Object.entries(f.rng).map(([c, [lo, hi]]) => [`rng:${c}`, `${RNG_TITLE[c] ?? WIN_TITLE[c] ?? c}: ${lo ?? "…"} a ${hi ?? "…"}`]), // prettier-ignore
  ];
  if (!pills.length) return `<p class="ifr-sum">${toneSum(all)}<span class="ifr-fi dim" title="Filtre pelo ▾ ao lado do título das colunas (várias escolhas; números aceitam faixa mín./máx.). Ordene clicando no título." aria-label="Como filtrar">ⓘ filtros</span></p>`; // prettier-ignore
  return `<p class="ifr-sum">${toneSum(all)}</p><div class="ifr-f" data-no-swipe>${pills.map(([v, l]) => `<button type="button" class="dg-chip on" data-ifr-unset="${esc(v)}" title="Tirar este filtro">${esc(l)} ×</button>`).join("")}<button type="button" class="btn small ghost" data-ifr-clear>Limpar filtros</button></div>`; // prettier-ignore
}

/** "Como ler" recolhido: as mesmas explicações dos balões, para o celular (sem mouse). */
function legendHtml() {
  const it = [["Motor intraday", TIP.ix], ["Escadinha", TIP.esc], ["Velocidade", TIP.spd], ["Liquidez hoje", TIP.liq], ["O que fazer (agora)", TIP.todo], ["Nota de entrada", TIP.rank], ["Swing 2–5 dias", TIP.swing], ["Faixa do IFR", TIP.band], ["Divergência", TIP.div], ["Estado", TIP.st], ["Movimento", TIP.side], ["Momento", TIP.mom], ["Tendência", TIP.reg], ["Exaustão", TIP.exh], ["Correção", TIP.corr], ["IFR 5m", TIP.m5]]; // prettier-ignore
  return `<details class="ifr-leg" data-no-swipe><summary class="dim">ⓘ Como ler as colunas (passe o mouse no título)</summary><dl>${it.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl><p class="dim">Não precisa cruzar as colunas: o O que fazer e a Nota já juntam tudo (as demais explicam o porquê). Duas janelas: O que fazer/Nota = agora, minutos a horas; Swing = decide no fechamento e fica 2 a 5 pregões.</p></details>`; // prettier-ignore
}

/** Linha acima da tabela: os 5 que sobem mais rápido na lista aberta (no celular a coluna fica fora da tela). */
export function fastHtml(rows) {
  const top = rows.filter((r) => r.spdPos && r.spdPos <= 5).sort((a, b) => a.spdPos - b.spdPos);
  if (!top.length) return rows.some((r) => r.spd) ? '<p class="ifr-fast dim">Mais rápidos agora: nenhum ativo desta lista está subindo.</p>' : ""; // prettier-ignore
  return `<p class="ifr-fast" title="${esc(TIP.spd)}"><span class="dim">Mais rápidos agora:</span> ${top.map((r) => `<button type="button" class="dg-chip" data-sym="${esc(r.sym)}" title="Abrir o gráfico">${r.spdPos}º ${esc(r.sym)} <small>${speedTxt(r.spd.v)}${r.spd.acc > 0 ? " ↑" : r.spd.acc < 0 ? " ↓" : ""}</small>${r.esc?.on ? " 🪜" : ""}</button>`).join(" ")}</p>`; // prettier-ignore
}

/** Linha acima da tabela: os 5 com maior giro no pregão, na lista aberta. */
export function liqHtml(rows) {
  const top = rows.filter((r) => r.liqPos && r.liqPos <= 5).sort((a, b) => a.liqPos - b.liqPos);
  if (!top.length) return "";
  const d = top[0].liq;
  return `<p class="ifr-fast" title="${esc(TIP.liq)}"><span class="dim">Mais líquidos ${d.today ? "hoje" : `no pregão de ${d.day.slice(8)}/${d.day.slice(5, 7)}`}:</span> ${top.map((r) => `<button type="button" class="dg-chip" data-sym="${esc(r.sym)}" title="Abrir o gráfico">${r.liqPos}º ${esc(r.sym)} <small>US$ ${usdTxt(r.liq.usd)}${r.liq.x == null ? "" : ` · ${num(r.liq.x, 1)}x${liqArrow(r.liq.x)}`}</small></button>`).join(" ")}</p>`; // prettier-ignore
}

/** Tabela "IFR inteligente": Acompanhados ou uma lista da Watchlist; filtros por coluna. */
export function rsiTableHtml(now = Date.now()) {
  const o = rsiReads(now);
  const f = ifrF();
  // "Carteira" fixa: sempre as posições atuais (10/12/2026, pedido do usuário)
  const lists = [{ id: "port", name: "Carteira", syms: portSyms() }, trigListOf(), ...watchLists(state.prefs).filter((l) => l.syms?.length)]; // prettier-ignore
  if (f.list !== "track" && !lists.some((l) => l.id === f.list)) f.list = "track";
  const L = lists.find((l) => l.id === f.list);
  const inList = L ? new Set(upSyms(L)) : null;
  const nTrack = o.rows.filter((r) => r.tracked).length;
  const mkt = pendScore(state.flow, state.live?.quotes, o.ses); // pêndulo: dado secundário da decisão
  const all = o.rows.filter((r) => (inList ? inList.has(r.sym) : r.tracked)).map(({ sym, read, tail, live, tr, band, warm60, esc, spd, liq }) => ({ ...ifrRow(sym, read, tail, live, { tr, band, warm60, mkt }), tr, esc, spd, liq })); // prettier-ignore
  // posição da velocidade na lista aberta inteira (antes dos filtros: filtrar não muda quem é o 1º)
  const pos = speedRank(all);
  const lpos = liqRank(all);
  for (const r of all) {
    r.spdPos = pos.get(r.sym) ?? null;
    r.liqPos = lpos.get(r.sym) ?? null;
  }
  // motor intraday (1 min) só nos ativos da lista mostrada (mesmo motor do push; docs/MOTOR-INTRADAY.md)
  const ix = ixLive(
    all.map((r) => r.sym),
    now,
  );
  for (const r of all) r.ix = ix[r.sym];
  if (f.list === "trig") {
    const tg = trigCfg(state.prefs?.trig);
    for (const r of all) r.trigSide = tg[r.sym] ?? null;
  }
  // ordem padrão (antes de arrastar): carteira em queda forte no topo; depois a melhor nota de entrada
  all.sort((a, b) => b.alarm - a.alarm || (TR_RANK[a.tr?.key] ?? 4) - (TR_RANK[b.tr?.key] ?? 4) || (b.rank.score ?? -1) - (a.rank.score ?? -1) || (SEV[a.sm?.st] ?? 9) - (SEV[b.sm?.st] ?? 9)); // prettier-ignore
  const rows = all.filter((r) => ifrPass(r, f));
  const cut = inList && inList.size > all.length ? ` · ${all.length} de ${inList.size} (limite de ${MAX_SYMS} ativos calculados)` : ""; // prettier-ignore
  const escOn = state.prefs?.escAlert !== false;
  const tools = `<input type="search" class="dg-q" data-ifr-q placeholder="Buscar ticker" value="${esc(f.q)}" aria-label="Buscar ticker" autocapitalize="characters"><button type="button" class="btn small ghost${escOn ? " on" : ""}" data-ifr-escal aria-pressed="${escOn}" title="Avisar quando um ativo da carteira ou das listas sobe quase sem parar há 30 min e ainda com força (1 vez por sessão, com o QQQ subindo; app aberto e fechado)">🪜 Avisos ${escOn ? "ligados" : "desligados"}</button>`; // prettier-ignore
  const when = o.at ? new Date(o.at).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : "–"; // prettier-ignore
  const empty = all.length ? "Nenhum ativo com esse filtro." : o.loading ? "Carregando as barras…" : L ? "Lista sem ativos dos EUA." : "Nenhum ativo ligado: use Escolher ativos."; // prettier-ignore
  return `<section class="card ifr-sec" data-keep><header class="ifr-h"><h3>IFR inteligente</h3><span class="dim">${HDR_SES[o.ses] ?? "pregão fechado: última leitura com o pós"} · barras de ${when}${cut}</span><span class="ifr-wins" title="${esc(TIP.todo)}"><b>O que fazer e Nota</b> = agora (minutos a horas) · <b>Swing</b> = decide no fechamento, fica 2–5 pregões</span></header>
    ${listTabsHtml(f, lists.filter((l) => l.id !== "trig"), nTrack, f.list === "trig" ? all : [])}
    ${filtersHtml(f, all)}
    ${fastHtml(all)}
    ${liqHtml(all)}
    ${legendHtml()}
    ${gridHtml({ key: "ifr", ver: IFR_LAY_V, cols: IFR_COLS, rows, tools, empty, thExtra: (id) => fltBtn(f, id), after: fltMenu(f, all) })}
  </section>`; // prettier-ignore
}

if (typeof document !== "undefined") {
  initGrid({ ifr: IFR_COLS }, { ifr: IFR_LAY_V });
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-ifr-list],[data-ifr-menu],[data-ifr-clear],[data-ifr-unset],[data-ifr-colclear],[data-ifr-escal]"); // prettier-ignore
    if (!b) return;
    if ("ifrEscal" in b.dataset) {
      state.prefs.escAlert = state.prefs.escAlert === false;
      savePrefs();
      return hooks.render();
    }
    const f = ifrF();
    const d = b.dataset;
    if (d.ifrMenu) {
      openMenu = openMenu === d.ifrMenu ? null : d.ifrMenu;
      menuPos = null;
      const at = b.getBoundingClientRect();
      hooks.render();
      // filtro da coluna abre colado no botão (antes ficava acima da tabela e a tela pulava)
      if (openMenu?.startsWith("col:")) requestAnimationFrame(() => placeMenu(at));
      return;
    }
    if (d.ifrList) {
      openMenu = null;
      return setF({ ...f, list: d.ifrList });
    }
    if (d.ifrUnset) {
      const [k, v] = d.ifrUnset.split(":");
      if (k === "rng") return setF(setRng(setRng(f, v, 0, ""), v, 1, ""));
      return setF(k === "entry" ? { ...f, entry: false } : toggleIn(f, k, v));
    }
    if (d.ifrColclear) {
      const id = d.ifrColclear;
      const k = FLT_COLS[id];
      const rng = { ...f.rng };
      delete rng[id];
      const g = { ...f, rng };
      if (!k) return setF(g);
      return setF(
        k === "entry" ? { ...g, entry: false } : { ...g, [k === "tone" ? "tones" : k]: [] },
      );
    }
    if ("ifrClear" in d) return setF({ ...f, tones: [], entry: false, div: [], st: [], ix: [], tr: [], esc: [], liq: [], side: [], m1: [], m5: [], m15: [], m60: [], rng: {} }); // prettier-ignore
  });
  document.addEventListener("change", (e) => {
    const ixp = e.target.closest?.("input[data-ix-push]");
    if (ixp) {
      state.prefs.ixPush = ixp.checked;
      savePrefs();
      return hooks.render();
    }
    const rg = e.target.closest?.("input[data-ifr-rng]");
    if (rg) return setF(setRng(ifrF(), rg.dataset.ifrRng, +rg.dataset.side, rg.value));
    const ck = e.target.closest?.("input[data-ifr-chk]");
    if (ck) {
      const f = ifrF();
      return setF(ck.dataset.ifrChk === "entry" ? { ...f, entry: ck.checked } : toggleIn(f, ck.dataset.ifrChk, ck.value)); // prettier-ignore
    }
    const c = e.target.closest?.("input[data-ifr-rsil]");
    if (!c) return;
    state.prefs.rsiLists = rsiListApply(state.prefs.rsiLists, c.dataset.list, c.dataset.ifrRsil, c.checked); // prettier-ignore
    savePrefs();
    hooks.render();
  });
  // busca: filtra na hora sem redesenhar (o foco fica no campo); a preferência vale no próximo desenho
  document.addEventListener("input", (e) => {
    const q = e.target.closest?.("input[data-ifr-q]");
    if (!q) return;
    state.prefs.ifrF = { ...ifrF(), q: q.value };
    savePrefs();
    for (const tr of document.querySelectorAll('table[data-dnd="ifr"] tr[data-row-id]'))
      tr.hidden = !matchQ(tr.dataset.rowId, q.value);
  });
}

const loadJ = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
let lastTrack = 0;

/** Avisos com o app aberto: pregão, pré e pós (10/12/2026), com dados frescos; no máximo a cada 15 s (barra nova avisa logo). */
export function trackRsi(now = Date.now()) {
  if (now - lastTrack < 15_000 || typeof localStorage === "undefined") return;
  lastTrack = now;
  const o = rsiReads(now);
  if (o.ses === "closed" || o.loading) return;
  const st = loadJ(STATE_KEY, {});
  const log = loadJ(LOG_KEY, []);
  let changed = false;
  const lmap = listMap();
  const cfgW = rsiWatchCfg(state.prefs?.rsiWatch);
  const mkt = pendScore(state.flow, state.live?.quotes, o.ses);
  const trig = trigCfg(state.prefs?.trig);
  for (const { sym, read: read0, tracked, live, tr, band, warm60 } of o.rows) {
    if (!read0.ok || read0.stale) continue;
    const read = Number.isFinite(live?.px) ? { ...read0, price: live.px } : read0; // aviso com o preço de agora
    const { alerts, next } = rsiTransitions(sym, read, st[sym], now);
    // ponto de entrada ✅ (mesma regra da Watchlist): avisa quando passa de "não" para "sim", com cooldown
    const ent = !!rsiEntry(read)?.ok;
    const was = st[sym]?.entry;
    const entAt = ent && was === false && now - (st[sym]?.entryAt ?? 0) >= RSI_ALERT_CFG.cooldownMin * 60_000 ? now : (st[sym]?.entryAt ?? 0); // prettier-ignore
    const n2 = { ...next, entry: ent, entryAt: entAt };
    if (JSON.stringify(n2) !== JSON.stringify(st[sym])) changed = true;
    if (entAt === now && ent && was === false) {
      const why = rsiEntry(read).why?.join(", ") ?? "";
      const { title, body, advice } = entryAlert(sym, read);
      alerts.push({ key: `rsi|${sym}|entry|${read.bar}`, at: now, sym, ev: "entry", lvl: 1, kind: "info", tf: "m5", title, why, body, advice, price: read.price ?? null, notify: true }); // prettier-ignore
    }
    // carteira em queda forte: avisa quando liga (cooldown 30 min)
    const held = portSyms().includes(sym);
    const dn = held && strongDown(read, n2._sm?.st ?? null);
    if (dn && !st[sym]?.dn && now - (st[sym]?.dnAt ?? 0) >= RSI_ALERT_CFG.cooldownMin * 60_000) {
      n2.dnAt = now;
      const px = Number.isFinite(read.price) ? ` Preço US$ ${read.price.toFixed(2)}` : "";
      alerts.push({ key: `rsi|${sym}|down|${read.bar}`, at: now, sym, ev: "down", lvl: 3, kind: "risco", tf: "m5", title: `${sym}: queda forte na carteira`, why: `tendência ${Math.round(read.reg?.score ?? 0)}, momento ${Math.round(read.mom?.score ?? 0)}`, body: `A tendência virou forte para baixo. Confira o stop na corretora ou reduza.${px}`, price: read.price ?? null, notify: true, mine: true }); // prettier-ignore
    } else if (st[sym]?.dnAt) n2.dnAt = st[sym].dnAt;
    n2.dn = dn;
    if (dn !== !!st[sym]?.dn) changed = true;
    // 🎯 Gatilhos: lado escolhido pelo usuário; mesma decisão da tela (vender = como se tivesse o ativo)
    const side = trig[sym];
    if (side) {
      const sm = shownState(sym, read);
      const div = divSignal(read);
      const todo = decide({ read, sm, entry: ent, div, live, tr, band, mkt, held: side === "sell" ? true : held, warm60 }, screenTodo(read, sm?.st ?? null, ent, div, live)).todo; // prettier-ignore
      const r = trigStep(st[sym]?.tg, trigOn(side, todo, live), now);
      n2.tg = r.next;
      if (r.next.on !== st[sym]?.tg?.on) changed = true;
      if (r.fire) {
        const { title, body } = trigAlert(sym, side, todo, read.price);
        log.push({ key: `trig|${sym}|${side}|${read.bar}`, at: now, sym, ev: `trig-${side}`, title, body, price: read.price ?? null }); // prettier-ignore
        osNotify(title, body, "./?tab=alloc", { tag: `trig-${sym}`, urgent: true });
      }
    }
    st[sym] = n2;
    // aviso de compra só quando a decisão da tela também é comprar (mesma regra de "O que fazer" e da nota)
    const buyOk = () => {
      const sm = shownState(sym, read);
      const div = divSignal(read);
      const ent2 = !!rsiEntry(read)?.ok;
      return decide({ read, sm, entry: ent2, div, live, tr, band, mkt, held, warm60 }, screenTodo(read, sm?.st ?? null, ent2, div, live)).todo.tone === "buy"; // prettier-ignore
    };
    for (const a of alerts) {
      log.push(a);
      if (a.notify === false) continue; // encerramento: só registro
      if ((a.ev === "entry" || a.advice?.tone === "buy") && !buyOk()) continue; // tela não diz comprar: só registro
      if ((live?.falling || live?.late) && (a.ev === "entry" || a.advice?.tone === "buy")) continue; // compra com o preço caindo agora ou esticado (≥ 1 ATR em 30 min): só registro
      // ativo acompanhado (carteira/extras): todos os tipos; ativo de lista: só os tipos escolhidos na lista
      if (a.mine) {
        osNotify(`⚠ ${a.title}`, a.body, "./?tab=alloc", { tag: `rsi-${sym}-down`, urgent: true }); // prettier-ignore
        continue;
      }
      const byTracked = tracked && rsiMayNotify(sym, portSyms(), state.prefs?.rsiWatch);
      if (!byTracked && !rsiListMayNotify(sym, a.ev, lmap, cfgW.notify)) continue;
      osNotify(`${a.kind === "risco" ? "⚠" : "ℹ"} ${a.title}`, a.body, "./?tab=alloc", { tag: `rsi-${sym}-${a.ev}` }); // prettier-ignore
    }
  }
  if (changed) localStorage.setItem(STATE_KEY, JSON.stringify(st));
  if (log.length) localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(-RSI_ALERT_CFG.maxLog)));
  trackEsc(o.rows);
}

const ESC_KEY = "pendulo.escSent"; // chaves já avisadas (1 por ativo por sessão), só no aparelho
/** Escadinha com o app aberto: mesmo aviso do push (mesma tag: o sistema troca em vez de duplicar). */
function trackEsc(rows) {
  const want = new Set(escSyms(state.prefs ?? {}, portSyms(), watchLists(state.prefs)));
  if (!want.size) return;
  const sent = loadJ(ESC_KEY, []);
  const have = new Set(sent);
  let add = 0;
  for (const r of rows)
    for (const a of r.escA ?? []) {
      if (!want.has(r.sym) || have.has(a.key)) continue;
      have.add(a.key);
      sent.push(a.key);
      add++;
      osNotify(a.title, a.body, "./?tab=alloc", { tag: `esc-${r.sym}` });
    }
  if (add) localStorage.setItem(ESC_KEY, JSON.stringify(sent.slice(-400)));
}
