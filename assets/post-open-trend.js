// Tendência pós-abertura da Watchlist (puro). Pedido do usuário em 01/12/2026: achar os ativos que caem na abertura e
// depois sobem com estabilidade. A referência NÃO é o preço de abertura: é a MÍNIMA dos primeiros 30 min do pregão.
// Regra REGISTRADA em 01/12/2026, antes do estudo (scripts/post-open-study.mjs; não mexer pelo resultado):
//   ref    = menor mínima das barras de 5 min de 9h30 a 10h de NY (as 6 primeiras do pregão regular).
//   Leitura a partir de 10h05 (7ª barra); preço = último fechamento de 5 min.
//   mom    = preço ÷ fechamento de 30 min atrás (6 barras; perto das 10h, o fechamento da barra das 9h55) − 1.
//   ▲ subindo = preço acima da ref E mom > 0.  ▼ caindo = o resto (abaixo da ref ou sem subir em 30 min).
//   held   = a mínima depois das 10h nunca furou a ref (o fundo da abertura segurou).
// Material educacional; não é recomendação.

export const POST_OPEN = Object.freeze({ orBars: 6, momBars: 6 });

/**
 * day = { t, h, l, c } só do pregão regular de hoje (barras de 5 min, a 1ª às 9h30).
 * Devolve null antes das 10h05 ou sem dados; senão { dir: 1|-1, ref, price, dist, mom, held, low }.
 */
export function postOpenTrend(day, price = null) {
  const c = day?.c ?? [];
  const n = c.length;
  const { orBars, momBars } = POST_OPEN;
  if (n < orBars + 1) return null;
  const lows = (day.l ?? c).slice(0, orBars).filter((x) => x > 0);
  if (lows.length < orBars) return null;
  const ref = Math.min(...lows);
  const px = price > 0 ? price : c[n - 1];
  const back = c[Math.max(orBars - 1, n - 1 - momBars)];
  if (!(px > 0) || !(back > 0) || !(ref > 0)) return null;
  const after = (day.l ?? c).slice(orBars).filter((x) => x > 0);
  const low = after.length ? Math.min(...after) : ref;
  const dist = px / ref - 1;
  const mom = px / back - 1;
  return {
    dir: dist > 0 && mom > 0 ? 1 : -1,
    ref,
    price: px,
    dist,
    mom,
    held: low >= ref,
    low: Math.min(low, ref),
  };
}
