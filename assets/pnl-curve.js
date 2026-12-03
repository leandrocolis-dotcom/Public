// Curva do P&L da carteira em US$, 24 h e ao longo dos dias (puro). Pedido do usuário em 03/12/2026.
//
// Normalização quando a carteira muda (troca de ativos, importação do BTG Trader, ✎, foto nova do BTG, caixa):
// o P&L é ENCADEADO. Entre duas leituras, o ganho conta só o movimento de preço da carteira que existia na leitura
// anterior: Σ qtd_antes × (preço_agora − preço_antes). O salto de patrimônio que vem da troca em si (comprar,
// vender, caixa que mudou, posição que entrou a preço médio) NÃO é lucro nem perda: fica fora da curva e vira um
// marcador "⇄ carteira trocada" no gráfico. A carteira nova passa a render a partir dali, sem degrau na linha.
// Com o app fechado, a próxima leitura mede a carteira anterior do último preço visto até agora (lacuna marcada).
// Cotação errada que volta ao normal se anula sozinha (+X e depois −X). Material educacional.
import { fin } from "./num-util.js";

export const CURVE_KEY = "pendulo.pnlCurve";
export const STEP_MS = 2 * 60_000; // grava um ponto a cada 2 min (a ponta da linha é sempre o agora)
export const GAP_MS = 30 * 60_000; // mais que isso sem leitura = lacuna (app fechado)
export const THIN_AFTER_DAYS = 7; // dias mais antigos ficam com um ponto a cada 15 min
export const THIN_MS = 15 * 60_000;
export const WINDOWS = [
  ["24h", "24 h", 24 * 3600_000],
  ["5d", "5 dias", 5 * 86400_000],
  ["1m", "1 mês", 30 * 86400_000],
  ["all", "Tudo", Infinity],
];
const EPS_Q = 1e-6;

const r2 = (x) => Math.round(x * 100) / 100;

/** Carteira na leitura: { q: {sym: qtd}, px: {sym: preço} } — só preços ao vivo (sem cotação, fica sem preço). */
export function bookOf(valuation) {
  const q = {};
  const px = {};
  for (const r of valuation?.rows ?? []) {
    if (!r?.sym || !fin(r.qty)) continue;
    q[r.sym] = (q[r.sym] ?? 0) + r.qty;
    if (r.live !== false && fin(r.price) && r.price > 0) px[r.sym] = r.price;
  }
  return { q, px };
}

/** O que mudou na carteira entre `a` e `b` (qtd por ativo): [{ sym, from, to }]. */
export function bookDiff(a = {}, b = {}) {
  const out = [];
  for (const s of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[s] ?? 0;
    const y = b[s] ?? 0;
    if (Math.abs(x - y) > EPS_Q * Math.max(1, Math.abs(x), Math.abs(y)))
      out.push({ sym: s, from: x, to: y });
  }
  return out.sort((u, v) => u.sym.localeCompare(v.sym));
}

/** Texto curto da troca: "+SOXL 100 · −TQQQ · QQQ 10→20". */
export function diffText(diff, fmt = (x) => String(+x.toFixed(4))) {
  return diff
    .map((d) =>
      !d.from
        ? `+${d.sym} ${fmt(d.to)}`
        : !d.to
          ? `−${d.sym}`
          : `${d.sym} ${fmt(d.from)}→${fmt(d.to)}`,
    )
    .join(" · ");
}

/**
 * Ganho do intervalo com a carteira da leitura anterior (âncora `a`) e os preços de agora `px`.
 * Ativo sem preço agora (vendido, sem cotação) usa o último preço visto: conta zero no intervalo.
 */
export function stepGain(a, px = {}) {
  let g = 0;
  for (const [s, q] of Object.entries(a?.q ?? {})) {
    const p0 = a.px?.[s];
    const p1 = fin(px[s]) ? px[s] : p0;
    if (fin(p0) && fin(p1)) g += q * (p1 - p0);
  }
  return g;
}

/**
 * Avança a curva com a leitura de agora. `store` = { a: âncora, win, 'AAAA-MM-DD': { p: [[t, cum, eq, gap?]], ev } }.
 * `read` = { t (ms), day (AAAA-MM-DD de NY), eq (patrimônio), cash, book (bookOf) }.
 * Devolve { store, point, event, saved } — `saved` = false quando ainda não deu o passo de gravação (só a ponta viva).
 */
