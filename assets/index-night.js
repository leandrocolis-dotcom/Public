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
 * j = barras do índice (api/intraday), fj = barras do futuro na mesma frequência, live = cotação do índice
 * (offSrc "fut" + offFut = símbolo do futuro → âncora do último vão). Devolve j com as barras estimadas
 * intercaladas (bars.s "pre"/"post") e `est` = símbolo do futuro; sem futuro, devolve j como está.
 */
export function withFutureNight(j, fj, live = null, futSym = null) {
  const b = j?.bars;
  const f = fj?.bars;
  if (!b?.t?.length || !f?.t?.length) return j;
  const gmt = j.gmtoffset ?? fj.gmtoffset ?? 0;
  const out = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
  const put = (t, o, h, l, c, v, s) => {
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
      put(f.t[k], (f.o?.[k] ?? f.c[k]) * ratio, (f.h?.[k] ?? f.c[k]) * ratio, (f.l?.[k] ?? f.c[k]) * ratio, c, 0, s); // prettier-ignore
      added++;
    }
  }
  if (!added) return j;
  return { ...j, bars: out, est: futSym ?? true };
}
