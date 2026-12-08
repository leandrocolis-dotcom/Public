// Motor de sinais, base comum: vereditos, categorias, placar (summarize) e plano (entrada, saída, metas).
// Usado pela análise diária (ta-daily.js) e intradiária (ta-intraday.js). Funções puras.
import * as T from "./ta.js";

const { clamp } = T;

// ───────────────────────── vereditos ─────────────────────────

/** Faixas do placar (-100 a +100). `tone` casa com as cores do site (buy, wait, sell). */
export const VERDICTS = [
  { key: "sell", min: -Infinity, label: "VENDER / REDUZIR", short: "Vender", tone: "sell" },
  { key: "lean-sell", min: -45, label: "Viés de venda", short: "Viés de baixa", tone: "sell" },
  { key: "wait", min: -20, label: "AGUARDAR", short: "Aguardar", tone: "wait" },
  { key: "lean-buy", min: 20, label: "Viés de compra", short: "Viés de alta", tone: "buy" },
  { key: "buy", min: 45, label: "COMPRAR", short: "Comprar", tone: "buy" },
];
export function verdictOf(score) {
  let v = VERDICTS[0];
  for (const x of VERDICTS) if (score >= x.min) v = x;
  return v;
}

export const CATS = {
  tendencia: "Tendência",
  momentum: "Força do movimento",
  volatilidade: "Esticado ou calmo?",
  volume: "Dinheiro (volume)",
  estrutura: "Pisos, tetos e padrões",
  hoje: "Hoje no pregão",
};

export const vote = (cat, id, dir, w, title, text, tip = id) => ({
  cat, id, dir: Number(clamp(dir).toFixed(2)), w, title, text, tip,
}); // prettier-ignore

export function summarize(votes) {
  let sw = 0;
  let s = 0;
  const cats = {};
  for (const v of votes) {
    sw += v.w;
    s += v.w * v.dir;
    const c = (cats[v.cat] ??= { w: 0, s: 0 });
    c.w += v.w;
    c.s += v.w * v.dir;
  }
  const catScores = Object.fromEntries(
    Object.entries(cats).map(([k, c]) => [k, c.w ? c.s / c.w : 0]),
  );
  const score = sw ? Math.round((100 * s) / sw) : 0;
  const sign = Math.sign(score);
  const aligned = Object.values(catScores).filter(
    (x) => sign && Math.sign(x) === sign && Math.abs(x) > 0.12,
  ).length;
  const total = Object.keys(catScores).length;
  const confidence = !sign
    ? "baixa"
    : aligned >= Math.max(4, total - 1)
      ? "alta"
      : aligned >= 3
        ? "média"
        : "baixa";
  return { score, catScores, confidence, aligned, total };
}

// ───────────────────────── plano (entrada, saída, metas) ─────────────────────────

/**
 * Plano de operação a partir de suportes/resistências e de uma "unidade" de risco (ATR).
 * long: stop abaixo do suporte mais próximo (limitado entre stopMin e stopMax unidades);
 * metas na resistência mais próxima que dê ao menos 1,2x o risco, senão 1,5x e 3x o risco.
 * short (vender/reduzir): espelhado; o "stop" é o nível que invalida a ideia.
 */
export function buildPlan({
  dir,
  price,
  unit,
  supports = [],
  resistances = [],
  stopMin = 1,
  stopMax = 3,
}) {
  if (!(price > 0) || !(unit > 0)) return null;
  const long = dir > 0;
  const struct = long
    ? supports.find((s) => s < price - 0.4 * unit)
    : resistances.find((r) => r > price + 0.4 * unit);
  const rawDist =
    struct == null ? 2 * unit : long ? price - struct + 0.25 * unit : struct - price + 0.25 * unit;
  const risk = clamp(rawDist, stopMin * unit, stopMax * unit);
  const stop = long ? price - risk : price + risk;
  const targets = long ? resistances : supports;
  const far = (t) => (long ? t - price : price - t);
  const t1c = targets.find((t) => far(t) >= 1.2 * risk && far(t) <= 4 * risk);
  const t1 = t1c ?? (long ? price + 1.5 * risk : price - 1.5 * risk);
  const t2c = targets.find((t) => far(t) >= 2.4 * risk && far(t) <= 7 * risk && t !== t1c);
  const t2 = t2c ?? (long ? price + 3 * risk : price - 3 * risk);
  return {
    dir: long ? 1 : -1,
    entry: price,
    stop,
    t1,
    t2,
    riskPct: risk / price,
    rr: far(t1) / risk,
    t1Structural: t1c != null,
  };
}
