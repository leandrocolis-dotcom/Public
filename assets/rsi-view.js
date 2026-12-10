// IFR inteligente — 5/5: seção "IFR inteligente" na Carteira › Alocação (a tela de gestão de risco) + avisos com o
// app aberto (osNotify, transição de estado com cooldown). Ativos = só os ligados em prefs.rsiWatch (rsi-watch.js).
// Barras pela central (bars-hub): api/intraday?symbols=…&win=rsi (5 min, 5 pregões) e win=m1 (1 min). Modo sombra:
// não gera ordem nem bloqueia operação; o filtro LONG/SHORT só informa.
import { barsKey, useBars } from "./bars-hub.js";
import { esc } from "./format.js";
import { it, nameTip } from "./info-tips.js";
import { frameValues, rsiFramesOf } from "./rsi-calc.js";
import { corrLabel, exhLabel, momLabel, regimeLabel, rsiFilter, rsiRead } from "./rsi-scores.js";
import { STATES, candidateState, stateLabel } from "./rsi-state.js";
import { DIV_LABEL } from "./rsi-divergence.js";
import { RSI_ALERT_CFG, rsiNarrative, rsiTransitions } from "./rsi-alerts.js";
import { usSession } from "./sessions.js";
import { osNotify } from "./signal-center.js";
import { hooks, savePrefs, state } from "./state.js";
import {
  rsiActiveSyms,
  rsiMayNotify,
  listSymMap,
  rsiListMayNotify,
  rsiWatchApply,
  rsiWatchCfg,
  rsiWatchList,
} from "./rsi-watch.js";
import { rsiEntry } from "./watch-rsi4.js";
import { watchLists } from "./watchlist.js";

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

