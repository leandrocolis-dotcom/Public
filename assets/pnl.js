// P&L diário com meta (puro). Pedido do usuário em 01/12/2026: definir a meta de lucro do dia em % de TODO o dinheiro da
// conta do exterior (posições + caixa), parar de operar ao bater e acompanhar no longo prazo se o capital cresce.
// Conta pelo patrimônio, não pela soma das posições: P&L do dia = patrimônio agora − patrimônio de abertura − aportes
// (+ saques). Assim compra e venda no meio do dia (lucro realizado vai para o caixa) entram sem mágica.
// Patrimônio de abertura = posições ao fechamento anterior + caixa, gravado na 1ª leitura do dia (editável).
// Também tem limite de perda do dia (meta sem limite de perda é aposta assimétrica contra você mesmo).
// Material educacional; não é recomendação de investimento.
import { fin } from "./num-util.js";

export const PNL_KEY = "pendulo.pnl";
export const PNL_DEFAULT = Object.freeze({ targetPct: 0.005, lossPct: 0.005 });

/** Configuração válida (metas em fração: 0,005 = 0,5%). */
export function pnlCfg(cfg = {}) {
  const t = fin(+cfg?.targetPct) && +cfg.targetPct > 0 ? +cfg.targetPct : PNL_DEFAULT.targetPct;
  const l = fin(+cfg?.lossPct) && +cfg.lossPct > 0 ? +cfg.lossPct : PNL_DEFAULT.lossPct;
  return { targetPct: t, lossPct: l };
}

/** Patrimônio do exterior agora e na abertura do dia a partir da avaliação (valuePortfolio) e do caixa. */
export function equityOf(valuation, cashUsd = 0) {
  if (!valuation || !fin(valuation.total)) return null;
  const cash = fin(cashUsd) ? cashUsd : 0;
  return {
    now: valuation.total + cash,
    open: valuation.total - (valuation.dayPL ?? 0) + cash,
    cash,
    invested: valuation.total,
    posDayPL: valuation.dayPL ?? null,
  };
}

/**
 * Atualiza o registro do dia com a leitura `eq` (equityOf) às `now` ms. Guarda abertura (1ª leitura), último,
 * máxima e mínima do P&L, e a 1ª hora em que bateu a meta ou o limite de perda (com as metas valendo naquele dia).
 */
export function updateDay(rec, eq, cfg, now = Date.now()) {
  if (!eq || !fin(eq.now)) return rec ?? null;
  const c = pnlCfg(cfg);
  const r = { flow: 0, ...(rec ?? {}) };
  if (!fin(r.start)) r.start = eq.open;
  if (!fin(r.targetPct)) r.targetPct = c.targetPct;
  if (!fin(r.lossPct)) r.lossPct = c.lossPct;
  r.last = eq.now;
  r.at = now;
  const pnl = r.last - r.start - (r.flow ?? 0);
  r.hi = Math.max(fin(r.hi) ? r.hi : pnl, pnl);
  r.lo = Math.min(fin(r.lo) ? r.lo : pnl, pnl);
  if (!r.hitAt && pnl >= r.targetPct * r.start) r.hitAt = now;
  if (!r.lossAt && pnl <= -r.lossPct * r.start) r.lossAt = now;
  return r;
}

/** Leitura do dia: P&L em US$ e %, progresso até a meta e o que fazer. */
export function dayStatus(rec) {
  if (!rec || !fin(rec.start) || !fin(rec.last) || !(rec.start > 0)) return null;
  const pnl = rec.last - rec.start - (rec.flow ?? 0);
  const pct = pnl / rec.start;
  const target = rec.targetPct * rec.start;
  const loss = rec.lossPct * rec.start;
  const state = rec.hitAt ? "meta" : rec.lossAt ? "perda" : "operando";
  return {
    pnl,
    pct,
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
    curve.push({ date: d.date, v: g, eq: d.last });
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
    last: days.at(-1).last,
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
