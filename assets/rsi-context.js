// IFR inteligente — contexto de PREÇO (puro): ATR de Wilder, volatilidade (expansão/contração), direção do preço em
// múltiplos de ATR, VWAP do dia e gap de abertura. O IFR é derivado do preço: estas medidas NÃO somam sinal ao IFR,
// só dizem se o que o IFR mostra veio de preço andando (ou de suavização). Limiares REGISTRADOS em 10/12/2026.

export const CTX_CFG = Object.freeze({
  atrN: 14, // ATR de Wilder em barras de 5 min
  volLook: 60, // referência da volatilidade = mediana do ATR nas últimas 60 barras
  expand: 1.3, // ATR / referência ≥ 1,3 = expansão
  contract: 0.75, // ≤ 0,75 = contração
  flatK: 0.35, // preço "lateral" em k barras: |Δ| < 0,35 × ATR × √k
  vwapFar: 2.5, // ≥ 2,5 ATR da VWAP = longe
  gapMinPct: 0.003, // gap mínimo: 0,3% e ≥ 2 ATR de 5 min
  gapMinAtr: 2,
  gapBars: 18, // leitura do gap vale nos primeiros 90 min (18 barras de 5 min)
});

const fin = (x) => Number.isFinite(x);

/** ATR de Wilder (série; nulo até aquecer). TR usa o fechamento anterior (inclui gaps). */
export function atrSeries(h, l, c, n = CTX_CFG.atrN) {
  const out = new Array(c.length).fill(null);
  if (c.length < n + 1) return out;
  const tr = c.map((_, i) =>
    i === 0
      ? h[i] - l[i]
      : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])),
  );
  let a = 0;
  for (let i = 1; i <= n; i++) a += tr[i];
  a /= n;
  out[n] = a;
  for (let i = n + 1; i < c.length; i++) out[i] = a = (a * (n - 1) + tr[i]) / n;
  return out;
}

