// P&L diário com meta (puro). Pedido do usuário em 01/12/2026: meta de lucro do dia em % de TODO o dinheiro da conta
// do exterior (posições + caixa), parar ao bater e acompanhar no longo prazo se o capital cresce.
// Ajuste do mesmo dia (day trade, carteira muda várias vezes): o resultado é pelo PREÇO MÉDIO, não pela variação do
// ativo. P&L do dia = realizado + aberto − herdado:
//   aberto   = Σ quantidade × (preço agora − preço médio) da posição atual;
//   realizado = vendas do dia: a cada leitura, a quantidade que sumiu × (último preço visto − preço médio);
//   herdado  = o que as posições que vieram de ontem já carregavam no fechamento anterior (quantidade × (fechamento
//              anterior − PM)), gravado na 1ª leitura do dia; sem isso o lucro de dias passados contaria como de hoje.
// Base da meta = patrimônio (posições + caixa) na 1ª leitura do dia (editável). Material educacional.
import { fin } from "./num-util.js";

export const PNL_KEY = "pendulo.pnl";
export const PNL_DEFAULT = Object.freeze({ targetPct: 0.005, lossPct: 0.005 });

/** Configuração válida (metas em fração: 0,005 = 0,5%). */
export function pnlCfg(cfg = {}) {
  const t = fin(+cfg?.targetPct) && +cfg.targetPct > 0 ? +cfg.targetPct : PNL_DEFAULT.targetPct;
  const l = fin(+cfg?.lossPct) && +cfg.lossPct > 0 ? +cfg.lossPct : PNL_DEFAULT.lossPct;
  return { targetPct: t, lossPct: l };
}

/** Leitura da conta agora: patrimônio, posições { sym: [qtd, PM, preço, fechamento anterior] } e o aberto pelo PM. */
export function equityOf(valuation, cashUsd = 0, px = {}) {
  if (!valuation || !fin(valuation.total)) return null;
  const cash = fin(cashUsd) ? cashUsd : 0;
  const pos = {};
  for (const r of valuation.rows ?? []) {
    if (!fin(r.qty) || !fin(r.avg) || !fin(r.price) || !r.qty) continue;
    const prev = fin(r.dayPL) ? r.price - r.dayPL / r.qty : r.price; // aberta hoje: prev = PM
    pos[r.sym] = [r.qty, r.avg, r.price, prev];
  }
  const open = Object.values(pos).reduce((a, [q, m, p]) => a + q * (p - m), 0);
  return { now: valuation.total + cash, cash, invested: valuation.total, pos, open, px };
}

const r4 = (x) => Math.round(x * 1e4) / 1e4;

/**
 * Realizado entre duas leituras: quantidade que saiu × (preço de saída − PM). Preço de saída = preço da posição
 * restante, ou a cotação ao vivo do ativo (`px`) se zerou, ou o último preço visto. Vale para comprado e vendido.
 */
export function realizedBetween(prev = {}, cur = {}, px = {}) {
  let out = 0;
  for (const [sym, [q0, m0, p0]] of Object.entries(prev)) {
    const c = cur[sym];
    const q1 = c && Math.sign(c[0]) === Math.sign(q0) ? c[0] : 0;
    const closed = Math.abs(q0) - Math.abs(q1);
    if (closed > 1e-9)
      out += Math.sign(q0) * closed * ((c?.[2] ?? (px[sym] > 0 ? px[sym] : p0)) - m0);
  }
  return out;
}

/**
 * Atualiza o registro do dia com a leitura `eq` (equityOf) às `now` ms: base da meta e herdado na 1ª leitura,
 * realizado somado leitura a leitura, aberto, máxima/mínima e a 1ª hora em que bateu a meta ou o limite.
 */