export function advance(store = {}, read, { force = false } = {}) {
  const s = { ...(store ?? {}) };
  const { t, day, eq, cash, book } = read ?? {};
  if (!fin(t) || !day || !book || !fin(eq)) return { store: s, point: null, saved: false };
  const a = s.a;
  const pxAll = { ...(a?.px ?? {}), ...book.px }; // preço de quem saiu fica o último visto
  const anchorPx = (q) => Object.fromEntries(Object.keys(q).filter((k) => fin(pxAll[k])).map((k) => [k, pxAll[k]])); // prettier-ignore
  if (!a || !fin(a.t)) {
    const point = [t, 0, r2(eq)];
    s.a = { t, cum: 0, eq, cash: fin(cash) ? cash : 0, q: book.q, px: anchorPx(book.q) };
    s[day] = { p: [point], ev: [{ t, k: "start", eq: r2(eq) }] };
    return { store: s, point, event: s[day].ev[0], saved: true };
  }
  const gain = stepGain(a, book.px);
  const cum = a.cum + gain;
  const diff = bookDiff(a.q, book.q);
  const cashMoved = fin(cash) && fin(a.cash) && Math.abs(cash - a.cash) >= 0.5;
  const gap = t - a.t > GAP_MS;
  const point = [t, r2(cum), r2(eq), ...(gap ? [1] : [])];
  if (t <= a.t) return { store: s, point: [a.t, r2(a.cum), r2(a.eq)], saved: false };
  if (!force && !diff.length && !cashMoved && !gap && t - a.t < STEP_MS) return { store: s, point, saved: false }; // prettier-ignore
  let event = null;
  if (diff.length || cashMoved) {
    // salto de patrimônio que NÃO veio do mercado: fica fora do P&L
    const jump = eq - (a.eq ?? eq) - gain;
    event = {
      t,
      k: diff.length ? "swap" : "cash",
      d: diff.length ? diffText(diff) : null,
      jump: r2(jump),
      eq: r2(eq),
      ...(gap ? { gap: 1 } : {}),
    };
  }
  const rec = s[day] ? { p: [...(s[day].p ?? [])], ev: [...(s[day].ev ?? [])] } : { p: [], ev: [] };
  rec.p.push(point);
  if (event) rec.ev.push(event);
  s[day] = rec;
  s.a = { t, cum, eq, cash: fin(cash) ? cash : (a.cash ?? 0), q: book.q, px: anchorPx(book.q) };
  return { store: s, point, event, saved: true };
}

/** Dias antigos (mais de THIN_AFTER_DAYS antes de `today`) ficam com um ponto a cada 15 min (marcadores ficam todos). */
export function thin(store, today) {
  const cut = new Date(`${today}T12:00:00Z`).getTime() - THIN_AFTER_DAYS * 86400_000;
  const s = { ...store };
  for (const k of Object.keys(s)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || new Date(`${k}T12:00:00Z`).getTime() >= cut) continue;
    const p = s[k]?.p ?? [];
    if (s[k]?.thin || p.length < 3) continue;
    const out = [];
    let last = -Infinity;
    p.forEach((x, i) => {
      if (i === 0 || i === p.length - 1 || x[3] || x[0] - last >= THIN_MS) {
        out.push(x);
        last = x[0];
      }
    });
    s[k] = { ...s[k], p: out, thin: 1 };
  }
  return s;
}

/** Série em ordem: { pts: [[t, cum, eq, gap?]], ev: [...] } (todos os dias, mais a ponta viva `live`). */
export function series(store = {}, live = null) {
  const days = Object.keys(store ?? {}).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort(); // prettier-ignore
  const pts = [];
  const ev = [];
  for (const d of days) {
    for (const p of store[d]?.p ?? []) if (Array.isArray(p) && fin(p[0]) && fin(p[1])) pts.push(p);
    for (const e of store[d]?.ev ?? []) if (fin(e?.t)) ev.push(e);
  }
  pts.sort((x, y) => x[0] - y[0]);
  if (live && fin(live[0]) && (!pts.length || live[0] > pts.at(-1)[0])) pts.push(live);
  ev.sort((x, y) => x.t - y.t);
  return { pts, ev };
}

/**
 * Recorte de uma janela (ms) terminando em `now`, rebaseado a zero no começo da janela.
 * Devolve { pts: [[t, pnl, eq, gap?]], ev, from, to, pnl, hi, lo, base } ou null (menos de 2 pontos).
 */
export function windowOf({ pts, ev }, ms, now) {
  if (!pts?.length) return null;
  const from = ms === Infinity ? pts[0][0] : now - ms;
  if (pts.at(-1)[0] < from) return null;
  // base = último ponto no começo da janela ou antes dele (o P&L começa em zero ali); sem ele, o 1º ponto
  let i0 = 0;
  for (let i = 0; i < pts.length && pts[i][0] <= from; i++) i0 = i;
  const cut = pts.slice(i0);
  if (cut.length < 2) return null;
  const base = cut[0][1];
  const w = cut.map((p) => [Math.max(p[0], from), p[1] - base, p[2], ...(p[3] ? [1] : [])]);
  const v = w.map((p) => p[1]);
  return {
    pts: w,
    ev: (ev ?? []).filter((e) => e.t >= w[0][0] && e.k !== "start"),
    from: w[0][0],
    to: w.at(-1)[0],
    pnl: v.at(-1),
    hi: Math.max(...v),
    lo: Math.min(...v),
    base,
    // retorno sobre o patrimônio no começo da janela (referência; com trocas no meio é aproximado)
    pct: fin(w[0][2]) && w[0][2] > 0 ? v.at(-1) / w[0][2] : null,
  };
}
