// IFR inteligente (RSI Intelligence Engine, 10/12/2026, pedido do usuário; docs/IFR-INTELIGENTE.md) — 1/5: cálculo.
// Reaproveita o IFR de Wilder do gráfico (rsi em assets/chart-ta.js: média suavizada de Wilder, nunca média simples).
// Barras: api/intraday?symbols=…&win=rsi (5 pregões de 5 min só do regular: t em s, h, l, c, v, g = gmtoffset)
// e win=m1 (1 min, com pré/pós). 15 e 60 min são montados das barras de 5 min, alinhados à abertura (9h30 NY).
// Valor intrabar (última barra ainda aberta) só para exibir; eventos e scores usam SÓ barras fechadas.
import { rsi } from "./chart-ta.js";

export { rsi };

export const RSI_CFG = Object.freeze({
  tf: Object.freeze({
    m1: Object.freeze({ min: 1, n: 9 }),
    m5: Object.freeze({ min: 5, n: 14 }),
    m15: Object.freeze({ min: 15, n: 14 }),
    m60: Object.freeze({ min: 60, n: 14 }),
  }),
  extra: 6, // barras fechadas além do aquecimento (n + 1) para inclinação de 5 barras
  staleBars: 3, // no pregão, última barra mais velha que 3 barras do tempo gráfico = desatualizado
});

const OPEN_MIN = 570; // 9h30 NY
const CLOSE_MIN = 960; // 16h NY

/** Minuto do dia em NY e data local de um carimbo (s) com o gmtoffset do Yahoo (s). */
export function nyMinute(t, g) {
  const x = t + g;
  return { day: Math.floor(x / 86400), min: Math.floor((x % 86400) / 60) };
}

/**
 * Agrupa barras de 5 min (só do regular) em barras de `span` min alinhadas à abertura.
 * Devolve { t (início, s), h, l, c, v, end (s, fim previsto), parts }.
 */
export function resample(b, span, g = b?.g ?? 0) {
  const out = { t: [], o: [], h: [], l: [], c: [], v: [], end: [], parts: [] };
  if (!b?.t?.length) return out;
  let key = null;
  for (let i = 0; i < b.t.length; i++) {
    const { day, min } = nyMinute(b.t[i], g);
    if (min < OPEN_MIN || min >= CLOSE_MIN) continue;
    const slot = Math.floor((min - OPEN_MIN) / span);
    const k = `${day}|${slot}`;
    if (k !== key) {
      key = k;
      const start = day * 86400 + (OPEN_MIN + slot * span) * 60 - g;
      const endMin = Math.min(OPEN_MIN + (slot + 1) * span, CLOSE_MIN);
      out.t.push(start);
      out.o.push(b.o?.[i] ?? null);
      out.end.push(day * 86400 + endMin * 60 - g);
      out.h.push(b.h?.[i] ?? b.c[i]);
      out.l.push(b.l?.[i] ?? b.c[i]);
      out.c.push(b.c[i]);
      out.v.push(b.v?.[i] ?? 0);
      out.parts.push(1);
    } else {
      const j = out.t.length - 1;
      out.h[j] = Math.max(out.h[j], b.h?.[i] ?? b.c[i]);
      out.l[j] = Math.min(out.l[j], b.l?.[i] ?? b.c[i]);
      out.c[j] = b.c[i];
      out.v[j] += b.v?.[i] ?? 0;
      out.parts[j] += 1;
    }
  }
  return out;
}

/** Barras nativas (5 min ou 1 min) com o fim de cada uma. */
export function withEnds(b, span) {
  const t = b?.t ?? [];
  return { t, o: b?.o ?? t.map(() => null), h: b?.h ?? b?.c ?? [], l: b?.l ?? b?.c ?? [], c: b?.c ?? [], v: b?.v ?? [], end: t.map((x) => x + span * 60) }; // prettier-ignore
}

