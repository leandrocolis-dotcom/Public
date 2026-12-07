// Escada de pré-ordens da IBKR (puro, testado). A partir de uma posição (qtd, preço médio, preço agora) e de
// degraus definidos pelo usuário, calcula o preço de cada gatilho, a quantidade e o tipo de envio:
//  - "limit": ordem limitada que pode ficar no livro já (venda ACIMA do preço agora = realizar lucro; compra
//    ABAIXO = comprar na queda). Vai já como pré-ordem para aprovação no app da IBKR.
//  - "armed": gatilho que a IBKR não aceita como limitada parada (venda ABAIXO do preço = proteção/stop; compra
//    ACIMA = rompimento). O app vigia o preço e, quando bate, manda a pré-ordem para aprovação.
// O conector da IBKR só cria instruções MARKET/LIMIT (sem STOP) e nunca envia ordem viva: a ordem só existe
// depois que o usuário aprova no app da IBKR. Ver docs/IBKR-ORDENS.md.

/** Como o gatilho é medido. */
export const TRIGGERS = {
  pct_avg: "% sobre o preço médio",
  pct_now: "% sobre o preço agora",
  usd_avg: "US$ por ação sobre o preço médio",
  usd_now: "US$ por ação sobre o preço agora",
  pnl_usd: "Lucro/prejuízo total da posição (US$)",
  price: "Preço exato (US$)",
};
/** Como a quantidade é medida. */
export const SIZES = {
  pct: "% da posição",
  qty: "ações",
  usd: "US$",
};
export const TIFS = ["GTC", "DAY", "EPD", "ERL", "OVT", "OND", "OPG"];
export const TIF_NAME = {
  GTC: "Até cancelar",
  DAY: "Só hoje (pregão)",
  EPD: "Pré + pregão",
  ERL: "Só pré bem cedo",
  OVT: "Noite (overnight)",
  OND: "Noite + dia seguinte",
  OPG: "Na abertura",
};

const fin = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);

/** Preço com o passo mínimo da bolsa americana: 2 casas a partir de US$ 1, 4 abaixo. */
export function tick(p) {
  if (!(p > 0)) return null;
  const d = p >= 1 ? 100 : 10000;
  return Math.round(p * d) / d;
}

/** Preço do gatilho de um degrau, ou null se faltar dado (ex.: % sobre o médio sem preço médio). */
export function triggerPrice(rung, pos) {
  const v = fin(rung?.v);
  if (v == null) return null;
  const { avg, price, qty } = pos ?? {};
  let p = null;
  if (rung.trig === "price") p = v;
  else if (rung.trig === "pct_avg") p = avg > 0 ? avg * (1 + v / 100) : null;
  else if (rung.trig === "pct_now") p = price > 0 ? price * (1 + v / 100) : null;
  else if (rung.trig === "usd_avg") p = avg > 0 ? avg + v : null;
  else if (rung.trig === "usd_now") p = price > 0 ? price + v : null;
  else if (rung.trig === "pnl_usd") p = avg > 0 && qty > 0 ? avg + v / qty : null;
  return p > 0 ? tick(p) : null;
}

/** Quantidade inteira de ações do degrau (base = posição de hoje, não o que sobra depois dos outros degraus). */
export function rungQty(rung, pos, px) {
  const s = fin(rung?.s);
  if (s == null || s <= 0) return 0;
  if (rung.size === "qty") return Math.floor(s);
  if (rung.size === "usd") return px > 0 ? Math.floor(s / px) : 0;
  const base = Math.abs(pos?.qty ?? 0);
  return Math.floor((base * s) / 100);
}

/**
 * Plano da escada: uma ordem por degrau, na ordem de execução provável (vendas do preço mais perto ao mais longe,
 * idem compras). Vendas somadas nunca passam da posição: o excesso é cortado com aviso.
 * Devolve { orders, warn, sellQty, buyQty, sellValue, buyValue, plSum }.
 */
