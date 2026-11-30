// Fita do pré e do pós-mercado pela Nasdaq (puro). Pedido do usuário em 30/11/2026: o Yahoo não dá volume no
// pré/pós e o pêndulo lia essas horas só pelo preço. A Nasdaq publica, por ativo, o volume CONSOLIDADO do pré/pós e
// os últimos 100 negócios (hora, preço, quantidade): api/_exttape.js → api/yields?ext=SPY,QQQ,IWM.
// Fluxo pela regra do tick (Lee–Ready sem cotação): negócio acima do anterior = comprador, abaixo = vendedor,
// igual herda o último lado. É estimativa: sem o livro, não se sabe quem agrediu de fato.

const num = (s) => {
  const x = parseFloat(String(s ?? "").replace(/[$,\s]/g, ""));
  return Number.isFinite(x) ? x : null;
};

/** Resposta da Nasdaq (data de /api/quote/X/extended-trading) → { last, volume, high, low, trades: [{ t, p, v }] }. */
export function parseExtended(d) {
  const row = d?.infoTable?.rows?.[0];
  if (!row) return null;
  const last = num(String(row.consolidated ?? "").split(" ")[0]);
  const trades = (d?.tradeDetailTable?.rows ?? [])
    .map((r) => ({ t: r.time, p: num(r.price), v: num(r.shareVolume) }))
    .filter((x) => x.p > 0 && x.v > 0)
    .reverse(); // a Nasdaq lista do mais novo para o mais velho
  return { last, volume: num(row.volume), high: num(String(row.highPrice ?? "").split(" ")[0]), low: num(String(row.lowPrice ?? "").split(" ")[0]), trades }; // prettier-ignore
}

/** Parte do volume dos negócios que foi "compradora" pela regra do tick (0 a 1) ou null com menos de 10 negócios. */
export function tickFlow(trades) {
  if (!trades || trades.length < 10) return null;
  let side = 0;
  let buy = 0;
  let tot = 0;
  for (let i = 1; i < trades.length; i++) {
    const d = trades[i].p - trades[i - 1].p;
    if (d > 0) side = 1;
    else if (d < 0) side = -1;
    if (!side) continue;
    tot += trades[i].v;
    if (side > 0) buy += trades[i].v;
  }
  return tot > 0 ? buy / tot : null;
}

/**
 * Leitura curta por ativo: volume do pré/pós em % do volume médio diário (av, da cotação) e fluxo comprador.
 * { sym, kind, volume, pctAvg, buy, thin } — thin = menos de 1% do volume médio (preço de pré/pós pouco confiável).
 */
export function tapeRead(sym, kind, ext, avgDaily) {
  if (!ext?.volume) return null;
  const pctAvg = avgDaily > 0 ? ext.volume / avgDaily : null;
  return {
    sym,
    kind,
    volume: ext.volume,
    pctAvg,
    buy: tickFlow(ext.trades),
    thin: pctAvg != null && pctAvg < 0.01,
  };
}
