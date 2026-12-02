// Tendência pós-abertura da Watchlist (puro). Pedido do usuário em 01/12/2026: achar os ativos que caem na abertura e
// depois sobem com estabilidade. A referência NÃO é o preço de abertura: é a MÍNIMA dos primeiros 30 min do pregão.
// Regra REGISTRADA em 01/12/2026, antes do estudo (scripts/post-open-study.mjs; não mexer pelo resultado):
//   ref    = menor mínima das barras de 5 min de 9h30 a 10h de NY (as 6 primeiras do pregão regular).
//   Leitura a partir de 10h05 (7ª barra); preço = último fechamento de 5 min.
//   mom    = preço ÷ fechamento de 30 min atrás (6 barras; perto das 10h, o fechamento da barra das 9h55) − 1.
//   ▲ subindo = preço acima da ref E mom > 0.  ▼ caindo = o resto (abaixo da ref ou sem subir em 30 min).
//   held   = a mínima depois das 10h nunca furou a ref (o fundo da abertura segurou).
// Material educacional; não é recomendação.

// Janelas (pedido do usuário em 01/12/2026, depois do estudo): a mesma regra com "subindo" medido em 10, 20, 30 min e
// 1 h (barras de 5 min). A de 30 min é a regra do estudo e do diário. Perto das 10h, as janelas maiores que o tempo
// desde a mínima usam o fechamento da barra das 9h55.
export const POST_OPEN = Object.freeze({
  orBars: 6,
  momBars: 6,
  windows: { "10m": 2, "20m": 4, "30m": 6, "1h": 12 },
});

/**
 * day = { t, h, l, c } só do pregão regular de hoje (barras de 5 min, a 1ª às 9h30).
 * Devolve null antes das 10h05 ou sem dados; senão { dir: 1|-1, ref, price, dist, mom, held, low }.
 * momBars = janela do "subindo" em barras de 5 min (padrão 6 = 30 min).
 */
export function postOpenTrend(day, price = null, momBars = POST_OPEN.momBars) {
  const c = day?.c ?? [];
  const n = c.length;
  const { orBars } = POST_OPEN;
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

/** Leitura das 4 janelas: { ...leitura de 30 min, w: { "10m": { dir, mom }, ... } } ou null. */
export function postOpenWindows(day, price = null) {
  const base = postOpenTrend(day, price);
  if (!base) return null;
  const w = {};
  for (const [k, bars] of Object.entries(POST_OPEN.windows)) {
    const r = postOpenTrend(day, price, bars);
    w[k] = { dir: r.dir, mom: r.mom };
  }
  return { ...base, w };
}

/**
 * Filtro das janelas da Watchlist (pedido do usuário em 02/12/2026: combinar as janelas livremente).
 * want = { "10m": "up" | "dn" | undefined, ... }; janela sem escolha aceita qualquer leitura.
 * Sem filtro ativo passa tudo; com filtro, ativo sem leitura (antes das 10h05, Brasil, índice) não passa.
 */
export function passPostOpen(read, want) {
  const on = Object.entries(want ?? {}).filter(([k, v]) => POST_OPEN.windows[k] && (v === "up" || v === "dn")); // prettier-ignore
  if (!on.length) return true;
  if (!read?.w) return false;
  return on.every(([k, v]) => read.w[k]?.dir === (v === "up" ? 1 : -1));
}

/** Próximo estado do botão de uma janela: qualquer → ▲ → ▼ → qualquer. */
export const nextPoWant = (v) => (v === "up" ? "dn" : v === "dn" ? undefined : "up");
