// Nota "agulha no palheiro" 0–10, v2 (07/12/2026): reescrita após auditoria externa (GPT) julgada pelo Claude.
// Pergunta: quem está SUBINDO com força própria e de forma eficiente AGORA (não desde a abertura)?
// Base: barras de 5 min do pregão regular de hoje (win=trend; pré/pós fora), as do SPY no mesmo horário e o beta diário.
//  T  momentum: t de Newey-West (Bartlett, 2 defasagens) da soma dos retornos de 5 min em 60 min (12 barras)
//     e 120 min (24); T = 0,65·sim(t60/3) + 0,35·sim(t120/3), sim(x) = 0,5 + 0,5·clamp(x, −1, 1). t já é retorno ÷ ruído do próprio ativo.  35
//  P  eficiência de Kaufman em 60 min (|deslocamento| ÷ caminho); 0 se o deslocamento for negativo;
//     P = sim(ER/0,6).                                                                         20
//  RS força relativa: (retorno 60 min − β × SPY 60 min) ÷ ruído idiossincrático de 60 min;
//     RS = sim(Z/2). β diário de ~120 pregões, encolhido 1/3 rumo a 1.                            20
//  V  VWAP: 0,6·sim(ext ATR) + 0,4·sim(VWAP 30 min ÷ ruído ÷ 0,5)    15
//  VOL volume relativo = volume de hoje ÷ média acumulada até o mesmo horário (14 pregões);
//     VOL = sim(ln RVOL/ln 2) no lado do momento.                                                                         10
// Parte sem dado sai da conta (T e P são obrigatórios). 🎯 agulha = nota ≥ 7 E elegível: 10h–15h30 de NY,
// giro médio ≥ US$ 20 mi/dia e não esticado (preço até 3 ATR5 acima da VWAP). Pesos e cortes = hipótese
// registrada, sem estudo; não ajustar pelo resultado do diário. Puro; modo sombra, não é recomendação.
export const NEEDLE = {
  w: { T: 35, P: 20, RS: 20, V: 15, VOL: 10 },
  top: 7,
  tCap: 3,
  lag: 2,
  minAdv: 20e6,
  maxExt: 3,
  open: 600, // 10h00 NY (min)
  late: 930, // 15h30 NY
};
// Escala simétrica: 0,5 = neutro, 0 = muito contra, 1 = muito a favor (queda gradua 0–5, alta 5–10).
const sy = (x) => 0.5 + 0.5 * Math.min(1, Math.max(-1, x));
const sum = (a) => a.reduce((s, x) => s + x, 0);
const rets = (c) => c.slice(1).map((x, i) => Math.log(x / c[i]));

/** t de Newey-West da SOMA dos retornos (kernel de Bartlett). */
export function nwT(r, lag = NEEDLE.lag) {
  const n = r.length;
  if (n < 4) return null;
  const m = sum(r) / n;
  const d = r.map((x) => x - m);
  const g = (l) => sum(d.slice(l).map((x, i) => x * d[i])) / n;
  let lrv = g(0);
  for (let l = 1; l <= Math.min(lag, n - 1); l++) lrv += 2 * (1 - l / (lag + 1)) * g(l);
  if (!(lrv > 0)) return null;
  return sum(r) / Math.sqrt(n * lrv);
}

/** Eficiência de Kaufman com sinal (negativa = deslocamento para baixo). */
export function erSigned(c) {
  let path = 0;
  for (let i = 1; i < c.length; i++) path += Math.abs(Math.log(c[i] / c[i - 1]));
  return path ? Math.log(c.at(-1) / c[0]) / path : 0;
}

/**
 * day = { t, h, l, c, v, vcum, n? } (5 min, pregão de hoje); spy = idem do SPY; beta = β diário; nyMin = minutos
 * de NY da última barra; adv = giro médio em US$/dia. Devolve null sem ao menos 30 min de pregão.
 */
