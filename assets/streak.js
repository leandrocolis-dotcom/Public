// Escada de alta (Watchlist, puro, testado): o ativo está subindo em 1 min, 5 min, 15 min, 30 min, 1 h e 2 h?
// Cada janela = preço agora ÷ preço de N minutos de NEGÓCIO antes (barras de 1 min, ou de 5 min na falta delas, com
// pré, pregão e pós + cotação ao vivo, a mais nova; noite e fim de semana não contam). Estrelas = quantas janelas
// estão positivas (todas = 6★). Resiliência = a menor alta entre as
// janelas (se todas sobem, é o "piso" da subida). Ranking: estrelas, depois resiliência. Ver docs/WATCHLIST.md.

/** Janelas da escada, em minutos (5 = 5★ quando todas sobem). */
export const STREAK_WINDOWS = [
  { id: "m1", min: 1, label: "1 min" },
  { id: "m5", min: 5, label: "5 min" },
  { id: "m15", min: 15, label: "15 min" },
  { id: "m30", min: 30, label: "30 min" },
  { id: "h1", min: 60, label: "1 h" },
  { id: "h2", min: 120, label: "2 h" },
  { id: "h3", min: 180, label: "3 h" },
  { id: "h4", min: 240, label: "4 h" },
  { id: "h5", min: 300, label: "5 h" },
];
const BAR5 = 300; // barra padrão de 5 min (segundos)
const GAP = 1800; // vão maior que 30 min sem barra = fora de negociação

/**
 * Preço agora e em cada janela. sr = { t: [início da barra, s], c: [fechamento] } (api/intraday); live = lista de
 * { price, t } (cotação ao vivo, pré/pós), vale o mais novo. Devolve { now, at, ch: { m5: 0.004, … }, stars,
 * res, up: { m5: true, … } } ou null sem barras suficientes.
 */
export function streakOf(sr, live = [], { bar = BAR5 } = {}) {
  const BAR = bar;
  const step = (dt) => (dt > GAP ? BAR : Math.max(0, dt));
  const t = sr?.t ?? [];
  const c = sr?.c ?? [];
  const pts = [];
  for (let i = 0; i < t.length; i++)
    if (c[i] > 0 && Number.isFinite(t[i])) pts.push([t[i] + BAR, c[i]]);
  if (!pts.length) return null;
  pts.sort((a, b) => a[0] - b[0]);
  let [at, now] = pts.at(-1);
  for (const q of live) if (q?.price > 0 && q.t > at) [at, now] = [q.t, q.price];
  // relógio de negócio: pré, pregão e pós contam; vão sem barras > 30 min (noite, fim de semana) vale 1 barra,
  // então "2 h" no começo do pré pega também o fim do pós anterior (tendência, não o salto do vão)
  const tau = [0];
  for (let i = 1; i < pts.length; i++) tau.push(tau[i - 1] + step(pts[i][0] - pts[i - 1][0]));
  const tNow = tau.at(-1) + Math.min(Math.max(0, at - pts.at(-1)[0]), BAR);
  const priceAt = (x) => {
    let p = null;
    for (let i = 0; i < pts.length && tau[i] <= x + 1e-6; i++) p = pts[i][1];
    return p;
  };
  const ch = {};
  const up = {};
  for (const w of STREAK_WINDOWS) {
    const p0 = priceAt(tNow - w.min * 60);
    ch[w.id] = p0 > 0 ? now / p0 - 1 : null;
    up[w.id] = ch[w.id] != null && ch[w.id] > 0;
  }
  const vals = STREAK_WINDOWS.map((w) => ch[w.id]).filter((x) => x != null);
  if (!vals.length) return null;
  return {
    now,
    at,
    ch,
    up,
    stars: STREAK_WINDOWS.filter((w) => up[w.id]).length,
    res: Math.min(...vals),
  };
}

/** Ordem do ranking: mais estrelas primeiro; empate, maior resiliência; sem dado no fim. */
export function streakRank(a, b) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return b.stars - a.stars || b.res - a.res;
}

/** Filtro: { min: estrelas mínimas (0 = todas), win: janelas que precisam estar subindo (todas as marcadas) }. */
export function normStreakFilter(f) {
  const ids = new Set(STREAK_WINDOWS.map((w) => w.id));
  const min = Number.isInteger(f?.min) && f.min >= 0 && f.min <= STREAK_WINDOWS.length ? f.min : 0;
  return { min, win: [...new Set((f?.win ?? []).filter((x) => ids.has(x)))] };
}
export const streakFilterOn = (f) => f.min > 0 || f.win.length > 0;
export function passStreak(s, f) {
  if (!streakFilterOn(f)) return true;
  if (!s) return false;
  return s.stars >= f.min && f.win.every((id) => s.up[id]);
}

/** "★★★☆☆" com o número na frente (o ordenador da tabela lê o número). */
export const starsTxt = (n) => `${n}★ ${"★".repeat(n)}${"☆".repeat(STREAK_WINDOWS.length - n)}`;

/**
 * Colunas da tabela na ordem e com a visibilidade escolhidas. ids = todas na ordem padrão; pref = { order, hide }.
 * Coluna nova (que não está na ordem salva) entra na posição padrão; id que sumiu é ignorado.
 */
export function colLayout(ids, pref) {
  const saved = (pref?.order ?? []).filter((id) => ids.includes(id));
  const order = [...saved];
  ids.forEach((id, i) => {
    if (order.includes(id)) return;
    const prev = ids
      .slice(0, i)
      .reverse()
      .find((x) => order.includes(x));
    order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, id);
  });
  const hide = new Set((pref?.hide ?? []).filter((id) => ids.includes(id)));
  return { order, hide, shown: order.filter((id) => !hide.has(id)) };
}

/** Move uma coluna uma posição (dir −1 = para a esquerda, +1 = para a direita). */
export function moveCol(order, id, dir) {
  const i = order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return order;
  const o = [...order];
  [o[i], o[j]] = [o[j], o[i]];
  return o;
}
