// Auditoria do Long & Short (30/11/2026): docs/long-short/AUDITORIA-2026-11-30.md. Ferramenta manual, fora do CI.
// Backtest do motor L&S (mesmas funções do app) em barras reais de 5 min. Usuário disciplinado: executa toda ordem
// liberada no limite, atualiza todo stop sugerido, stop da corretora dispara intrabarra (só pregão regular).
// Uso: node sim.mjs <PAR1,PAR2;...> <eod: hold|flat|filters> [capital] [paramsJSON]
import fs from "node:fs";
const A = new URL("../assets/", import.meta.url).href;
const { computeLs } = await import(A + "ls-engine.js");
const { buildInput, parseHistCsv } = await import(A + "ls-input.js");
const { loadBook, rollDay, trackHwm, setStop, recordExecution } = await import(A + "ls-book.js");
const { tradingDay } = await import(A + "ls-clock.js");
const { overnightFilters } = await import(A + "ls-alerts.js");
const { nyClock } = await import(A + "sessions.js");

// barras: JSON do Yahoo (chart, 5m, range=60d, includePrePost=true) salvas como <ATIVO>.json em LS_BARS
const DIR = (process.env.LS_BARS ?? "./bars") + "/";
const pairsArg = (process.argv[2] ?? "SOXL,SQQQ").split(";").map((s) => s.split(","));
const EOD = process.argv[3] ?? "hold";
const CAP = Number(process.argv[4] ?? 25000);
const PU = JSON.parse(process.argv[5] ?? "{}");
const VERBOSE = process.env.V === "1";

function loadBars(s) {
  const r = JSON.parse(fs.readFileSync(DIR + s + ".json", "utf8")).chart.result[0];
  const q = r.indicators.quote[0];
  const b = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
  r.timestamp.forEach((t, i) => {
    if (![q.open[i], q.high[i], q.low[i], q.close[i]].every((x) => x > 0)) return;
    const m = nyClock(t * 1000).min;
    (b.t.push(t),
      b.o.push(q.open[i]),
      b.h.push(q.high[i]),
      b.l.push(q.low[i]),
      b.c.push(q.close[i]));
    (b.v.push(q.volume[i] ?? 0), b.s.push(m < 570 ? "pre" : m < 960 ? "reg" : "post"));
  });
  return b;
}
const UNDER = { SOXL: "SOXX", SOXS: "SOXX", TQQQ: "QQQ", SQQQ: "QQQ", SPXL: "SPY", SPXS: "SPY" };
const etfs = [...new Set(pairsArg.flat())];
const syms = [...new Set([...etfs, ...etfs.map((e) => UNDER[e]), "SPY"])];
const BARS = Object.fromEntries(syms.map((s) => [s, loadBars(s)]));
const idxAt = Object.fromEntries(syms.map((s) => [s, new Map(BARS[s].t.map((t, i) => [t, i]))]));
const DAILY = Object.fromEntries(syms.map((s) => [s, parseHistCsv(fs.readFileSync(new URL(`../data/hist/${s}.csv`, import.meta.url), "utf8")).slice(-330)])); // prettier-ignore
const slice = (b, i0, i1) => ({ t: b.t.slice(i0, i1), o: b.o.slice(i0, i1), h: b.h.slice(i0, i1), l: b.l.slice(i0, i1), c: b.c.slice(i0, i1), v: b.v.slice(i0, i1), s: b.s.slice(i0, i1) }); // prettier-ignore
// últimas ~3 sessões até a barra t (inclusive)
function barsUpTo(s, tSec) {
  const b = BARS[s];
  let hi = b.t.findIndex((x) => x > tSec);
  if (hi < 0) hi = b.t.length;
  return slice(b, Math.max(0, hi - 600), hi);
}
const lastIdx = (s, tSec) => {
  const b = BARS[s];
  let lo = 0, hi = b.t.length - 1, ans = -1; // prettier-ignore
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (b.t[m] <= tSec) ((ans = m), (lo = m + 1));
    else hi = m - 1;
  }
  return ans;
};

