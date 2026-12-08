// "Quando entrar": estado do módulo, busca de barras (diárias e de 5 min), análise com cache e registro dos ativos vigiados.
import { ASSETS } from "./universe.js";
import { loadMacro, macro, macroTilt } from "./macro.js";
import { nyDate } from "./live.js";
import * as S from "./ta-signals.js";
import { edgeOf, momentumRank, regimeOf } from "./edge.js";
import { leverageOf } from "./etf-fund.js";

const BARS_KEEP = 520;

/** Estado do módulo (não persiste; só preferências simples vão para ctx.prefs). */
export const ta = {
  ohlc: null, ohlcAt: 0, ohlcLoading: false, ohlcErr: null,
  intra: {}, cache: new Map(), bt: new Map(), timer: null, ctxGet: null,
}; // prettier-ignore

/**
 * Separa a resposta de api/intraday?prepost=1: `reg` = só o pregão regular (mesmo formato de antes, para a
 * análise) e `ext` = barras de pré/pós { t, o, h, l, c, v, s } ("pre" | "post"). Sem campo s, tudo é regular.
 */
export function splitSessions(j) {
  const b = j?.bars ?? {};
  const keys = ["t", "o", "h", "l", "c", "v"];
  const pick = (want) => {
    const out = Object.fromEntries(keys.map((k) => [k, []]));
    if (want !== "reg") out.s = [];
    (b.t ?? []).forEach((_, i) => {
      const k = b.s?.[i] ?? "reg";
      if (want === "reg" ? k !== "reg" : k === "reg") return;
      for (const x of keys) out[x].push(b[x]?.[i] ?? (x === "v" ? 0 : null));
      if (want !== "reg") out.s.push(k);
    });
    return out;
  };
  return { reg: { ...j, bars: pick("reg") }, ext: pick("ext") };
}

export function rerender(ctx) {
  if (ctx.prefs.tab !== "entry") return;
  const y = window.scrollY;
  ctx.render();
  window.scrollTo(0, y);
}

export const isOpenNow = (ctx, now = Date.now() / 1000) => {
  if (ctx.live?.market_state) return ctx.live.market_state === "REGULAR";
  const { date, min } = S.nyParts(now);
  const info = S.sessionInfo(date);
  return info.open && min >= 570 && min < info.closeMin;
};

/** Barras diárias do ativo: OHLC do arquivo (ou só fechamentos, se ainda não existir) + o dia de hoje. */
function dailyBars(ctx, code) {
  const o = ta.ohlc?.bars?.[code];
  let b;
  if (o && o.c.length >= 80) {
    b = {
      dates: [...ta.ohlc.dates],
      o: [...o.o],
      h: [...o.h],
      l: [...o.l],
      c: [...o.c],
      v: o.vk.map((x) => x * 1000),
      closeOnly: false,
    };
  } else {
    const s = ctx.prices?.series?.[code];
    if (!s) return null;
    const k = Math.min(BARS_KEEP, s.length);
    const c = s.slice(-k);
    b = {
      dates: ctx.prices.dates.slice(-k),
      o: c,
      h: c,
      l: c,
      c,
      v: c.map(() => 0),
      closeOnly: true,
    };
  }
  return b;
}

