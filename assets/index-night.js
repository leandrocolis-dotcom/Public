// Índice dos EUA (^NDX, ^GSPC, ^DJI, ^RUT) fora do pregão no gráfico intradiário da janela do ativo (15/12/2026,
// pedido do usuário: o ^NDX pulava das 18h para as 4h de Brasília, com o futuro negociando a noite toda).
// O Yahoo só tem barras do índice das 9:30 às 16:00 de NY; nos vãos, entram as barras do futuro exato (NQ=F…)
// convertidas em pontos do índice: índice ≈ fechamento do índice × futuro(t) ÷ futuro no fechamento (tira a base).
// No último vão (até agora) a âncora é o preço grande estimado pelo futuro (offQuote), para o fim da linha bater
// com a cotação das tabelas. Pré (< 9:30) e pós (≥ 16:00) como nas ações; fim de semana fica fora. Pura.

const DAY = 86400;
const GAP = 1800; // vão entre barras do índice maior que 30 min = fim de pregão
const REF_MAX = 900; // barra do futuro até 15 min antes da âncora

/** Último índice com t ≤ x (busca binária) ou -1. */
function atOrBefore(ts, x) {
  let lo = 0;
  let hi = ts.length - 1;
  let r = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (ts[m] <= x) {
      r = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  return r;
}

/** Sessão da barra estimada pelo horário de NY: pré antes de 9:30, pós a partir de 16:00; null = pregão/fds. */
export function estSession(t, gmt) {
  const local = t + gmt;
  const wd = new Date(local * 1000).getUTCDay(); // 0 domingo, 6 sábado
  if (wd === 0 || wd === 6) return null;
  const m = Math.floor((((local % DAY) + DAY) % DAY) / 60);
  return m < 570 ? "pre" : m >= 960 ? "post" : null;
}

/**
 * Quanto o ativo anda por 1% do futuro, medido nas barras do PREGÃO (mesmos horários nos dois): beta e
 * correlação dos retornos barra a barra. null com menos de 30 pares. Pura.
 */
export function barBeta(j, fj) {
  const b = j?.bars;
  const f = fj?.bars;
  if (!b?.t?.length || !f?.t?.length) return null;
  const fi = new Map(f.t.map((t, i) => [t, i]));
  const xs = [];
  const ys = [];
  for (let i = 1; i < b.t.length; i++) {
    if ((b.s?.[i] ?? "reg") !== "reg" || (b.s?.[i - 1] ?? "reg") !== "reg") continue;
    const a = fi.get(b.t[i]);
    const z = fi.get(b.t[i - 1]);
    if (a == null || z == null || !(b.c[i - 1] > 0) || !(f.c[z] > 0)) continue;
    ys.push(b.c[i] / b.c[i - 1] - 1);
    xs.push(f.c[a] / f.c[z] - 1);
  }
  if (xs.length < 30) return null;
  const mx = xs.reduce((s, x) => s + x, 0) / xs.length;
  const my = ys.reduce((s, y) => s + y, 0) / ys.length;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (!(sxx > 0) || !(syy > 0)) return null;
  return { k: sxy / sxx, r: sxy / Math.sqrt(sxx * syy), n: xs.length };
}

/** Sessão noturna de ações em NY: 20:00–24:00 de domingo a quinta e 0:00–4:00 de segunda a sexta. */
export function inNight(t, gmt) {
  const local = t + gmt;
  const wd = new Date(local * 1000).getUTCDay();
  const m = Math.floor((((local % DAY) + DAY) % DAY) / 60);
  if (m >= 1200) return wd <= 4;
  if (m < 240) return wd >= 1 && wd <= 5;
  return false;
}

/** Valor da reta entre os pontos [t, v] em x (antes do 1º = 1º; depois do último = último). */
function lerp(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [t1, v1] = pts[i];
    if (x <= t1) {
      const [t0, v0] = pts[i - 1];
      return t1 === t0 ? v1 : v0 + ((v1 - v0) * (x - t0)) / (t1 - t0);
    }
  }
  return pts.at(-1)[1];
}

