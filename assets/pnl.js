// P&L diário com meta (puro). Pedido do usuário em 01/12/2026: meta de lucro do dia e limite de perda em % de TODO o
// dinheiro da conta do exterior (posições + caixa), parar ao bater e acompanhar no longo prazo se o capital cresce.
// Regra (2º ajuste do usuário no mesmo dia): P&L do dia = patrimônio agora (posição atual a preço ao vivo + caixa)
// − patrimônio da FOTO DO BTG DO DIA ANTERIOR (pendulo_broker_daily, offshore.totalUsd) − aportes do dia. A meta e o
// limite de perda usam esse mesmo número: valorização e desvalorização dos ativos, comprado ou vendido no dia.
// Sem foto anterior, a base é o patrimônio da 1ª leitura do dia (editável). Material educacional.
import { fin } from "./num-util.js";

export const PNL_KEY = "pendulo.pnl";
export const PNL_DEFAULT = Object.freeze({ targetPct: 0.005, lossPct: 0.005 });

/** Configuração válida (metas em fração: 0,005 = 0,5%). */
export function pnlCfg(cfg = {}) {
  const t = fin(+cfg?.targetPct) && +cfg.targetPct > 0 ? +cfg.targetPct : PNL_DEFAULT.targetPct;
  const l = fin(+cfg?.lossPct) && +cfg.lossPct > 0 ? +cfg.lossPct : PNL_DEFAULT.lossPct;
  return { targetPct: t, lossPct: l, lossOn: cfg?.lossOn !== false }; // limite de perda desligável (pedido do usuário)
}

export const PNL_V = 2; // registros de versão anterior são recalculados (a v1 somava realizado/herdado pelo PM)

/** Leitura da conta agora: patrimônio = posições a preço ao vivo + caixa. */
export function equityOf(valuation, cashUsd = 0) {
  if (!valuation || !fin(valuation.total)) return null;
  const cash = fin(cashUsd) ? cashUsd : 0;
  return {
    now: valuation.total + cash,
    cash,
    invested: valuation.total,
    posDayPL: valuation.dayPL ?? null,
  };
}

const NY_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
const nyDay = (sec) => NY_DAY.format(new Date(sec * 1000));

/** Fechamento oficial anterior a `day` de uma cotação: regP se o último regular é de antes de hoje, senão pc. */
export function closeBefore(q, day) {
  if (!q) return null;
  if (q.regP > 0 && q.regT > 0 && nyDay(q.regT) < day) return q.regP;
  return q.pc > 0 ? q.pc : null;
}

/**
 * Patrimônio do exterior no FECHAMENTO do dia anterior a `day` (AAAA-MM-DD): { usd, day, src } ou null.
 * 14/12/2026 (pedido do usuário: a cápsula media contra o preço da abertura): a foto diária do BTG guarda o
 * patrimônio da hora da LEITURA (só pelo botão, muitas vezes de manhã), não do fechamento. Agora as posições da
 * última foto anterior (ou as atuais, sem foto) são reavaliadas pelo fechamento oficial (`closeBefore`) + o caixa
 * da foto. Sem cotação de um ativo, fica o preço da foto. Sem `opts.quotes`, devolve o total da foto (antigo).
 */
export function prevPhoto(daily = [], day, opts = {}) {
  let best = null;
  for (const r of daily ?? []) {
    const d = r.day ?? String(r.as_of ?? r.asOf ?? "").slice(0, 10);
    const usd = r.summary?.offshore?.totalUsd;
    if (d && d < day && fin(usd) && usd > 0 && (!best || d > best.day))
      best = { usd, day: d, row: r };
  }
  const { quotes, holdings, cash } = opts;
  if (!quotes) return best ? { usd: best.usd, day: best.day } : null;
  const off = best?.row?.summary?.offshore;
  const pos =
    Array.isArray(off?.positions) && off.positions.length ? off.positions : best ? null : holdings;
  if (!pos?.length) return best ? { usd: best.usd, day: best.day } : null;
  let sum = 0;
  for (const p of pos) {
    const px = closeBefore(quotes[p.sym], day) ?? (fin(p.price) ? p.price : p.avg);
    if (!fin(px) || !fin(p.qty)) return best ? { usd: best.usd, day: best.day } : null;
    sum += p.qty * px;
  }
  const c = best ? off.cashUsd : cash;
  const usd = Math.round((sum + (fin(c) ? c : 0)) * 100) / 100;
  return { usd, day: best?.day ?? null, src: "close" };
}