export function updateDay(rec, eq, cfg, now = Date.now()) {
  if (!eq || !fin(eq.now)) return rec ?? null;
  const c = pnlCfg(cfg);
  const r = { realAuto: 0, ...(rec ?? {}) };
  if (!fin(r.start)) r.start = eq.now;
  if (!fin(r.targetPct)) r.targetPct = c.targetPct;
  if (!fin(r.lossPct)) r.lossPct = c.lossPct;
  if (!fin(r.carry))
    r.carry = Object.values(eq.pos ?? {}).reduce((a, [q, m, , pc]) => a + q * (pc - m), 0);
  if (r.pos) r.realAuto = r4(r.realAuto + realizedBetween(r.pos, eq.pos, eq.px));
  r.pos = eq.pos ?? {};
  r.open = eq.open ?? 0;
  r.last = eq.now;
  r.at = now;
  const pnl = dayPnl(r);
  r.hi = Math.max(fin(r.hi) ? r.hi : pnl, pnl);
  r.lo = Math.min(fin(r.lo) ? r.lo : pnl, pnl);
  if (!r.hitAt && pnl >= r.targetPct * r.start) r.hitAt = now;
  if (!r.lossAt && pnl <= -r.lossPct * r.start) r.lossAt = now;
  return r;
}

/** Realizado do dia (o informado na tela vence o calculado). */
export const realizedOf = (r) => (fin(r?.realMan) ? r.realMan : (r?.realAuto ?? 0));
/** P&L do dia = realizado + aberto − herdado. */
export const dayPnl = (r) => realizedOf(r) + (r.open ?? 0) - (r.carry ?? 0);

/** Leitura do dia: P&L em US$ e %, progresso até a meta e o que fazer. */
export function dayStatus(rec) {
  if (!rec || !fin(rec.start) || !(rec.start > 0) || !fin(rec.open)) return null;
  const pnl = dayPnl(rec);
  const pct = pnl / rec.start;
  const target = rec.targetPct * rec.start;
  const loss = rec.lossPct * rec.start;
  const state = rec.hitAt ? "meta" : rec.lossAt ? "perda" : "operando";
  return {
    pnl,
    pct,
    realized: realizedOf(rec),
    open: rec.open,
    carry: rec.carry ?? 0,
    target,
    loss,
    progress: target > 0 ? pnl / target : 0,
    left: target - pnl,
    state, // "meta" = bateu a meta: pare; "perda" = bateu o limite de perda: pare; "operando"
    giveBack: rec.hitAt && pnl < target ? target - pnl : 0, // devolveu parte depois de bater
  };
}

/** Dias gravados em ordem: [{ date, ...rec, ...dayStatus }]. */
export function dayList(store = {}) {
  return Object.keys(store)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort()
    .map((date) => ({ date, ...store[date], ...dayStatus(store[date]) }))
    .filter((d) => fin(d.pct));
}

/** Placar de longo prazo: crescimento composto, acerto da meta, média, sequência, queda máxima, mês a mês. */
export function longRun(days) {
  if (!days.length) return null;
  let g = 1;
  let peak = 1;
  let mdd = 0;
  const curve = [];
  for (const d of days) {
    g *= 1 + d.pct;
    peak = Math.max(peak, g);
    mdd = Math.min(mdd, g / peak - 1);
    curve.push({ date: d.date, v: g });
  }
  let streak = 0;
  for (let i = days.length - 1; i >= 0 && days[i].hitAt; i--) streak++;
  const months = {};
  for (const d of days) {
    const m = d.date.slice(0, 7);
    const x = (months[m] ??= { month: m, g: 1, days: 0, hits: 0, losses: 0, pnl: 0 });
    x.g *= 1 + d.pct;
    x.days++;
    x.pnl += d.pnl;
    if (d.hitAt) x.hits++;
    if (d.lossAt && !d.hitAt) x.losses++;
  }
  const pos = days.filter((d) => d.pnl > 0);
  const neg = days.filter((d) => d.pnl < 0);
  const sum = (a) => a.reduce((x, d) => x + d.pnl, 0);
  return {
    days: days.length,
    growth: g - 1,
    pnl: sum(days),
    first: days[0].start,
    last: days.at(-1).start + days.at(-1).pnl,
    hitRate: days.filter((d) => d.hitAt).length / days.length,
    lossRate: days.filter((d) => d.lossAt && !d.hitAt).length / days.length,
    avgPct: days.reduce((a, d) => a + d.pct, 0) / days.length,
    best: days.reduce((a, d) => (d.pct > a.pct ? d : a)),
    worst: days.reduce((a, d) => (d.pct < a.pct ? d : a)),
    winRate: pos.length / days.length,
    payoff: neg.length && pos.length ? sum(pos) / pos.length / Math.abs(sum(neg) / neg.length) : null, // prettier-ignore
    streak,
    mdd,
    curve,
    months: Object.values(months).map((m) => ({ ...m, ret: m.g - 1 })),
  };
}