/** Ativos acompanhados: só os LIGADOS em "Ativos acompanhados no IFR" (carteira ligada por padrão + extras). */
export function rsiSymbols() {
  const tracked = rsiActiveSyms(portSyms(), state.prefs?.rsiWatch).filter(offshore);
  const fromLists = [...listMap().keys()].filter(offshore); // listas da Watchlist com avisos do IFR ligados
  return [...new Set([...tracked, ...fromLists])].slice(0, MAX_SYMS);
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

/** Leituras de todos os ativos acompanhados (sincrono; barras chegam em segundo plano). */
export function rsiReads(now = Date.now()) {
  const syms = rsiSymbols();
  const trackedSet = new Set(rsiActiveSyms(portSyms(), state.prefs?.rsiWatch));
  const b5 = seriesFor(syms, "rsi");
  const b1 = seriesFor(syms, "m1");
  const regular = usSession(now) === "open";
  const nowS = Math.floor(now / 1000);
  const rows = syms.map((sym) => {
    const s5 = b5.series[sym];
    const s1 = b1.series[sym];
    const frames = s5 ? rsiFramesOf(s5, s1, nowS, { regular }) : null;
    const read = frames ? rsiRead(frames) : { ok: false, reason: b5.loading ? "carregando" : "sem barras", values: {} }; // prettier-ignore
    if (frames) (state.rsiVals ??= {})[sym] = frameValues(frames);
    return { sym, read, tracked: trackedSet.has(sym) };
  });
  // resumo para a janela do ativo (painel do IFR): sem importar esta tela de lá
  state.rsiBrief = Object.fromEntries(rows.filter((x) => x.read.ok).map(({ sym, read }) => { const sm = shownState(sym, read); return [sym, { label: sm ? stateLabel(sm.st, read.side) : null, prov: !!sm?.prov, m60: read.mtf?.v?.m60 ?? null, mtf: read.mtf?.kind, pr: read.pr?.label }]; })); // prettier-ignore
  return { rows, regular, loading: b5.loading, at: b5.at, src: "Yahoo (api/intraday)" };
}

const n0 = (x) => (Number.isFinite(x) ? Math.round(x) : "–");
const sgn = (x) => (Number.isFinite(x) ? `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(Math.round(x))}` : "–"); // prettier-ignore
const tone = (x, a = 25) =>
  !Number.isFinite(x) ? "dim" : x >= a ? "up" : x <= -a ? "down" : "dim";
const risk = (x) => (!Number.isFinite(x) ? "dim" : x >= 70 ? "down" : x >= 50 ? "wait" : "dim");
const TF_LAB = { m1: "1m", m5: "5m", m15: "15m", m60: "60m" };
const TF_TIP = { m1: "IFR 9 em barras de 1 min (complementar: nunca decide)", m5: "IFR 14 em 5 min: referência operacional", m15: "IFR 14 em 15 min: confirma o 5 min", m60: "IFR 14 em 60 min: contexto" }; // prettier-ignore
const SEV = { REVERSAO: 0, EXAUSTAO: 1, CORRECAO: 2, DETERIORACAO: 3, ATENCAO: 4, NORMALIZACAO: 5, RECUPERACAO: 6, RETOMADA: 7, NORMAL: 8 }; // prettier-ignore

/** Estado mostrado: o confirmado pela máquina (gravado pelo trackRsi) se é da barra atual; senão o candidato, marcado provisório. */
function shownState(sym, read) {
  const sm = loadJ(STATE_KEY, {})[sym]?._sm;
  if (sm?.st && read?.bar != null && sm.lastBar != null && read.bar - sm.lastBar <= 600)
    return { st: sm.st, prov: !!sm.cand, cand: sm.cand };
  const c = candidateState(read);
  return c ? { st: c.st, prov: true, why: c.why } : null;
}

function valCell(k, v, q) {
  const x = v?.v;
  if (!v || !Number.isFinite(x)) return `<span class="rsi-v dim" title="${esc(`${TF_TIP[k]}. Indisponível: ${q ?? "sem dados"}`)}"><small>${TF_LAB[k]}</small><b>–</b></span>`; // prettier-ignore
  const cls = x >= 70 ? "down" : x <= 30 ? "up" : "";
  const live = Number.isFinite(v.live) && Math.round(v.live) !== Math.round(x) ? `<i title="Valor intrabar (barra ainda aberta): muda até fechar">${n0(v.live)}*</i>` : ""; // prettier-ignore
  return `<span class="rsi-v ${cls}${v.stale ? " dim" : ""}" title="${esc(`${TF_TIP[k]}. ${v.stale ? "Desatualizado: não confirma" : "Barra fechada"}`)}"><small>${TF_LAB[k]}</small><b>${n0(x)}</b>${live}</span>`; // prettier-ignore
}

const chip = (lab, val, cls, tip) =>
  `<span class="rsi-c ${cls}" title="${esc(tip)}"><small>${lab}</small><b>${val}</b></span>`;

function cardHtml(sym, r) {
  const v = r.values ?? {};
  const q = r.quality ?? {};
  const name = state.valuation?.rows?.find((x) => x.sym === sym)?.name;
  const vals = ["m1", "m5", "m15", "m60"].map((k) => valCell(k, v[k], q[k])).join("");
  if (!r.ok)
    return `<article class="rsi-card" data-st="NA"><header><b>${esc(sym)}</b>${nameTip(name)}<span class="rsi-st dim">indisponível</span></header><div class="rsi-vals">${vals}</div><p class="rsi-txt dim">${esc(r.reason ?? "sem leitura")}: sem nota (nada é estimado).</p></article>`; // prettier-ignore
  const sm = shownState(sym, r);
  const stLab = sm ? `${stateLabel(sm.st, r.side)}${sm.prov ? " · provisório" : ""}` : "–";
  const div = r.div
    ? `${DIV_LABEL[r.div.type]} ${r.div.cls}${r.div.multiTf ? " ✓✓" : ""}`
    : r.fs
      ? `failure swing ${r.fs.kind === "bull" ? "alta" : "baixa"} (${r.fs.state})`
      : r.divForming
        ? `${DIV_LABEL[r.divForming.type]} em formação`
        : "nenhuma";
  const fl = rsiFilter(r, 1);
  const fs = rsiFilter(r, -1);
  const chips = [
    chip("Momento", sgn(r.mom?.score), tone(r.mom?.score, 30), `${momLabel(r.mom?.score)} · Δ1 ${sgn(r.mom?.s1)} Δ3 ${sgn(r.mom?.s3)} Δ5 ${sgn(r.mom?.s5)} Δ10 ${sgn(r.mom?.s10)}`), // prettier-ignore
    chip("Tendência", sgn(r.reg?.score), tone(r.reg?.score), `${regimeLabel(r.reg?.score)} · ${Object.entries(r.reg?.kinds ?? {}).map(([k, x]) => `${TF_LAB[k]} ${x}`).join(" · ")}`), // prettier-ignore
    chip("Exaustão", n0(r.exh?.score), risk(r.exh?.score), `${exhLabel(r.exh?.score)}${r.exh?.category ? ` · ${r.exh.category}` : ""}\n${r.exh?.items.map((i) => `${i.why} (+${i.pts})`).join("\n") ?? ""}`), // prettier-ignore
    chip("Correção", `${n0(r.corr?.score)}${r.corr && r.corr.key !== "-" ? ` · ${r.corr.key}` : ""}`, risk(r.corr?.score), `${corrLabel(r.corr?.score)} · ${r.corr?.stage ?? ""}\n${r.corr?.items.map((i) => `${i.why} (+${i.pts})`).join("\n") ?? ""}`), // prettier-ignore
    chip(
      "Divergência",
      esc(div),
      r.div || r.fs?.confirmed ? "wait" : "dim",
      "Só pivôs confirmados contam; em formação só aparece",
    ),
    chip("Composto", sgn(r.comp?.score), tone(r.comp?.score), r.comp?.parts.join(" · ") ?? ""),
  ].join("");
  const px = Number.isFinite(r.price) ? `US$ ${r.price.toFixed(2)}` : "";
  return `<article class="rsi-card" data-st="${sm?.st ?? "NA"}">
    <header><b>${esc(sym)}</b>${nameTip(name)}<span class="rsi-st ${STATES[sm?.st]?.tone ?? "dim"}" title="${esc(sm?.why ?? STATES[sm?.st]?.entry ?? "")}">${esc(stLab)}</span><span class="rsi-px dim">${px}</span></header>
    <div class="rsi-vals">${vals}</div>
    <div class="rsi-chips">${chips}</div>
    <p class="rsi-txt">${esc(rsiNarrative(r, sm))}</p>
    <p class="rsi-obs dim" title="${esc(`LONG: ${fl.why.join(", ")}\nSHORT: ${fs.why.join(", ")}`)}">Observacional: LONG ${esc(fl.q)} · SHORT ${esc(fs.q)} (não muda filtro nem ordem)</p>
  </article>`;
}

/** Seção da Alocação: um cartão por ativo (cabe no celular sem rolagem lateral). */
export function rsiSectionHtml(now = Date.now()) {
  const ctl = watchCtlHtml();
  const o = rsiReads(now);
  o.rows = o.rows.filter((r) => r.tracked); // ativos só de listas da Watchlist avisam, mas não ocupam esta tela
  if (!o.rows.length) return `<details class="card al-rsi" open><summary><b>IFR inteligente</b></summary>${ctl}<p class="dim">Nenhum ativo ligado.</p></details>`; // prettier-ignore
  const sev = (row) => SEV[shownState(row.sym, row.read)?.st] ?? 9;
  const sorted = [...o.rows].sort((a, b) => sev(a) - sev(b) || (b.read.corr?.score ?? -1) - (a.read.corr?.score ?? -1)); // prettier-ignore
  const when = o.at ? new Date(o.at).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : "–"; // prettier-ignore
  const legend = [
    `IFR 1m/5m/15m/60m${it("IFR de Wilder em cada tempo gráfico. 5 min é a referência operacional, 15 min confirma, 60 min dá o contexto, 1 min (IFR 9) só complementa. Só barras FECHADAS contam; * = valor intrabar da barra aberta. Tempo sem barras suficientes ou atrasado aparece como – e não confirma nada.")}`, // prettier-ignore
    `Momento${it("−100 a +100: nível do IFR 5 min, variação em 1/3/5/10 barras, aceleração, cruzamentos de 50/30/70, permanência em extremos e coerência com 15/60 min. Faixas ±30 e ±70. Momento é força agora, não quanto dura.")}`, // prettier-ignore
    `Tendência${it("Regime −100 a +100 pelos 5/15/60 min com faixas adaptativas ao próprio ativo (alta 40–80 com suporte em 40–50; baixa 20–60 com resistência em 50–60, escaladas pela variação do IFR do ativo) e troca de faixa (range shift).")}`, // prettier-ignore
    `Exaustão${it("0 a 100 (25/50/70/85). Só conta desaceleração com o PREÇO ainda avançando; IFR cedendo com preço lateral é normalização e não soma. Exaustão não é reversão: o desfecho pode ser continuidade, consolidação, correção ou reversão.")}`, // prettier-ignore
    `Correção${it("Risco de correção 0 a 100 + estágio: A extensão sem deterioração, B com normalização, C com desaceleração, D com divergência, E correção curta em andamento, F com possível retomada, G com risco de reversão estrutural. VWAP medida em ATR. Não é probabilidade.")}`, // prettier-ignore
    `Divergência${it("Clássicas e ocultas com pivôs confirmados (2 barras fechadas depois), distância mínima, diferença mínima relativa ao ATR, idade e invalidação. Failure swing de Wilder (só IFR) aparece quando não há divergência. 'Em formação' só informa.")}`, // prettier-ignore
    `Estado${it("Máquina de estados: Normal, Atenção, Deterioração, Exaustão, Correção, Possível reversão, Normalização, Recuperação de momentum, Retomada de tendência. Muda só quando o novo estado se repete em 2 barras fechadas de 5 min; 'provisório' = ainda não confirmado.")}`, // prettier-ignore
  ].join(" · ");
  return `<details class="card al-rsi" open><summary><b>IFR inteligente</b> <span class="dim">RSI Intelligence: preço + IFR por ativo (modo sombra)</span></summary>
  ${ctl}
  <p class="rsi-leg dim" data-keep>${legend}</p>
  <div class="rsi-cards">${sorted.map(({ sym, read }) => cardHtml(sym, read)).join("")}</div>
  <p class="dim" data-keep>Fonte ${esc(o.src)} · barras de ${when} · ${o.regular ? "pregão aberto: * = intrabar" : "pregão fechado: última leitura, sem avisos"}. Scores só com barras fechadas; tempo desatualizado não confirma. Pesos registrados sem validação aprovada (docs/ESTUDO-IFR-INTELIGENTE.md): leitura informativa, não bloqueia operação nem envia ordem. Material educacional; não é recomendação de investimento.</p></details>`; // prettier-ignore
}

const loadJ = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
let lastTrack = 0;

/** Avisos com o app aberto: só no pregão regular, com dados frescos; no máximo a cada 60 s. */
export function trackRsi(now = Date.now()) {
  if (now - lastTrack < 60_000 || typeof localStorage === "undefined") return;
  lastTrack = now;
  const o = rsiReads(now);
  if (!o.regular || o.loading) return;
  const st = loadJ(STATE_KEY, {});
  const log = loadJ(LOG_KEY, []);
  let changed = false;
  const lmap = listMap();
  const cfgW = rsiWatchCfg(state.prefs?.rsiWatch);
  for (const { sym, read, tracked } of o.rows) {
    if (!read.ok || read.stale) continue;
    const { alerts, next } = rsiTransitions(sym, read, st[sym], now);
    // ponto de entrada ✅ (mesma regra da Watchlist): avisa quando passa de "não" para "sim", com cooldown
    const ent = !!rsiEntry(read)?.ok;
    const was = st[sym]?.entry;
    const entAt = ent && was === false && now - (st[sym]?.entryAt ?? 0) >= RSI_ALERT_CFG.cooldownMin * 60_000 ? now : (st[sym]?.entryAt ?? 0); // prettier-ignore
    const n2 = { ...next, entry: ent, entryAt: entAt };
    if (JSON.stringify(n2) !== JSON.stringify(st[sym])) changed = true;
    if (entAt === now && ent && was === false) {
      const why = rsiEntry(read).why?.join(", ") ?? "";
      alerts.push({ key: `rsi|${sym}|entry|${read.bar}`, at: now, sym, ev: "entry", lvl: 1, kind: "info", tf: "m5", title: `${sym} — PONTO DE ENTRADA ✅`, why, body: `Bom ponto de entrada pelo IFR inteligente${why ? `: ${why}` : ""}. IFR 5m ${Math.round(read.values?.m5?.v ?? 0)}.`, price: read.price ?? null, notify: true }); // prettier-ignore
    }
    st[sym] = n2;
    for (const a of alerts) {
      log.push(a);
      if (a.notify === false) continue; // encerramento: só registro
      // ativo acompanhado (carteira/extras): todos os tipos; ativo de lista: só os tipos escolhidos na lista
      const byTracked = tracked && rsiMayNotify(sym, portSyms(), state.prefs?.rsiWatch);
      if (!byTracked && !rsiListMayNotify(sym, a.ev, lmap, cfgW.notify)) continue;
      osNotify(`${a.kind === "risco" ? "⚠" : "ℹ"} ${a.title}`, a.body, "./?tab=alloc", { tag: `rsi-${sym}-${a.ev}` }); // prettier-ignore
    }
  }
  if (changed) localStorage.setItem(STATE_KEY, JSON.stringify(st));
  if (log.length) localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(-RSI_ALERT_CFG.maxLog)));
}
