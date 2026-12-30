// Filtros da tabela "IFR inteligente" (aba IFR, 10/12/2026, pedido do usuário). Puro (sem DOM).
// Cada filtro corresponde a UMA coluna visível: O que fazer (tom da pílula), Entrada (✅), Divergência e Estado.
// prefs.ifrF = { q, tones: [], list, entry, div: [], st: [] }; formato antigo { q, tone } segue valendo.

import { liqPass } from "./ifr-liquidity.js";

export const TONE_KEYS = ["buy", "sell", "wait", "hold"];

/** Preferência normalizada (campos novos opcionais; lista "track" = ativos acompanhados). */
export function normIfrF(f) {
  const x = f && typeof f === "object" ? f : {};
  const arr = (a) => (Array.isArray(a) ? a.filter((v) => typeof v === "string") : []);
  return {
    q: typeof x.q === "string" ? x.q : "",
    // O que fazer com várias escolhas (11/12/2026); o antigo `tone` (uma só) vira a lista
    tones: arr(x.tones).length
      ? arr(x.tones).filter((t) => TONE_KEYS.includes(t))
      : TONE_KEYS.includes(x.tone)
        ? [x.tone]
        : [],
    list: typeof x.list === "string" && x.list ? x.list : "track",
    entry: !!x.entry,
    div: arr(x.div),
    st: arr(x.st),
    tr: arr(x.tr), // tendência curta (11/12/2026)
    ix: arr(x.ix), // motor intraday (15/12/2026): chaves de IX_OPTS (assets/ix-summary.js)
    esc: arr(x.esc), // escadinha (15/12/2026): on / off
    liq: arr(x.liq), // liquidez de hoje (30/12/2026): chaves de LIQ_OPTS (assets/ifr-liquidity.js)
    side: arr(x.side), // Movimento: up / down / none (11/12/2026)
    m1: arr(x.m1), // faixas do IFR por janela: lo (< 30), mid (30–50), hi (50–70), ob (> 70), na
    m5: arr(x.m5),
    m15: arr(x.m15),
    m60: arr(x.m60),
    rng: normRng(x.spdU === "min" ? x.rng : spdToMin(x.rng)), // faixas numéricas por coluna (11/12/2026): { coluna: [mín, máx] }, null = sem limite
    spdU: "min", // unidade gravada da faixa da Velocidade; sem ela = %/h (formato antigo)
  };
}

export const RSI_WINS = ["m1", "m5", "m15", "m60"];

/** Valor numérico de cada coluna que aceita filtro por faixa (mínimo/máximo). */
const ifrV = (k) => (r) => r.read?.values?.[k]?.v;
export const RNG_VAL = {
  rank: (r) => r.rank?.score,
  spd: (r) => r.spd?.v, // velocidade de alta, %/min × regularidade (23/12/2026)
  liq: (r) => (r.liq ? r.liq.usd / 1e6 : null), // giro de hoje em US$ milhões
  px: (r) => r.live?.px ?? r.read?.price,
  m1: ifrV("m1"),
  m5: ifrV("m5"),
  m15: ifrV("m15"),
  m60: ifrV("m60"),
  mom: (r) => r.read?.mom?.score,
  reg: (r) => r.read?.reg?.score,
  exh: (r) => r.read?.exh?.score,
  corr: (r) => r.read?.corr?.score,
  comp: (r) => r.read?.comp?.score,
};
const numOrNull = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
/** Faixa da Velocidade gravada em %/h (até 23/12/2026) → %/min. */
function spdToMin(rng) {
  if (!Array.isArray(rng?.spd)) return rng;
  const f = (v) => (numOrNull(v) == null ? null : +(Number(v) / 60).toFixed(4));
  return { ...rng, spd: rng.spd.map(f) };
}
function normRng(x) {
  const o = {};
  if (!x || typeof x !== "object") return o;
  for (const [k, v] of Object.entries(x)) {
    if (!RNG_VAL[k] || !Array.isArray(v)) continue;
    const lo = numOrNull(v[0]);
    const hi = numOrNull(v[1]);
    if (lo != null || hi != null) o[k] = [lo, hi];
  }
  return o;
}
/** Grava o limite (`side` 0 = mín., 1 = máx.) da coluna; vazio tira o limite. */
export function setRng(f, col, side, val) {
  const cur = f.rng?.[col] ?? [null, null];
  const next = [...cur];
  next[side] = numOrNull(val);
  return { ...f, rng: normRng({ ...f.rng, [col]: next }) };
}
/** Dentro da faixa? Sem valor não passa quando há limite. */
export function inRng(r, col, lim) {
  if (!lim) return true;
  const v = RNG_VAL[col]?.(r);
  if (!Number.isFinite(v)) return false;
  return (lim[0] == null || v >= lim[0]) && (lim[1] == null || v <= lim[1]);
}
export const SIDE_OPTS = [
  ["up", "▲ comprador"],
  ["down", "▼ vendedor"],
  ["none", "– sem lado"],
];
export const ZONE_OPTS = [
  ["lo", "< 30 sobrevenda"],
  ["mid", "30–50"],
  ["hi", "50–70"],
  ["ob", "> 70 sobrecompra"],
  ["na", "– sem valor"],
];
export const sideKey = (r) => (r.read?.side > 0 ? "up" : r.read?.side < 0 ? "down" : "none");
/** Faixa do IFR da janela k (m1/m5/m15/m60). */
export function zoneKey(r, k) {
  const v = r.read?.values?.[k]?.v;
  if (!Number.isFinite(v)) return "na";
  return v < 30 ? "lo" : v < 50 ? "mid" : v <= 70 ? "hi" : "ob";
}