export function planLadder(pos, rungs = []) {
  const warn = [];
  const now = pos?.price > 0 ? pos.price : null;
  if (!now)
    warn.push("Sem preço agora: os gatilhos sobre o preço agora não têm como ser calculados.");
  const held = Math.max(0, pos?.qty ?? 0);
  const raw = rungs.map((r, i) => {
    const side = r.side === "BUY" ? "BUY" : "SELL";
    const trigger = triggerPrice(r, pos);
    // venda acima do preço / compra abaixo = limitada já; o contrário = vigiada pelo app
    const kind =
      trigger == null || now == null
        ? null
        : (side === "SELL" ? trigger >= now : trigger <= now)
          ? "limit"
          : "armed";
    const off = Math.max(0, fin(r.off) ?? 0);
    const orderType = kind === "armed" && r.type === "MARKET" ? "MARKET" : "LIMIT";
    // vigiada com limite: folga contra o lado do gatilho (venda aceita até off% abaixo; compra até off% acima)
    const limit =
      orderType === "MARKET" || trigger == null
        ? null
        : kind === "armed"
          ? tick(trigger * (side === "SELL" ? 1 - off / 100 : 1 + off / 100))
          : trigger;
    const qty = rungQty(r, pos, limit ?? trigger);
    return {
      id: r.id ?? `r${i}`,
      i,
      sym: pos?.sym ?? "",
      side,
      trig: r.trig,
      v: r.v,
      trigger,
      kind,
      orderType,
      limit,
      qty,
      tif: TIFS.includes(r.tif) ? r.tif : kind === "armed" ? "DAY" : "GTC",
      warn: [],
    };
  });
  const sells = raw
    .filter((o) => o.side === "SELL" && o.trigger != null)
    .sort((a, b) => Math.abs(a.trigger - (now ?? 0)) - Math.abs(b.trigger - (now ?? 0)));
  let left = held;
  for (const o of sells) {
    if (o.qty > left) {
      o.warn.push(`Cortada de ${o.qty} para ${left} ações: as vendas somadas passariam da posição (${held}).`); // prettier-ignore
      o.qty = left;
    }
    left -= o.qty;
  }
  for (const o of raw) {
    if (o.trigger == null)
      o.warn.push("Gatilho sem preço (falta preço médio, preço agora ou valor).");
    if (o.qty <= 0 && o.trigger != null) o.warn.push("Quantidade 0: aumente o tamanho do degrau.");
    const px = o.limit ?? o.trigger;
    o.value = px != null ? px * o.qty : null;
    o.pl =
      o.side === "SELL" && pos?.avg > 0 && o.trigger != null ? (o.trigger - pos.avg) * o.qty : null;
    o.move = now && o.trigger != null ? o.trigger / now - 1 : null;
    o.ok = o.trigger != null && o.qty > 0 && o.kind != null;
  }
  const orders = raw.sort((a, b) => (a.side === b.side ? Math.abs(a.move ?? 0) - Math.abs(b.move ?? 0) : a.side === "SELL" ? -1 : 1)); // prettier-ignore
  const sum = (side, k) =>
    orders.filter((o) => o.ok && o.side === side).reduce((a, o) => a + (o[k] ?? 0), 0);
  if (!held && orders.some((o) => o.side === "SELL"))
    warn.push("Sem ações desse ativo: vendas aqui abririam posição vendida (a IBKR pede margem).");
  return {
    orders,
    warn,
    sellQty: sum("SELL", "qty"),
    buyQty: sum("BUY", "qty"),
    sellValue: sum("SELL", "value"),
    buyValue: sum("BUY", "value"),
    plSum: sum("SELL", "pl"),
  };
}

/** A ordem vigiada bateu no gatilho? Venda: preço ≤ gatilho; compra: preço ≥ gatilho. */
export function armedHit(o, price) {
  if (!(price > 0) || !(o?.trigger > 0)) return false;
  return o.side === "SELL" ? price <= o.trigger : price >= o.trigger;
}

/** Linha da fila (pendulo_ibkr_orders) a partir de uma ordem do plano. */
export function queueRow(o, batch) {
  return {
    batch,
    sym: o.sym,
    side: o.side,
    qty: o.qty,
    order_type: o.orderType,
    limit_price: o.limit,
    tif: o.tif,
    kind: o.kind,
    trigger: o.trigger,
    status: o.kind === "armed" ? "armed" : "queued",
    rung: { trig: o.trig, v: o.v },
  };
}

/** Parâmetros de create_order_instruction (conector da IBKR) para uma linha da fila e o conid do ativo. */
export function toInstruction(row, conid) {
  const p = {
    contract_id_ex: String(conid),
    side: row.side,
    quantity: Number(row.qty),
    order_type: row.order_type,
    time_in_force: row.tif,
  };
  if (row.order_type === "LIMIT") p.limit_price = Number(row.limit_price);
  return p;
}

/** Modelos prontos (o usuário ajusta depois). */
export const PRESETS = [
  {
    id: "protect",
    label: "Proteger: −20% do médio vende 50%",
    rungs: [{ side: "SELL", trig: "pct_avg", v: -20, size: "pct", s: 50, type: "LIMIT", off: 1 }],
  },
  {
    id: "trail",
    label: "Escada de proteção: −5/−10/−15% do preço agora vende 25% cada",
    rungs: [-5, -10, -15].map((v) => ({ side: "SELL", trig: "pct_now", v, size: "pct", s: 25, type: "LIMIT", off: 1 })), // prettier-ignore
  },
  {
    id: "take",
    label: "Realizar: +US$ 10 por ação vende 25%",
    rungs: [{ side: "SELL", trig: "usd_avg", v: 10, size: "pct", s: 25 }],
  },
  {
    id: "takeLadder",
    label: "Realizar em degraus: +10/+20/+30% do médio vende 20% cada",
    rungs: [10, 20, 30].map((v) => ({ side: "SELL", trig: "pct_avg", v, size: "pct", s: 20 })),
  },
  {
    id: "pnl",
    label: "Garantir lucro: se o lucro cair a US$ 500, vende 100%",
    rungs: [{ side: "SELL", trig: "pnl_usd", v: 500, size: "pct", s: 100, type: "LIMIT", off: 1 }],
  },
  {
    id: "dip",
    label: "Aumentar na queda: −5/−10/−15% do preço agora compra US$ 1.000 cada",
    rungs: [-5, -10, -15].map((v) => ({ side: "BUY", trig: "pct_now", v, size: "usd", s: 1000 })),
  },
];