/** Acrescenta/atualiza o pregão de hoje com os dados do dia (5 min) ou com a cotação ao vivo. */
function withToday(ctx, code, b, ia) {
  const sym = ASSETS[code].yahoo;
  const open = isOpenNow(ctx);
  if (b.closeOnly) return { bars: b, partial: open };
  const out = {
    ...b,
    dates: [...b.dates],
    o: [...b.o],
    h: [...b.h],
    l: [...b.l],
    c: [...b.c],
    v: [...b.v],
  };
  const lastD = out.dates.at(-1);
  let day = null;
  if (ia)
    day = {
      date: ia.date,
      o: ia.levels.dayO,
      h: ia.levels.dayH,
      l: ia.levels.dayL,
      c: ia.price,
      v: ia.levels.dayV,
    };
  else {
    const q = ctx.live?.quotes?.[sym];
    if (q?.p > 0) {
      const date = nyDate(q.t);
      const base = date === lastD ? out.o.at(-1) : (q.pc ?? out.c.at(-1));
      day = { date, o: base, h: Math.max(base, q.p), l: Math.min(base, q.p), c: q.p, v: q.v ?? 0 };
    }
  }
  if (!day || day.date < lastD) return { bars: out, partial: false };
  if (day.date === lastD) {
    const i = out.c.length - 1;
    out.h[i] = Math.max(out.h[i], day.h);
    out.l[i] = Math.min(out.l[i], day.l);
    out.c[i] = day.c;
    if (day.v > 0) out.v[i] = day.v;
  } else {
    out.dates.push(day.date);
    out.o.push(day.o);
    out.h.push(day.h);
    out.l.push(day.l);
    out.c.push(day.c);
    out.v.push(day.v ?? 0);
  }
  return { bars: out, partial: open };
}

/** Análise diária (com cache por ativo + último dado). */
export function daily(ctx, code, ia = null) {
  const base = dailyBars(ctx, code);
  if (!base) return null;
  const { bars, partial } = withToday(ctx, code, base, ia);
  const key = `${code}|${bars.closeOnly}|${bars.dates.at(-1)}|${bars.c.at(-1)}|${bars.c.length}|${partial}`;
  let hit = ta.cache.get(key);
  if (!hit) {
    const P = S.prepareDaily(bars);
    const a = S.scoreDailyAt(P, P.n - 1, { partialLast: partial });
    hit = { P, a, bars, partial, key };
    if (ta.cache.size > 400) ta.cache.clear();
    ta.cache.set(key, hit);
  }
  return hit;
}

/** Pregão de hoje (5 min) só vale enquanto recente; mais velho que isso, a leitura usa só o quadro diário. */
export const INTRA_MAX_AGE = 10 * 60_000;

/** Histórico do sinal: muda só quando entra um pregão novo (a cotação ao vivo não refaz o teste). */
export function backtestFor(d) {
  const k = `${d.bars.dates.at(-1)}|${d.bars.closeOnly}|${d.bars.c.length}|${d.key.split("|")[0]}`;
  if (!ta.bt.has(k)) {
    if (ta.bt.size > 200) ta.bt.clear();
    ta.bt.set(k, S.backtestDaily(d.P));
  }
  return ta.bt.get(k);
}

/** Regime do mercado (S&P vs. MM200) e momentum 12-1 do universo: uma vez por pregão. O contexto macro (pilares,
 * regime do relógio do investimento e setores) vem de data/macro.json, atualizado todo pregão (macro.js). */
export function marketContext(ctx) {
  const day = ta.ohlc?.dates?.at(-1) ?? ctx.prices?.dates?.at(-1);
  if (ta.mkt?.day === day) return ta.mkt;
  const closes = (code) => ta.ohlc?.bars?.[code]?.c ?? ctx.prices?.series?.[code];
  const map = {};
  for (const [code, a] of Object.entries(ASSETS))
    if (a.group !== "Macro" && closes(code)) map[code] = closes(code);
  loadMacro();
  ta.mkt = { day, regime: regimeOf(closes("SPY")), mom: momentumRank(map), macro: macro.data };
  return ta.mkt;
}

const DECAY = new Set(["VIXY", "TBF"]);
/** Vantagem da decisão neste ativo (lições 13 a 16): histórico em R, regime, momentum e decaimento. */
export function edgeFor(ctx, code, d, dir) {
  if (!dir || d.bars.closeOnly) return null;
  const bt = backtestFor(d);
  const { regime, mom } = marketContext(ctx);
  const lev = leverageOf(code, ASSETS[code]?.name ?? "");
  return edgeOf({
    dir,
    stats: dir > 0 ? bt.buyR : bt.sellR,
    regime,
    mom: mom[code],
    group: ASSETS[code]?.group,
    decay: DECAY.has(code) || (lev && Math.abs(lev.lev) !== 1),
    macro: macroTilt(ASSETS[code]?.yahoo ?? code),
  });
}

export const WATCH_MAX = 5;
ta.watch = {};