/**
 * Ação/ETF: preenche a noite (20h–4h de NY), que nenhuma fonte grátis dá em barras, entre a barra antes (pós) e a
 * barra depois (pré) ou agora. Pontos REAIS = a barra antes, os negócios da noite vistos pelo app (`knots`, [t, p])
 * e a barra depois. Com futuro (fj, fator k): o caminho entre eles segue o futuro × k e é corrigido por uma reta
 * para passar exatamente pelos pontos reais; sem futuro, só os pontos reais ligados por retas. bars.s = "night".
 * Devolve j com `nightEst` = "fut" | "real"; sem nada a acrescentar, j como está. Pura.
 */
export function withNightEstimate(j, fj = null, k = 1, knots = []) {
  const b = j?.bars;
  if (!b?.t?.length) return j;
  const gmt = j.gmtoffset ?? 0;
  const f = fj?.bars?.t?.length ? fj.bars : null;
  const out = { t: [], o: [], h: [], l: [], c: [], v: [], s: [], e: [] }; // e = 1: barra estimada (sem IFR do motor)
  const put = (t, o, h, l, c, v, s, e = 0) => {
    out.e.push(e);
    out.t.push(t);
    out.o.push(o);
    out.h.push(h);
    out.l.push(l);
    out.c.push(c);
    out.v.push(v);
    out.s.push(s);
  };
  const ks = (knots ?? []).filter((x) => x?.[1] > 0).sort((a, z) => a[0] - z[0]);
  let added = 0;
  let viaFut = false;
  const n = b.t.length;
  for (let i = 0; i < n; i++) {
    put(b.t[i], b.o?.[i] ?? b.c[i], b.h?.[i] ?? b.c[i], b.l?.[i] ?? b.c[i], b.c[i], b.v?.[i] ?? 0, b.s?.[i] ?? "reg"); // prettier-ignore
    const last = i === n - 1;
    if (!last && b.t[i + 1] - b.t[i] <= GAP) continue;
    const t0 = b.t[i];
    const end = last ? Infinity : b.t[i + 1];
    const real = [[t0, b.c[i]], ...ks.filter(([t]) => t > t0 && t < end && inNight(t, gmt))];
    if (!last) real.push([end, b.o?.[i + 1] ?? b.c[i + 1]]);
    // caminho pelo futuro, a partir do futuro na barra antes
    const f0 = f ? atOrBefore(f.t, t0) : -1;
    // até 4 h: na sexta o futuro fecha às 17h e o pós da ação vai às 20h (a noite de domingo parte dali)
    const okFut = f0 >= 0 && t0 - f.t[f0] <= 4 * 3600 && f.c[f0] > 0;
    const raw = (t) => {
      const q = atOrBefore(f.t, t);
      return q >= 0 && f.c[q] > 0 ? b.c[i] * (1 + k * (f.c[q] / f.c[f0] - 1)) : null;
    };
    let times;
    if (okFut) {
      const lastReal = real.at(-1)[0];
      times = [];
      for (let q = f0 + 1; q < f.t.length && f.t[q] < end; q++)
        if (inNight(f.t[q], gmt) && f.t[q] <= lastReal) times.push(f.t[q]);
      for (const [t] of real.slice(1)) if (t < end) times.push(t);
      times = [...new Set(times)].sort((a, z) => a - z);
    } else
      times = real
        .slice(1)
        .filter(([t]) => t < end)
        .map(([t]) => t);
    if (!times.length) continue;
    // resíduo nos pontos reais (preço real − caminho do futuro), em reta entre eles
    const resid = okFut ? real.map(([t, p]) => [t, p - (raw(t) ?? p)]) : null;
    for (const t of times) {
      const p = okFut ? (raw(t) ?? lerp(real, t)) + lerp(resid, t) : lerp(real, t);
      if (!(p > 0)) continue;
      put(t, p, p, p, p, 0, "night", 1);
      added++;
    }
    if (okFut) viaFut = true;
  }
  if (!added) return j;
  // pontos reais podem cair entre barras: reordena pelo tempo
  const ord = out.t.map((_, x) => x).sort((a, z) => out.t[a] - out.t[z]);
  const pick = (arr) => ord.map((x) => arr[x]);
  const bars = { t: pick(out.t), o: pick(out.o), h: pick(out.h), l: pick(out.l), c: pick(out.c), v: pick(out.v), s: pick(out.s), e: pick(out.e) }; // prettier-ignore
  return { ...j, bars, nightEst: viaFut ? "fut" : "real" };
}

