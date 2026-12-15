// Motor Intraday V1 com o app FECHADO: a Edge Function `push` (a cada minuto do pré, pregão e pós) refaz o trecho de agora
// (pré 4:00–9:30, pregão, pós até 20:00; cada um uma instância própria, 15/12/2026) de cada ativo
// pelo MESMO motor (replay das barras de 1 min fechadas, assets/ix-engine.js) e manda só o que nasceu nos últimos
// FRESH_MIN minutos; a chave estável do aviso (ix-notify.js) fica em pendulo_push_sent e não repete. Sem memória
// própria: refazer a sessão inteira dá os mesmos eventos para os mesmos dados (paridade streaming × replay).
//
// Universo (pedido do usuário, 14/12/2026): o mesmo dos avisos do IFR — acompanhados + listas com 🔔
// (rsiPushSyms). M3 só nos ativos que estão na carteira. Push de tendência só na alta (ix-notify.js).
// Registro: os eventos dos últimos LOG_MIN minutos vão para pendulo_ix_log (insert on conflict do nothing: evento
// já gravado nunca é reescrito) e a cobertura do dia para pendulo_ix_cov (a Edge Function grava).
//
// Abertura oficial: o servidor não sabe QUANDO ela chegou; ela entra no replay só a partir da barra mais nova
// (antes vale o proxy do 1º candle), como o app ao vivo que a recebe depois [NE].
// Limite do M3 = `pstop` da Alocação, que já tem aviso próprio ("⛔ Limite de perda", assets/alloc-alerts.js): o
// LIMITE do M3 fica só no registro para não mandar dois avisos do mesmo fato [desvio registrado].
import { createEngine } from "./ix-engine.js";
import { createNotifier } from "./ix-notify.js";
import { positionOf, segmentsFor } from "./ix-feed.js";

export const FRESH_MIN = 3; // o cron pode pular 1–2 minutos
export const LOG_MIN = 15; // janela de gravação do registro a cada rodada (cobre falhas curtas do cron)
export const TAIL_MIN = 5; // trecho já encerrado é refeito só por TAIL_MIN min (encerramento no registro; CPU do push)

/** Chave estável do evento no registro: ativo|data|módulo|variante|tipo|horário (+ id do alerta/simulação). */
export const evKey = (e) =>
  [e.sym, e.date, e.mod, e.var, e.kind, e.t, e.id ?? e.alertId ?? e.regra ?? e.seq].join("|");

/**
 * Replay de UM ativo num trecho (pré, pregão ou pós; 15/12/2026): { engine, pushes, events, ses } ou null.
 * bars = candles fechados SÓ desse trecho (segmentsFor); cada trecho é uma instância nova do motor.
 */
export function ixRunSeg(sym, ses, bars, quote, { nowS, held = null, allocSt = null }) {
  if (!bars.length || !ses.open) return null;
  const reg = ses.seg === "regular";
  const position = held ? positionOf(held, allocSt) : null;
  const eng = createEngine({ sym, ses, prevClose: reg ? (quote?.pc ?? null) : null, position });
  const note = createNotifier({ sym, date: ses.date, seg: ses.seg });
  const pushes = [];
  const last = bars.length - 1;
  bars.forEach((b, i) => {
    if (reg && i === last && quote?.ro > 0)
      eng.feed({ type: "open", px: quote.ro, t: b.t, origem: "oficial" });
    const evs = eng.feed({ type: "bar", bar: b });
    for (const p of note.take(evs).pushes) {
      if (p.t < nowS - FRESH_MIN * 60) continue;
      const evs2 = evs.filter((e) => p.seqs.includes(e.seq));
      if (evs2.every((e) => e.mod === "M3" && e.kind === "LIMITE")) continue; // já avisado pela Alocação
      pushes.push({ key: p.key, title: p.title, body: p.body, topic: "ix", urgent: evs2.some((e) => e.mod === "M3") }); // prettier-ignore
    }
  });
  if (nowS >= ses.closeT) eng.finish();
  return { engine: eng, pushes, events: eng.log, ses };
}

/**
 * Replay de UM ativo até agora: os trechos do dia que ainda importam = o de agora + os que terminaram há até
 * TAIL_MIN (para o registro pegar o encerramento). → [{ engine, pushes, events, ses }] (vazio sem barras).
 */
export function ixRun(sym, series, quote, { nowS, held = null, allocSt = null }) {
  const segs = segmentsFor(series, nowS);
  return segs
    .filter((x, i) => i === segs.length - 1 || nowS - x.ses.closeT <= TAIL_MIN * 60)
    .map((x) => ixRunSeg(sym, x.ses, x.bars, quote, { nowS, held, allocSt }))
    .filter(Boolean);
}

/**
 * Avisos e registro de um usuário. syms = ativos do universo (rsiPushSyms), holdings = [{ sym, qty, avg? }],
 * alloc = estados da Alocação (pstop), series = api/intraday?win=ix, quotes = api/quotes, sent = chaves enviadas.
 * → { alerts, log: [{ ev_key, sym, day, mod, var, kind, t, shadow, payload }], cov: [{ sym, day, payload }] }.
 */
export function ixPushAlerts({
  syms = [],
  holdings = [],
  alloc = {},
  series = {},
  quotes = {},
  nowS,
  sent = new Set(),
  prefs = {},
}) {
  // prettier-ignore
  const alerts = [];
  const log = [];
  const cov = [];
  const heldBy = new Map(holdings.map((h) => [String(h.sym).toUpperCase(), { qty: +h.qty, avg: h.avg ?? h.pm ?? null }])); // prettier-ignore
  for (const sym of syms) {
    if (!series[sym]) continue;
    const runs = ixRun(sym, series[sym], quotes[sym], { nowS, held: heldBy.get(sym) ?? null, allocSt: alloc?.[sym] ?? null }); // prettier-ignore
    for (const r of runs) {
      if (prefs.ixPush !== false) for (const a of r.pushes) if (!sent.has(a.key)) alerts.push(a);
      for (const e of r.events) {
        if (!(e.t >= nowS - LOG_MIN * 60)) continue;
        const { ctx, ...payload } = e;
        log.push({ ev_key: evKey(e), sym, day: r.ses.date, mod: e.mod, var: e.var ?? null, kind: e.kind, t: new Date(e.t * 1000).toISOString(), shadow: !!e.shadow, payload: { ...payload, ctx: ctx ?? null } }); // prettier-ignore
      }
    }
    // pendulo_ix_cov tem uma linha por dia (sym, day): grava só a cobertura do pregão regular, como antes; a do
    // pré/pós não é gravada (os eventos dela vão para o registro com `seg`) [desvio registrado, 15/12/2026]
    const r = runs.find((x) => x.ses.seg === "regular");
    if (r) cov.push({ sym, day: r.ses.date, payload: r.engine.coverage() });
  }
  return { alerts, log, cov };
}