export function needleScore({ day, spy = null, beta = null, nyMin = null, adv = null } = {}) {
  const c = day?.c ?? [];
  const n = c.length;
  if (n < 7) return null;
  const r = rets(c);
  const t60 = nwT(r.slice(-12));
  const t120 = r.length >= 24 ? nwT(r.slice(-24)) : null;
  const T = t60 == null ? null : t120 == null ? sy(t60 / NEEDLE.tCap) : 0.65 * sy(t60 / NEEDLE.tCap) + 0.35 * sy(t120 / NEEDLE.tCap); // prettier-ignore
  const er = erSigned(c.slice(-13));
  const P = sy(er / 0.6);

  // força relativa contra o SPY nas mesmas barras (casadas pelo horário)
  let RS = null;
  let z = null;
  if (spy?.c?.length && day.t) {
    const at = new Map(spy.t.map((x, i) => [x, spy.c[i]]));
    const pairs = day.t.map((x, i) => [c[i], at.get(x)]).filter(([, s]) => s > 0);
    if (pairs.length >= 7) {
      const b = beta == null ? 1 : (2 * beta + 1) / 3;
      const ra = rets(pairs.map((p) => p[0]));
      const rs = rets(pairs.map((p) => p[1]));
      const res = ra.map((x, i) => x - b * rs[i]);
      const m = sum(res) / res.length;
      const sd = Math.sqrt(sum(res.map((x) => (x - m) ** 2)) / Math.max(1, res.length - 1));
      const w = Math.min(12, res.length);
      if (sd > 0) {
        z = sum(res.slice(-w)) / (sd * Math.sqrt(w));
        RS = sy(z / 2);
      }
    }
  }

  // VWAP: distância em ATR de 5 min e subida em 30 min
  let V = null;
  let ext = null;
  if (day.v?.length === n && day.h && day.l) {
    let pv = 0;
    let vv = 0;
    const vw = [];
    for (let i = 0; i < n; i++) {
      pv += ((day.h[i] + day.l[i] + c[i]) / 3) * (day.v[i] || 0);
      vv += day.v[i] || 0;
      vw.push(vv ? pv / vv : c[i]);
    }
    const atr = sum(day.h.map((h, i) => (h - day.l[i]) / c[i])) / n;
    const sd5 = Math.sqrt(sum(r.map((x) => x * x)) / Math.max(1, r.length));
    if (atr > 0 && vv > 0) {
      ext = (c[n - 1] / vw[n - 1] - 1) / atr;
      const k = Math.max(0, n - 7);
      const sl = sd5 > 0 ? Math.log(vw[n - 1] / vw[k]) / (sd5 * Math.sqrt(n - 1 - k || 1)) : 0;
      V = 0.6 * sy(ext / 1) + 0.4 * sy(sl / 0.5);
    }
  }

  // volume relativo ao mesmo horário
  let VOL = null;
  let rvol = null;
  const k = n - 1;
  const ref = day.vcum?.[Math.min(77, k)];
  if (ref > 0 && day.v?.length) {
    rvol = sum(day.v) / ref;
    // Volume confirma o lado do momento: alto numa queda puxa a nota para baixo.
    VOL = 0.5 + (sy(Math.log(rvol) / Math.LN2) - 0.5) * (T >= 0.5 ? 1 : -1);
  }

  const parts = { T, P, RS, V, VOL };
  if (T == null) return null;
  let s = 0;
  let wsum = 0;
  for (const [key, val] of Object.entries(parts))
    if (val != null) ((s += val * NEEDLE.w[key]), (wsum += NEEDLE.w[key]));
  const nota = Math.round((100 * s) / wsum) / 10;
  const why = [];
  if (nyMin != null && nyMin < NEEDLE.open) why.push("antes das 10h (provisória)");
  if (nyMin != null && nyMin >= NEEDLE.late) why.push("depois das 15h30");
  if (adv != null && adv < NEEDLE.minAdv) why.push("giro < US$ 20 mi/dia");
  if (ext != null && ext > NEEDLE.maxExt) why.push(`esticado: ${ext.toFixed(1)} ATR acima da VWAP`);
  return { nota, parts, t60, t120, er, z, ext, rvol, eligible: !why.length, why, agulha: nota >= NEEDLE.top && !why.length }; // prettier-ignore
}