/** Classe da divergência mostrada na coluna: hot (▲▲ forte/✓✓), up (▲), down (▼) ou none (sem / em formação). */
export function divKey(d) {
  if (!d || d.forming || !d.dir) return "none";
  return d.dir > 0 ? (d.hot ? "hot" : "up") : "down";
}
export const DIV_OPTS = [
  ["hot", "▲▲ Forte"],
  ["up", "▲ Altista"],
  ["down", "▼ Baixista"],
];

export const matchQ = (sym, q) => !q || sym.includes(String(q).trim().toUpperCase());

/** A linha passa nos filtros? `skip` ignora um deles (para contar quantos ficariam em cada opção). */
export function ifrPass(r, f, skip = null) {
  if (!matchQ(r.sym, f.q)) return false;
  if (skip !== "tone" && f.tones.length && !f.tones.includes(r.todo?.tone)) return false;
  if (skip !== "entry" && f.entry && !r.entry) return false;
  if (skip !== "div" && f.div.length && !f.div.includes(divKey(r.div))) return false;
  if (skip !== "st" && f.st.length && !f.st.includes(r.sm?.st)) return false;
  if (skip !== "ix" && f.ix?.length && !f.ix.includes(r.ix?.key ?? "na")) return false;
  if (skip !== "tr" && f.tr?.length && !f.tr.includes(r.tr?.key ?? "wait")) return false;
  if (skip !== "esc" && f.esc?.length && !f.esc.includes(r.esc?.on ? "on" : "off")) return false;
  if (skip !== "liq" && f.liq?.length && !liqPass(r, f.liq)) return false;
  if (skip !== "side" && f.side?.length && !f.side.includes(sideKey(r))) return false;
  for (const k of RSI_WINS)
    if (skip !== k && f[k]?.length && !f[k].includes(zoneKey(r, k))) return false;
  for (const [col, lim] of Object.entries(f.rng ?? {}))
    if (skip !== col && skip !== `rng:${col}` && !inRng(r, col, lim)) return false;
  return true;
}

/** Liga/desliga um valor de um filtro de várias escolhas (tones, div, st). */
export function toggleIn(f, key, val) {
  const cur = new Set(f[key]);
  if (cur.has(val)) cur.delete(val);
  else cur.add(val);
  return { ...f, [key]: [...cur] };
}

/** Quantos filtros além da lista e da busca estão ligados. */
export const ifrActive = (f) =>
  f.tones.length +
  (f.entry ? 1 : 0) +
  f.div.length +
  f.st.length +
  (f.tr?.length ?? 0) +
  (f.ix?.length ?? 0) +
  (f.esc?.length ?? 0) +
  (f.liq?.length ?? 0) +
  (f.side?.length ?? 0) +
  RSI_WINS.reduce((s, k) => s + (f[k]?.length ?? 0), 0) +
  Object.keys(f.rng ?? {}).length;