/**
 * IFR de um tempo gráfico. nowS = agora (s). Separa o valor intrabar do confirmado (última barra FECHADA).
 * Devolve { ok, reason, tf, n, closed: {t,h,l,c,v,r} (só fechadas), live, value, last (t da última fechada), stale }.
 */
export function rsiFrame(bars, tfKey, nowS, { regular = true, cfg = RSI_CFG } = {}) {
  const { min, n } = cfg.tf[tfKey];
  const full = tfKey === "m1" || tfKey === "m5" ? withEnds(bars, min) : resample(bars, min);
  let k = full.t.length;
  while (k > 0 && full.end[k - 1] > nowS) k--; // barras ainda abertas ficam fora do confirmado
  const cl = { t: full.t.slice(0, k), o: full.o.slice(0, k), h: full.h.slice(0, k), l: full.l.slice(0, k), c: full.c.slice(0, k), v: full.v.slice(0, k) }; // prettier-ignore
  const base = { tf: tfKey, n, min, g: bars?.g ?? 0 };
  if (cl.c.length < n + 1 + cfg.extra)
    return { ...base, ok: false, reason: `poucas barras (${cl.c.length} de ${n + 1 + cfg.extra})`, closed: { ...cl, r: [] } }; // prettier-ignore
  const r = rsi(cl.c, n);
  const rAll = full.t.length > k ? rsi(full.c, n) : r;
  const lastEnd = full.end[k - 1];
  const stale = regular && nowS - lastEnd > cfg.staleBars * min * 60;
  return {
    ...base,
    ok: true,
    reason: stale ? "desatualizado" : null,
    stale,
    closed: { ...cl, r },
    value: r.at(-1),
    live: rAll.at(-1),
    last: cl.t.at(-1),
    lastEnd,
  };
}

/** Situação dos dados de um ativo: quais tempos gráficos valem como confirmação. */
export function dataQuality(frames) {
  const out = {};
  for (const [k, f] of Object.entries(frames)) {
    out[k] = !f ? "sem dados" : !f.ok ? f.reason : f.stale ? "desatualizado" : "ok";
  }
  return out;
}

/** Tempo gráfico utilizável para confirmar (existe, aquecido e não desatualizado). */
export const usable = (f) => !!f && f.ok && !f.stale;

/** Só o pregão regular (pré/pós distorcem o IFR). Série sem marca de sessão volta igual. */
export function regOnly(s) {
  if (!s?.s) return s;
  const k = s.s.map((x, i) => (x === "reg" ? i : -1)).filter((i) => i >= 0);
  return { t: k.map((i) => s.t[i]), c: k.map((i) => s.c[i]), g: s.g };
}

/**
 * Motor ÚNICO do IFR (IFR inteligente, Watchlist e gráfico do ativo usam este): 1m IFR 9 nas barras de 1 min do
 * pregão regular; 5/15/60m IFR 14 nas barras de 5 min de `win=rsi` (5 pregões de aquecimento). Puro.
 */
export function rsiFramesOf(s5, s1, nowS, { regular = true } = {}) {
  if (!s5?.t?.length) return null;
  const r1 = s1 ? regOnly(s1) : null;
  return {
    m1: r1?.t?.length ? rsiFrame(r1, "m1", nowS, { regular }) : null,
    m5: rsiFrame(s5, "m5", nowS, { regular }),
    m15: rsiFrame(s5, "m15", nowS, { regular }),
    m60: rsiFrame(s5, "m60", nowS, { regular }),
  };
}

/** Valores por camada (null quando a camada não tem barras suficientes). */
export const frameValues = (fr) =>
  Object.fromEntries(["m1", "m5", "m15", "m60"].map((k) => [k, fr?.[k]?.ok ? fr[k].value : null]));

/** IFR do motor alinhado aos horários de um gráfico de 5 min (barra fora do pregão regular = null). */
export function alignM5(frame, times) {
  const r = frame?.closed?.r;
  if (!frame?.ok || !r?.length) return null;
  const m = new Map(frame.closed.t.map((t, i) => [t, r[i]]));
  return times.map((t) => m.get(t) ?? null);
}