/**
 * Atualiza o registro do dia com a leitura `eq` (equityOf) às `now` ms e a foto anterior `photo` (prevPhoto).
 * Base = foto anterior (ou 1ª leitura do dia, ou a base digitada); guarda último patrimônio, máxima/mínima do P&L e
 * a 1ª hora em que bateu a meta ou o limite de perda (as metas valem como estavam naquele dia).
 */
export function updateDay(rec, eq, cfg, now = Date.now(), photo = null) {
  if (!eq || !fin(eq.now)) return rec ?? null;
  const c = pnlCfg(cfg);
  const old = rec && rec.v === PNL_V ? rec : null; // versão antiga: recomeça o dia com a regra nova
  const r = { flow: 0, ...(old ?? {}), v: PNL_V };
  if (rec && !old) for (const k of ["targetPct", "lossPct", "baseMan", "flow"]) if (rec[k] != null) r[k] = rec[k]; // prettier-ignore
  if (!fin(r.first)) r.first = eq.now;
  if (photo && photo.usd !== r.photo && !fin(r.baseMan))
    for (const k of ["hitAt", "lossAt", "hi", "lo"]) delete r[k]; // base mudou: refaz o dia
  r.photo = photo?.usd ?? r.photo ?? null;
  r.photoDay = photo?.day ?? r.photoDay ?? null;
  r.start = fin(r.baseMan) ? r.baseMan : fin(r.photo) ? r.photo : r.first;
  if (!fin(r.targetPct)) r.targetPct = c.targetPct;
  if (!fin(r.lossPct)) r.lossPct = c.lossPct;
  r.last = eq.now;
  r.at = now;
  const pnl = r.last - r.start - (r.flow ?? 0);
  r.hi = Math.max(fin(r.hi) ? r.hi : pnl, pnl);
  r.lo = Math.min(fin(r.lo) ? r.lo : pnl, pnl);
  if (!r.hitAt && pnl >= r.targetPct * r.start) r.hitAt = now;
  r.lossOn = c.lossOn;
  if (!c.lossOn)
    delete r.lossAt; // desligado: não marca, não avisa, não conta no placar
  else if (!r.lossAt && pnl <= -r.lossPct * r.start) r.lossAt = now;
  return r;
}

/** Leitura do dia: P&L em US$ e %, progresso até a meta e o que fazer. */
export function dayStatus(rec) {
  if (!rec || !fin(rec.start) || !fin(rec.last) || !(rec.start > 0)) return null;
  const pnl = rec.last - rec.start - (rec.flow ?? 0);
  const pct = pnl / rec.start;
  const target = rec.targetPct * rec.start;
  const loss = rec.lossPct * rec.start;
  const lossOn = rec.lossOn !== false;
  const state = rec.hitAt ? "meta" : lossOn && rec.lossAt ? "perda" : "operando";
  return {
    pnl,
    pct,
    target,
    loss,
    lossOn,
    progress: target > 0 ? pnl / target : 0,
    left: target - pnl,
    state, // "meta" = bateu a meta: pare; "perda" = bateu o limite de perda: pare; "operando"
    giveBack: rec.hitAt && pnl < target ? target - pnl : 0, // devolveu parte depois de bater
    baseFrom: fin(rec.baseMan) ? "digitada" : fin(rec.photo) ? "foto" : "1ª leitura",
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
    if (d.lossOn !== false && d.lossAt && !d.hitAt) x.losses++;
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
    lossRate: days.filter((d) => d.lossOn !== false && d.lossAt && !d.hitAt).length / days.length,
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