const median = (a) => {
  const s = a.filter(fin).sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

/** Volatilidade: ATR agora contra a mediana recente. kind = expansão | contração | normal. */
export function volState(atr, cfg = CTX_CFG) {
  const now = atr.at(-1);
  const ref = median(atr.slice(-cfg.volLook - 1, -1));
  if (!fin(now) || !fin(ref) || ref <= 0) return null;
  const ratio = now / ref;
  const kind = ratio >= cfg.expand ? "expansão" : ratio <= cfg.contract ? "contração" : "normal";
  return { now, ref, ratio, kind };
}

/** Direção do preço em k barras: +1 sobe, −1 cai, 0 lateral (|Δ| < flatK·ATR·√k). mag em ATR. */
export function priceDir(c, k, atr, cfg = CTX_CFG) {
  if (c.length <= k || !fin(atr) || atr <= 0) return null;
  const dx = c.at(-1) - c.at(-1 - k);
  const thr = cfg.flatK * atr * Math.sqrt(k);
  return { dir: dx > thr ? 1 : dx < -thr ? -1 : 0, mag: dx / atr };
}

/** Índice da 1ª barra do último pregão (dia de NY pelo carimbo + gmtoffset). */
export function sessionStart(t, g = 0) {
  if (!t?.length) return 0;
  const day = (x) => Math.floor((x + g) / 86400);
  const last = day(t.at(-1));
  let i = t.length - 1;
  while (i > 0 && day(t[i - 1]) === last) i--;
  return i;
}

/** VWAP do pregão (preço típico × volume) e distância do preço em ATR; cruzamentos recentes. */
export function vwapCtx(s, atr, g = 0, cfg = CTX_CFG) {
  if (!s?.c?.length || !fin(atr) || atr <= 0) return null;
  const i0 = sessionStart(s.t, g);
  let pv = 0;
  let vv = 0;
  const vw = [];
  for (let i = i0; i < s.c.length; i++) {
    const v = s.v?.[i] || 0;
    pv += ((s.h[i] + s.l[i] + s.c[i]) / 3) * v;
    vv += v;
    vw.push(vv > 0 ? pv / vv : null);
  }
  const vwap = vw.at(-1);
  if (!fin(vwap)) return null;
  const side = (k) => {
    const j = s.c.length - 1 - k;
    const w = vw[j - i0];
    return j >= i0 && fin(w) ? Math.sign(s.c[j] - w) : null;
  };
  const now = side(0);
  const before = [1, 2, 3].map(side).filter((x) => x != null);
  return {
    vwap,
    dist: (s.c.at(-1) - vwap) / atr,
    side: now,
    reclaimed: now > 0 && before.some((x) => x < 0), // recuperou a VWAP nas últimas 3 barras
    lost: now < 0 && before.some((x) => x > 0), // perdeu
    far: Math.abs(s.c.at(-1) - vwap) / atr >= cfg.vwapFar,
  };
}

/**
 * Gap de abertura do último pregão (abertura da 1ª barra contra o fechamento do pregão anterior) e o que o preço
 * fez depois. Sem a abertura (`o`) ou sem pregão anterior: { ok: false, reason } — nunca inventa.
 */
export function gapCtx(s, atr, g = 0, r = [], cfg = CTX_CFG) {
  const i0 = sessionStart(s?.t, g);
  if (!s?.c?.length || i0 === 0) return { ok: false, reason: "sem pregão anterior" };
  const open = s.o?.[i0];
  if (!fin(open)) return { ok: false, reason: "sem abertura nas barras" };
  const prev = s.c[i0 - 1];
  const pct = open / prev - 1;
  const inAtr = fin(atr) && atr > 0 ? (open - prev) / atr : null;
  const big = Math.abs(pct) >= cfg.gapMinPct && (inAtr == null || Math.abs(inAtr) >= cfg.gapMinAtr);
  const bars = s.c.length - i0;
  const dir = big ? Math.sign(pct) : 0;
  const out = { ok: true, pct, inAtr, dir, bars, open, prev, early: bars <= cfg.gapBars, outcome: null }; // prettier-ignore
  if (!dir || bars < 3) return out;
  const px = s.c.at(-1);
  const rr = r.at(-1);
  const rUp = r.length > 3 && r.at(-1) - r.at(-4) > 0;
  // alta: continua (acima da abertura e IFR ≥ 50 subindo) / perde momento (abaixo da abertura, gap não fechado) /
  // reverte (fechou o gap). Baixa: espelhado (recupera = fechou o gap para cima).
  const beyond = (px - open) * dir > 0;
  const filled = (px - prev) * dir <= 0;
  const rFavor = fin(rr) && (dir > 0 ? rr >= 50 && rUp : rr <= 50 && !rUp);
  out.outcome = filled ? (dir > 0 ? "reversão" : "recuperação") : beyond && rFavor ? "continuidade" : beyond ? "continuidade sem IFR" : "perda de momento"; // prettier-ignore
  return out;
}

/** Contexto completo do 5 min fechado. */
export function priceContext(f5, g = 0, cfg = CTX_CFG) {
  const s = f5?.closed;
  if (!s?.c?.length) return null;
  const atrS = atrSeries(s.h, s.l, s.c, cfg.atrN);
  const atr = atrS.at(-1);
  if (!fin(atr)) return { ok: false, reason: "ATR sem barras suficientes" };
  const i0 = sessionStart(s.t, g);
  const dayHi = Math.max(...s.h.slice(i0));
  const dayLo = Math.min(...s.l.slice(i0));
  const px = s.c.at(-1);
  // aceleração do preço: deslocamento das 3 últimas barras contra as 3 anteriores (em ATR)
  const d3 = priceDir(s.c, 3, atr, cfg);
  const prev3 = s.c.length > 6 ? (s.c.at(-4) - s.c.at(-7)) / atr : null;
  return {
    ok: true,
    atr,
    atrPct: atr / px,
    px,
    vol: volState(atrS, cfg),
    d1: priceDir(s.c, 1, atr, cfg),
    d3,
    d6: priceDir(s.c, 6, atr, cfg),
    accel: d3 && fin(prev3) ? d3.mag - prev3 : null, // > 0 = acelerando a favor da direção atual
    prev3,
    vwap: vwapCtx(s, atr, g, cfg),
    gap: gapCtx(s, atr, g, s.r ?? [], cfg),
    fromHi: (dayHi - px) / atr, // retração desde a máxima do dia (ATR)
    fromLo: (px - dayLo) / atr, // extensão desde a mínima
  };
}
