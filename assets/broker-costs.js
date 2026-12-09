// Custos de negociação por corretora (09/12/2026, pedido do usuário). Puro, sem DOM.
// Padrão = BTG offshore (todo o patrimônio está lá): corretagem por ordem em faixas do valor da ordem.
//   até US$ 1.000 → US$ 2,50 · de 1.000 a 2.000 → US$ 5,00 · acima de 2.000 → US$ 7,50
// Taxas regulatórias dos EUA (SEC e FINRA TAF) só na venda; spread/slippage estimados por lado (frações).
// Use este módulo para todo cálculo de resultado líquido; não usar % fixo de custo.

import { fin } from "./num-util.js";

export const BROKERS = {
  btg: {
    name: "BTG Pactual (offshore)",
    tiers: [
      { upTo: 1000, fee: 2.5 },
      { upTo: 2000, fee: 5 },
      { upTo: Infinity, fee: 7.5 },
    ],
  },
};

export const DEFAULT_BROKER = "btg";

// SEC: fração do valor vendido; FINRA TAF: por ação vendida, com teto por ordem. Configuráveis.
export const REG_FEES = { sec: 0.0000278, taf: 0.000166, tafMax: 8.3 };

/** Corretagem de uma ordem pelo valor (Q × P). Valor exatamente no limite fica na faixa de baixo. */
export function commission(value, broker = DEFAULT_BROKER) {
  const b = BROKERS[broker];
  if (!b || !fin(value) || value <= 0) return 0;
  return b.tiers.find((t) => value <= t.upTo).fee;
}

/**
 * Custo completo de UMA ordem. side = "buy" | "sell".
 * opts: { broker, spread (fração, spread inteiro; paga metade por lado), slip (fração por lado), reg (false desliga SEC/TAF) }
 */
export function orderCost(side, qty, price, opts = {}) {
  const { broker = DEFAULT_BROKER, spread = 0, slip = 0, reg = true } = opts;
  const q = Math.abs(qty);
  if (!fin(q) || !fin(price) || q <= 0 || price <= 0)
    return { value: 0, commission: 0, regFees: 0, market: 0, total: 0 };
  const value = q * price;
  const com = commission(value, broker);
  const regFees =
    reg && side === "sell" ? value * REG_FEES.sec + Math.min(q * REG_FEES.taf, REG_FEES.tafMax) : 0;
  const market = value * (spread / 2 + slip);
  return { value, commission: com, regFees, market, total: com + regFees + market };
}

/**
 * Operação nova de ida e volta (abrir e fechar a mesma quantidade).
 * dir = "long" (compra → venda) | "short" (venda → recompra; borrow = aluguel total em US$).
 * Devolve custo total, preço de equilíbrio e movimento necessário (% e US$).
 */
export function roundTrip(dir, qty, entry, opts = {}) {
  const exitRef = fin(opts.exit) ? opts.exit : entry;
  const long = dir !== "short";
  const open = orderCost(long ? "buy" : "sell", qty, entry, opts);
  const close = orderCost(long ? "sell" : "buy", qty, exitRef, opts);
  const total = open.total + close.total + (long ? 0 : opts.borrow || 0);
  const q = Math.abs(qty);
  const per = q > 0 ? total / q : NaN;
  return {
    open,
    close,
    total,
    breakeven: long ? entry + per : entry - per,
    movePct: entry > 0 ? per / entry : NaN,
    moveUsd: total,
  };
}

/** Resultado líquido de uma operação (dir long/short) entre entrada e saída, já com os custos de ida e volta. */
export function netResult(dir, qty, entry, exit, opts = {}) {
  const rt = roundTrip(dir, qty, entry, { ...opts, exit });
  const q = Math.abs(qty);
  const gross = (dir === "short" ? entry - exit : exit - entry) * q;
  return { gross, cost: rt.total, net: gross - rt.total, breakeven: rt.breakeven };
}

/** Custo de vender agora uma posição que já existe (o preço médio é custo afundado, não entra). */
export const exitCost = (qty, price, opts = {}) =>
  orderCost(qty >= 0 ? "sell" : "buy", qty, price, opts);

/** Custo como fração do valor da ordem (para o lote mínimo: ordem só vale se esta fração ≤ c_max). */
export function costShare(value, broker = DEFAULT_BROKER) {
  return fin(value) && value > 0 ? commission(value, broker) / value : NaN;
}

/** Custo TARIFADO de uma ordem (corretagem + SEC/FINRA, sem spread/slippage) — base do lote mínimo. */
export function fixedCost(side, qty, price, broker = DEFAULT_BROKER) {
  const c = orderCost(side, qty, price, { broker });
  return c.commission + c.regFees;
}

/** Custo tarifado ÷ valor da ordem (fração). Ordem inválida → NaN. */
export function fixedShare(side, qty, price, broker = DEFAULT_BROKER) {
  const v = Math.abs(qty) * price;
  return fin(v) && v > 0 ? fixedCost(side, qty, price, broker) / v : NaN;
}

/**
 * Lote mínimo de uma redução/compra PARCIAL: menor quantidade (inteira, ou em passos de `step`)
 * cujo custo tarifado ÷ valor ≤ cmax. Busca em vez de fórmula (faixas tornam a curva irregular).
 * Devolve { qty, value } ou null se nenhuma quantidade até maxQty passa.
 */
export function minLot(
  side,
  price,
  cmax,
  { broker = DEFAULT_BROKER, step = 1, maxQty = 1e6 } = {},
) {
  if (!fin(price) || price <= 0 || !fin(cmax) || cmax <= 0) return null;
  const ok = (q) => fixedShare(side, q, price, broker) <= cmax;
  // dobra até achar uma quantidade que passa (teto de busca), depois varre de baixo: o primeiro que passa é o menor
  let hi = step;
  while (!ok(hi)) {
    hi *= 2;
    if (hi > maxQty) return null;
  }
  for (let n = 1; n * step <= hi; n++) {
    const q = Math.round(n * step * 1e8) / 1e8;
    if (ok(q)) return { qty: q, value: q * price };
  }
  return { qty: hi, value: hi * price };
}
