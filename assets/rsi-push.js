// Avisos do IFR com o app FECHADO (11/12/2026, pedido do usuário: "só notifica quando abro o app"). Antes os avisos
// do IFR saíam só de trackRsi (rsi-view.js) no aparelho aberto. Aqui a Edge Function `push` (a cada minuto no
// pré/pregão/pós) refaz a MESMA conta sem memória própria: repassa as últimas REPLAY barras de 5 min fechadas pelo
// motor (rsiFramesOf → rsiRead → rsiTransitions + ✅ entrada + queda forte da carteira) e só manda o que nasceu nas
// 2 últimas barras; a chave (com a barra) fica em pendulo_push_sent e não repete. Mesmos filtros de trackRsi:
// acompanhados (prefs.rsiWatch) avisam tudo, listas só os tipos escolhidos (prefs.rsiLists), compra com o preço
// caindo/esticado agora não avisa, encerramentos não avisam. Puro.
import { rsiFramesOf } from "./rsi-calc.js";
import { rsiRead } from "./rsi-scores.js";
import { RSI_ALERT_CFG, entryAlert, rsiTransitions } from "./rsi-alerts.js";
import { rsiEntry } from "./watch-rsi4.js";
import { strongDown } from "./ifr-rank.js";
import { liveMove, screenTodo } from "./rsi-live.js";
import { decide, rsiBand } from "./ifr-decide.js";
import { divSignal } from "./rsi-divergence.js";
import { shortTrend } from "./ifr-trend.js";
import { listSymMap, rsiActiveSyms, rsiListMayNotify, rsiMayNotify, rsiWatchCfg } from "./rsi-watch.js"; // prettier-ignore
import { watchLists } from "./watchlist.js";

export const REPLAY = 10; // barras repassadas (aquece máquina de estados e cooldown)
const FRESH = 2; // só avisa o que nasceu nas 2 últimas barras (o cron pode pular 1 minuto)

/** Ativos que o usuário quer ver avisados: acompanhados + os das listas com tipos marcados. */
export function rsiPushSyms(prefs = {}, held = []) {
  const cfg = rsiWatchCfg(prefs.rsiWatch);
  if (cfg.notify === false) return [];
  const map = listSymMap(watchLists(prefs), prefs.rsiLists);
  return [...new Set([...rsiActiveSyms(held, prefs.rsiWatch), ...map.keys()])];
}

const cut = (s, endS) => {
  let n = s.t.length;
  while (n > 0 && s.t[n - 1] + 300 > endS) n--;
  const o = { g: s.g };
  for (const k of ["t", "o", "h", "l", "c", "v", "s"]) if (s[k]) o[k] = s[k].slice(0, n);
  return o;
};

/** Avisos de um ativo: [{ ev, key, title, body, urgent, buy }]. `regular` = pregão aberto. */
export function rsiPushSym(sym, s5, { nowS, regular, held = false, px = null }) {
  if (!s5?.t?.length) return [];
  const end0 = Math.floor(nowS / 300) * 300; // fim da última barra fechada
  let st = {};
  const out = [];
  for (let k = REPLAY - 1; k >= 0; k--) {
    const endS = end0 - k * 300;
    const s = cut(s5, endS);
    const fr = rsiFramesOf(s, null, endS, { regular: true, ext: !regular });
    const read0 = fr ? rsiRead(fr) : null;
    if (!read0?.ok || read0.stale) continue;
    const fresh = k < FRESH;
    const read = fresh && k === 0 && Number.isFinite(px) ? { ...read0, price: px } : read0;
    const tMs = endS * 1000;
    const { alerts, next } = rsiTransitions(sym, read, st, tMs);
    const ent = !!rsiEntry(read)?.ok;
    const was = st.entry;
    const coolOk = (at) => tMs - (at ?? 0) >= RSI_ALERT_CFG.cooldownMin * 60_000;
    const n2 = { ...next, entry: ent, entryAt: st.entryAt, dn: st.dn, dnAt: st.dnAt };
    if (ent && was === false && coolOk(st.entryAt)) {
      n2.entryAt = tMs;
      const { title, body } = entryAlert(sym, read);
      alerts.push({ key: `rsi|${sym}|entry|${read.bar}`, ev: "entry", title, body, buy: true });
    }
    const dn = held && strongDown(read, n2._sm?.st ?? null);
    if (dn && !st.dn && coolOk(st.dnAt)) {
      n2.dnAt = tMs;
      const p = Number.isFinite(read.price) ? ` Preço US$ ${read.price.toFixed(2)}` : "";
      alerts.push({ key: `rsi|${sym}|down|${read.bar}`, ev: "down", title: `${sym}: queda forte na carteira`, body: `A tendência virou forte para baixo. Confira o stop na corretora ou reduza.${p}`, mine: true }); // prettier-ignore
    }
    n2.dn = dn;
    st = n2;
    if (!fresh) continue;
    const live = Number.isFinite(px) ? liveMove(px, fr.m5?.closed?.c, read.ctx?.atr ?? null) : null; // prettier-ignore
    // compra só avisa se a decisão da tela (ifr-decide.js) também é comprar; o pêndulo (secundário) fica de fora aqui
    let buyOk = null;
    const decBuy = () => {
      if (buyOk != null) return buyOk;
      const sm = n2._sm?.st ? { st: n2._sm.st } : null;
      const div = divSignal(read);
      buyOk = decide({ read, sm, entry: ent, div, live, tr: shortTrend(s), band: rsiBand(fr), mkt: null, held, warm60: !!fr.m60?.warming }, screenTodo(read, sm?.st ?? null, ent, div, live)).todo.tone === "buy"; // prettier-ignore
      return buyOk;
    };
    for (const a of alerts) {
      if (a.notify === false) continue;
      const buy = a.buy || a.ev === "entry" || a.advice?.tone === "buy";
      if (buy && (live?.falling || live?.late)) continue;
      if (buy && !decBuy()) continue;
      out.push({ ev: a.ev, key: a.key, title: a.title, body: a.body, kind: a.kind, urgent: !!a.mine, mine: !!a.mine }); // prettier-ignore
    }
  }
  return out;
}

/** Avisos do IFR de um usuário (já filtrados pelas preferências e pelo que já foi enviado). */
export function rsiPushAlerts({
  prefs = {},
  held = [],
  series = {},
  quotes = {},
  nowS,
  regular,
  sent = new Set(),
}) {
  const syms = rsiPushSyms(prefs, held);
  if (!syms.length) return [];
  const map = listSymMap(watchLists(prefs), prefs.rsiLists);
  const tracked = new Set(rsiActiveSyms(held, prefs.rsiWatch));
  const heldSet = new Set(held);
  const out = [];
  for (const sym of syms) {
    const q = quotes[sym];
    const px = !regular && q?.xp > 0 ? q.xp : q?.p > 0 ? q.p : null;
    for (const a of rsiPushSym(sym, series[sym], { nowS, regular, held: heldSet.has(sym), px })) {
      if (sent.has(a.key)) continue;
      if (!a.mine) {
        const byTracked = tracked.has(sym) && rsiMayNotify(sym, held, prefs.rsiWatch);
        if (!byTracked && !rsiListMayNotify(sym, a.ev, map, true)) continue;
      }
      const icon = a.mine ? "⚠" : a.kind === "risco" ? "⚠" : "ℹ";
      out.push({ key: a.key, title: `${icon} ${a.title}`, body: a.body, tag: `rsi-${sym}-${a.ev}`, url: "./?tab=alloc", ...(a.urgent ? { urgent: true } : {}) }); // prettier-ignore
    }
  }
  return out;
}