/**
 * j = barras do índice (api/intraday), fj = barras do futuro na mesma frequência, live = cotação do índice
 * (offSrc "fut" + offFut = símbolo do futuro → âncora do último vão). Devolve j com as barras estimadas
 * intercaladas (bars.s "pre"/"post") e `est` = símbolo do futuro; sem futuro, devolve j como está.
 */
export function withFutureNight(j, fj, live = null, futSym = null) {
  const b = j?.bars;
  const f = fj?.bars;
  if (!b?.t?.length || !f?.t?.length) return j;
  const gmt = j.gmtoffset ?? fj.gmtoffset ?? 0;
  const out = { t: [], o: [], h: [], l: [], c: [], v: [], s: [], e: [] }; // e = 1: barra estimada (sem IFR do motor)
  const put = (t, o, h, l, c, v, s, e = 0) => {
    out.e.push(e);
    out.t.push(t);
    out.o.push(o);
    out.h.push(h);
    out.l.push(l);
    out.c.push(c);
    out.v.push(v);
    out.s.push(s);
  };
  let added = 0;
  const n = b.t.length;
  for (let i = 0; i < n; i++) {
    put(b.t[i], b.o?.[i] ?? b.c[i], b.h?.[i] ?? b.c[i], b.l?.[i] ?? b.c[i], b.c[i], b.v?.[i] ?? 0, b.s?.[i] ?? "reg"); // prettier-ignore
    const last = i === n - 1;
    if (!last && b.t[i + 1] - b.t[i] <= GAP) continue;
    const end = last ? Infinity : b.t[i + 1];
    // âncora: no último vão, o preço estimado pelo futuro (o mesmo do preço grande); senão o fechamento do índice
    let ratio = null;
    if (last && live?.p > 0 && live.offSrc === "fut" && live.offFut === futSym && live.t > b.t[i]) {
      const k = atOrBefore(f.t, live.t);
      if (k >= 0 && live.t - f.t[k] <= REF_MAX && f.c[k] > 0) ratio = live.p / f.c[k];
    }
    if (ratio == null) {
      const k = atOrBefore(f.t, b.t[i]);
      if (k < 0 || b.t[i] - f.t[k] > REF_MAX || !(f.c[k] > 0)) continue;
      ratio = b.c[i] / f.c[k];
    }
    for (let k = atOrBefore(f.t, b.t[i]) + 1; k < f.t.length && f.t[k] < end; k++) {
      const s = estSession(f.t[k], gmt);
      if (!s || !(f.c[k] > 0)) continue;
      const c = f.c[k] * ratio;
      put(f.t[k], (f.o?.[k] ?? f.c[k]) * ratio, (f.h?.[k] ?? f.c[k]) * ratio, (f.l?.[k] ?? f.c[k]) * ratio, c, 0, s, 1); // prettier-ignore
      added++;
    }
  }
  if (!added) return j;
  return { ...j, bars: out, est: futSym ?? true };
}

/**
 * IFR do gráfico com barras estimadas: o motor do IFR só conhece as barras reais do ativo, então nas estimadas
 * (noite, índice fora do pregão) entra o IFR calculado na própria série do gráfico (`local`). Mantém `prov`. Pura.
 */
export function fillEstRsi(eng, local, est) {
  if (!eng || !local || !est?.some(Boolean)) return eng;
  const out = eng.map((v, i) => (v == null && est[i] && Number.isFinite(local[i]) ? local[i] : v));
  if (eng.prov) out.prov = eng.prov;
  return out;
}
