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