// relógio: barras regulares do subjacente do primeiro par (passo de 5 min)
const clockSym = UNDER[etfs[0]];
const steps = BARS[clockSym].t.filter((t, i) => BARS[clockSym].s[i] === "reg");
const days = [...new Set(steps.map((t) => tradingDay(t * 1000)))];
const startDay = days[3];
const endDay = process.env.END ? days[+process.env.END] : "9999"; // 3 pregões de aquecimento (ATR intradiário)

let book = loadBook(null).data;
const plan = (d) => ({ date: d, capital: CAP, calOk: d, pairs: Object.fromEntries(pairsArg.map(([a, b]) => [`${a}-${b}`, { bias: "neutro", trigger: "rompimento", dirPlan: 0 }])) }); // prettier-ignore
const log = [];
const eq = [];
let uid = 0;
const pos = (s) => {
  let q = 0;
  for (const f of book.fills) {
    const o = book.orders.find((x) => x.id === f.orderId);
    if (o?.sym === s) q += (o.side === "COMPRAR" ? 1 : -1) * f.qty;
  }
  return q;
};
function exec(o, price, now, leg, R) {
  const avg = leg.avg;
  const r = recordExecution(book, o, { uid: `u${uid++}`, qty: o.qty, price, ts: now, avg, dir: 1, S: leg.under?.S, R }); // prettier-ignore
  book = r.data;
  log.push({ now, day: tradingDay(now), sym: o.sym, purpose: o.purpose, reason: o.reason, alert: o.alert, qty: o.qty, price, avg, realized: book.journal.at(-1).realized }); // prettier-ignore
}
const quoteOf = (s, i, pc) => {
  const b = BARS[s];
  const P = b.c[i];
  const sp = Math.max(0.01, P * 0.0004); // spread ~4 bp
  return {
    p: P,
    t: b.t[i] + 300,
    b: +(P - sp / 2).toFixed(2),
    a: +(P + sp / 2).toFixed(2),
    pc,
    baT: (b.t[i] + 300) * 1000,
  };
};
let prevDay = null;
for (const t of steps) {
  const now = (t + 300) * 1000; // fechamento da barra
  const day = tradingDay(now);
  if (day < startDay || day > endDay) continue;
  const minET = nyClock(t * 1000).min; // início da barra
  const held = etfs.filter((s) => pos(s) > 0);
  book = rollDay(book, day, held);
  // stops da corretora (intrabarra, só pregão): gap na abertura sai na abertura
  for (const s of held) {
    const st = book.links[s]?.stop;
    const i = idxAt[s].get(t);
    if (!(st > 0) || i === undefined) continue;
    if (BARS[s].l[i] <= st) {
      const px = Math.min(BARS[s].o[i], st);
      const q = pos(s);
      const pr = pairsArg.find((p) => p.includes(s));
      const legAvg = (() => { let qq = 0, a = null; for (const f of book.fills) { const o = book.orders.find((x) => x.id === f.orderId); if (o?.sym !== s) continue; if (o.side === "COMPRAR") { a = qq > 0 ? (qq * a + f.qty * f.price) / (qq + f.qty) : f.price; qq += f.qty; } else { qq -= f.qty; if (qq <= 0) a = null; } } return a; })(); // prettier-ignore
      exec({ id: `${day}|${s}|ZERAR|P1|brk${t}`, pairId: `${pr[0]}-${pr[1]}`, sym: s, purpose: "ZERAR", side: "VENDER", qty: q, reason: "P1", alert: "DEC-07" }, px, now, { avg: legAvg, under: {} }, CAP * 0.005); // prettier-ignore
    }
  }
  // cotações e barras até agora
  const quotes = {};
  const bars = {};
  for (const s of syms) {
    const i = lastIdx(s, t);
    if (i < 0) continue;
    const prevClose = DAILY[s].filter((r) => r.date < day).at(-1)?.c;
    quotes[s] = quoteOf(s, i, prevClose);
    bars[s] = barsUpTo(s, t);
  }
  const daily = Object.fromEntries(syms.map((s) => [s, DAILY[s].filter((r) => r.date <= day)]));
  for (const s of etfs) {
    const q = pos(s);
    if (q > 0) {
      const { positionFrom } = await import(A + "ls-book.js");
      const p0 = positionFrom(null, book, s, null);
      book = trackHwm(book, s, { avg: p0.avg, price: quotes[s].p });
    }
  }
  const { input } = buildInput({ now, rows: [], pairs: pairsArg, quotes, bars, daily, book, plan: plan(day), paramsUser: PU, assetsUser: {}, account: CAP, photoMs: null, events: [] }); // prettier-ignore
  if (input.session !== "REGULAR") continue;
  const out = computeLs(input);
  if (!out.ok) {
    (globalThis.DBG ??= {}).notok = (globalThis.DBG.notok ?? 0) + 1;
    continue;
  }
  if (process.env.D) {
    for (const o of out.orders)
      for (const b of o.blockers) {
        const k = o.reason + ":" + b.id;
        (globalThis.DBG ??= {})[k] = (globalThis.DBG[k] ?? 0) + 1;
      }
    const g = (globalThis.DBG ??= {});
    g.steps = (g.steps ?? 0) + 1;
    for (const p of input.pairs)
      for (const l of [p.long, p.short]) {
        const k =
          "brk:" +
          l.sym +
          ":" +
          (l.under.breakout?.raw ?? "-") +
          ":" +
          (l.under.breakout?.dir ?? "-");
        g[k] = (g[k] ?? 0) + 1;
      }
    if (process.env.D === "2" && g.steps < 3)
      console.log(
        JSON.stringify(out.blockers),
        JSON.stringify(out.errors),
        JSON.stringify(input.pairs[0].long.under).slice(0, 400),
      );
  }
  if (out.portfolio.flags.rsk01 && !book.day.rsk01Locked) book = { ...book, day: { ...book.day, rsk01Locked: true } }; // prettier-ignore
  const legBy = Object.fromEntries(
    input.pairs.flatMap((p) => [p.long, p.short]).map((l) => [l.sym, l]),
  );
  // EOD: política de fim de dia
  const lastBar = minET >= 955;
  const eodNow = minET >= 945;
  let eodZero = [];
  if (EOD === "flat" && lastBar) eodZero = etfs.filter((s) => pos(s) > 0);
  if (EOD === "filters" && eodNow) {
    for (const s of etfs.filter((x) => pos(x) > 0)) {
      const l = legBy[s];
      const m = out.legs.find((x) => x.sym === s);
      const f = overnightFilters({ vix: input.vix ?? 18, atrPct: input.eodCtx?.[s]?.atrPct, value: m.value, maxValueToday: Math.max(book.day.maxValue?.[s] ?? 0, m.value), sessions: l.sessions, L: l.asset.L, decayPp: m.decayPp ?? 0 }); // prettier-ignore
      if (f.filter((x) => x.ok).length < 5) eodZero.push(s);
    }
  }
  for (const o of out.orders) {
    if (o.blocked || o.qty <= 0) continue;
    if (eodZero.includes(o.sym) && o.purpose !== "ZERAR") continue;
    if (EOD !== "hold" && eodNow && (o.purpose === "ENTRAR" || o.purpose === "AUMENTAR")) continue;
    const q = pos(o.sym);
    if ((o.purpose === "REDUZIR" || o.purpose === "ZERAR") && q <= 0) continue;
    exec({ ...o, qty: o.purpose === "ZERAR" ? q : Math.min(o.qty, o.purpose === "REDUZIR" ? q : o.qty) }, o.limit, now, legBy[o.sym], out.portfolio.R); // prettier-ignore
  }
  for (const s of eodZero) {
    const q = pos(s);
    if (q <= 0) continue;
    exec({ id: `${day}|${s}|ZERAR|EOD`, pairId: null, sym: s, purpose: "ZERAR", side: "VENDER", qty: q, reason: "EOD", alert: "EOD-01" }, quotes[s].b, now, legBy[s], out.portfolio.R); // prettier-ignore
  }
  for (const mv of out.stopMoves) {
    if (process.env.NOTRAIL && mv.reason === "TRAIL") continue;
    try {
      if (pos(mv.sym) > 0) book = setStop(book, mv.sym, mv.to, { ts: now });
    } catch {
      // stop que afastaria (setStop recusa): mantém o atual
    }
  }
  // maior valor do dia (filtro de tamanho do overnight)
  const mv = { ...(book.day.maxValue ?? {}) };
  for (const s of etfs) mv[s] = Math.max(mv[s] ?? 0, pos(s) * quotes[s].p);
  book = { ...book, day: { ...book.day, maxValue: mv } };
  // patrimônio marcado a mercado
  const open = etfs.reduce(
    (a, s) => a + (pos(s) > 0 ? (out.legs.find((x) => x.sym === s)?.pnl ?? 0) : 0),
    0,
  );
  const real = log.reduce((a, x) => a + (x.realized ?? 0), 0);
  eq.push({ now, day, eq: real + open });
  if (day !== prevDay) prevDay = day;
}
// resumo
const R = CAP * 0.005;
const real = log.filter((x) => x.realized !== null && x.realized !== undefined);
const byReason = {};
for (const x of real) {
  const k = `${x.reason}/${x.alert}`;
  byReason[k] ??= { n: 0, pnl: 0 };
  byReason[k].n++;
  byReason[k].pnl += x.realized;
}
let peak = 0, dd = 0; // prettier-ignore
for (const e of eq) ((peak = Math.max(peak, e.eq)), (dd = Math.min(dd, e.eq - peak)));
const daysEq = {};
for (const e of eq) daysEq[e.day] = e.eq;
const dvals = Object.values(daysEq);
const dret = dvals.map((v, i) => v - (i ? dvals[i - 1] : 0));
const mean = dret.reduce((a, b) => a + b, 0) / dret.length;
const sd = Math.sqrt(dret.reduce((a, b) => a + (b - mean) ** 2, 0) / dret.length);
const entries = log.filter((x) => x.purpose === "ENTRAR").length;
const adds = log.filter((x) => x.purpose === "AUMENTAR").length;
// trades: do ENTRAR até zerar
const trades = [];
const openT = {};
for (const x of log) {
  if (x.purpose === "ENTRAR")
    openT[x.sym] = { sym: x.sym, day: x.day, pnl: 0, entry: x.price, exits: [] };
  const tr = openT[x.sym];
  if (!tr) continue;
  if (x.realized != null) tr.pnl += x.realized;
  if (x.purpose === "REDUZIR" || x.purpose === "ZERAR") tr.exits.push(`${x.reason}/${x.alert}`);
  if (x.purpose === "ZERAR") (trades.push(tr), delete openT[x.sym]);
}
const wins = trades.filter((x) => x.pnl > 0);
const out = {
  pairs: pairsArg.map((p) => p.join("×")).join(" "),
  eod: EOD,
  days: Object.keys(daysEq).length,
  final: +(eq.at(-1)?.eq ?? 0).toFixed(0),
  finalR: +((eq.at(-1)?.eq ?? 0) / R).toFixed(1),
  maxDD: +dd.toFixed(0),
  maxDDR: +(dd / R).toFixed(1),
  sharpeD: +(sd > 0 ? (mean / sd) * Math.sqrt(252) : 0).toFixed(2),
  entries,
  adds,
  trades: trades.length,
  winRate: trades.length ? +((wins.length / trades.length) * 100).toFixed(0) : null,
  avgWinR: wins.length ? +(wins.reduce((a, b) => a + b.pnl, 0) / wins.length / R).toFixed(2) : null,
  avgLossR: trades.length - wins.length ? +(trades.filter((x) => x.pnl <= 0).reduce((a, b) => a + b.pnl, 0) / (trades.length - wins.length) / R).toFixed(2) : null, // prettier-ignore
  byReason: Object.fromEntries(
    Object.entries(byReason).map(([k, v]) => [k, { n: v.n, R: +(v.pnl / R).toFixed(1) }]),
  ),
};
console.log(JSON.stringify(out));
if (process.env.D) console.log(globalThis.DBG);
if (VERBOSE) for (const x of log) console.log(new Date(x.now).toISOString(), x.sym, x.purpose, x.reason, x.alert, x.qty, x.price, x.realized?.toFixed?.(0) ?? ""); // prettier-ignore
