// Liquidez de hoje na aba IFR. Puro. Pedido do usuário em 30/12/2026: "uma métrica que me ajude a medir a liquidez
// daquele ativo naquele dia numa das colunas, de forma que eu consiga filtrar os ativos mais líquidos".
//   giro  = volume OFICIAL do pregão (campo v da cotação) × preço médio do dia ((máx + mín + agora) ÷ 3), em US$
//   vezes = volume de hoje ÷ o normal do ativo ATÉ ESTE HORÁRIO (1x = normal; 0.5x = metade)
//           normal = mediana do volume diário dos 20 pregões cheios anteriores × parte do dia que costuma sair até agora
// NUNCA somar o volume das barras de 5 min: em 30/12/2026 o Yahoo gravava o acumulado do dia dentro de algumas barras
// (NVDA somava 379 mi contra 112 mi oficiais; SPY 75 contra 25). As barras só dão a CURVA do horário, e só dos dias
// anteriores cuja soma confere com o volume diário oficial (dayCurve).
// Só o pregão regular: a fonte manda volume zero no pré, no pós e na noite; fora do pregão vale o último, com a data.
// Descreve: não entra na Nota nem no O que fazer. Líquido não é o mesmo que rápido (isso é a coluna Velocidade).
import { num } from "./format.js";
import { nyMinute } from "./rsi-calc.js";
import { nyClock, sessionInfo } from "./sessions.js";

export const LIQ = Object.freeze({
  days: 20, // pregões cheios do volume normal
  minDays: 10,
  minMin: 15, // minutos de pregão antes de comparar com o normal
  fake: 10, // barra > 10x a mediana do dia é suspeita (só tirada se a soma do dia passa do oficial)
  over: 1.02, // soma das barras acima disso do volume oficial = tem barra falsa
  under: 0.4, // abaixo disso faltam barras demais (o que falta costuma ser o leilão de fechamento, fora das barras)
  cum: [0.9, 1.3], // barra suspeita que vale isto x a soma das anteriores = acumulado do dia gravado na barra
  open: 60, // minutos desde a abertura em que o volume da véspera ainda pode estar na cotação
  noHist: 10, // primeiros minutos: sem histórico para conferir, ou com mais volume que a véspera inteira, espera
  cuts: [1e9, 1e8, 1e7], // US$ por dia: muito alta, alta, média (100 mi e 10 mi = ficha do ativo)
  hot: 1.2, // volume acima do normal
  cold: 0.7,
});
const OPEN = 570;
const FULL = 390;

export const LIQ_OPTS = [
  ["top", "10 mais líquidos da lista"],
  ["vh", "Muito alta (≥ US$ 1 bi/dia)"],
  ["hi", "Alta (US$ 100 mi a 1 bi)"],
  ["mid", "Média (US$ 10 a 100 mi)"],
  ["lo", "Baixa (< US$ 10 mi)"],
  ["hot", "↑ Volume acima do normal (≥ 1.2x)"],
];
const LEVEL = { vh: "muito alta", hi: "alta", mid: "média", lo: "baixa" };
export const TOP_N = 10;

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const isoDay = (d) => new Date(d * 86400_000).toISOString().slice(0, 10);

/** Pregão a que o giro se refere no instante `ms`: hoje, das 9h30 em diante; antes disso, o último. */
export function liqDay(ms) {
  const c = nyClock(ms);
  let d = Date.parse(`${c.date}T00:00:00Z`) / 86400_000;
  if (c.min < OPEN || !sessionInfo(c.date).open) {
    do d--;
    while (!sessionInfo(isoDay(d)).open);
  }
  return { day: isoDay(d), today: isoDay(d) === c.date, min: c.min };
}

/** Volume acumulado por minuto (0 a 390) de um pregão cheio ÷ volume oficial; null se as barras não conferem. */
export function dayCurve(mins, vols, total) {
  if (!(total > 0) || mins.length < 5) return null;
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const m = median(vols);
  const odd = (x, i) => mins[i] > OPEN && x > LIQ.fake * m;
  // 1) barra que repete o acumulado do dia sai sempre: a soma pode não denunciar (AIG, 28/12/2026)
  let before = 0;
  let v = vols.map((x, i) => {
    const y = odd(x, i) && x >= LIQ.cum[0] * before && x <= LIQ.cum[1] * before ? m : x;
    before += y;
    return y;
  });
  // 2) soma ainda acima do oficial: saem todas as suspeitas
  if (sum(v) > LIQ.over * total) v = v.map((x, i) => (odd(x, i) ? m : x));
  const s = sum(v) / total;
  if (s > LIQ.over || s < LIQ.under) return null;
  const add = new Array(FULL + 1).fill(0);
  // cada barra de 5 min espalhada nos seus 5 minutos
  mins.forEach((x, i) => {
    for (let k = 1; k <= 5; k++) {
      const j = x - OPEN + k;
      if (j >= 1 && j <= FULL) add[j] += v[i] / 5;
    }
  });
  let cum = 0;
  return add.map((x) => (cum += x) / total);
}

/** Curvas dos pregões cheios anteriores a `day` nas barras de 5 min (s5 = win=rsix). hist = { dates, vol }. */
export function pastCurves(s5, hist, day) {
  const vol = new Map((hist?.dates ?? []).map((d, i) => [d, hist.vol?.[i]]));
  const by = new Map();
  for (let i = 0; i < (s5?.t?.length ?? 0); i++) {
    if (s5.s && s5.s[i] !== "reg") continue;
    const { day: n, min } = nyMinute(s5.t[i], s5.g ?? 0);
    if (min < OPEN || min >= OPEN + FULL) continue;
    const d = isoDay(n);
    if (d >= day || sessionInfo(d).early) continue;
    if (!by.has(d)) by.set(d, { m: [], v: [] });
    by.get(d).m.push(min);
    by.get(d).v.push(s5.v?.[i] > 0 ? s5.v[i] : 0);
  }
  return [...by].map(([d, x]) => dayCurve(x.m, x.v, vol.get(d))).filter(Boolean);
}
const memo = new WeakMap(); // as curvas só mudam quando chegam barras novas
function curvesOf(s5, hist, day) {
  if (!s5 || !hist) return [];
  const m = memo.get(s5);
  if (m?.hist === hist && m.day === day) return m.c;
  const c = pastCurves(s5, hist, day);
  memo.set(s5, { hist, day, c });
  return c;
}

/** Volume diário normal: mediana dos últimos 20 pregões cheios antes de `day`; null com menos de 10. */
export function normalVol(hist, day) {
  const a = [];
  for (let i = (hist?.dates?.length ?? 0) - 1; i >= 0 && a.length < LIQ.days; i--)
    if (hist.dates[i] < day && hist.vol?.[i] > 0 && !sessionInfo(hist.dates[i]).early)
      a.push(hist.vol[i]);
  return a.length >= LIQ.minDays ? median(a) : null;
}

const level = (usdDay) => {
  const k = LIQ.cuts.findIndex((c) => usdDay >= c);
  return ["vh", "hi", "mid", "lo"][k < 0 ? 3 : k];
};

/**
 * Liquidez de um ativo. q = cotação (v, dh, dl, p, t; fora do pregão regP/regT); hist = { dates, vol, close } diários;
 * s5 = barras win=rsix; at = hora (ms) da cotação. Devolve { usd, vol, x, key, day, today, min } ou null.
 */
export function liqRead({ sym, q, hist = null, s5 = null, at }) {
  if (!Number.isFinite(at) || !/^[A-Z][A-Z0-9.-]*$/.test(sym ?? "") || /-USD$|\.SA$/.test(sym)) return null; // prettier-ignore
  const { day, today, min } = liqDay(at);
  const regT = q?.regT ?? q?.t;
  const same = regT > 0 && nyClock(regT * 1000).date === day; // a cotação é mesmo desse pregão?
  const p = q?.regP > 0 ? q.regP : q?.p;
  const i = today ? -1 : (hist?.dates?.lastIndexOf(day) ?? -1);
  let vol = null;
  let px = null;
  if (i >= 0 && hist.vol?.[i] > 0) {
    vol = hist.vol[i];
    px = hist.close[i];
  } else if (same && q.v > 0) {
    vol = q.v;
    px = q.dh > 0 && q.dl > 0 && q.dl <= q.dh ? (q.dh + q.dl + p) / 3 : p;
  }
  if (!(vol > 0) || !(px > 0)) return null;
  // abertura: o streamer já trouxe o preço de hoje, mas o volume da cotação ainda pode ser o da véspera
  if (today && min < OPEN + LIQ.open) {
    const prev = hist?.vol?.[hist.dates.findLastIndex((d) => d < day)];
    const early = min < OPEN + LIQ.noHist;
    if (prev > 0 ? Math.abs(vol / prev - 1) < 0.03 || (early && vol > prev) : early) return null;
  }
  const usd = vol * px;
  const info = sessionInfo(day);
  const normal = normalVol(hist, day);
  // parte do dia normal já passada: 1 com o pregão fechado; durante ele, a mediana das curvas dos dias anteriores
  let part = null;
  if (!today || min >= info.closeMin) part = 1;
  else if (!info.early && min - OPEN >= LIQ.minMin)
    part = median(curvesOf(s5, hist, day).map((c) => c[min - OPEN]));
  const x =
    normal && part > 0 && !info.early ? Math.round((vol / (normal * part)) * 10) / 10 : null;
  // nível pelo ritmo de hoje levado ao dia inteiro (não muda só porque é cedo); sem a curva, pelo dia normal ou pelo tempo de pregão
  const span = Math.max(LIQ.minMin, min - OPEN) / (info.closeMin - OPEN);
  const usdDay =
    part > 0 ? usd / part : normal && !info.early ? Math.max(usd, normal * px) : usd / span;
  return { usd, vol, x, key: level(usdDay), day, today, min: today ? Math.min(min, info.closeMin) : null }; // prettier-ignore
}

/** "14.9 bi", "320 mi", "4.2 mi", "850 mil". */
export function usdTxt(x) {
  if (!Number.isFinite(x)) return "–";
  if (x >= 999.5e6) return `${num(x / 1e9, 1)} bi`;
  if (x >= 9.95e6) return `${num(x / 1e6, 0)} mi`;
  if (x >= 999.5e3) return `${num(x / 1e6, 1)} mi`;
  return `${num(x / 1e3, 0)} mil`;
}

/** Posição por giro na lista: Map(sym → 1, 2, 3…). rows = [{ sym, liq }]; só leituras do pregão mais recente. */
export function liqRank(rows) {
  const ok = rows.filter((r) => r.liq);
  const last = ok.reduce((d, r) => (r.liq.day > d ? r.liq.day : d), "");
  return new Map(
    ok
      .filter((r) => r.liq.day === last)
      .sort((a, b) => b.liq.usd - a.liq.usd)
      .map((r, i) => [r.sym, i + 1]),
  );
}

/** A linha está na opção k do filtro? */
export function liqIs(r, k) {
  if (!r.liq) return false;
  if (k === "top") return r.liqPos > 0 && r.liqPos <= TOP_N;
  if (k === "hot") return r.liq.x >= LIQ.hot;
  return r.liq.key === k;
}
/** Filtro da coluna: tamanhos somam (alta OU média); "acima do normal" vale junto (E). */
export function liqPass(r, sel) {
  const size = sel.filter((k) => k !== "hot");
  return (
    (!sel.includes("hot") || liqIs(r, "hot")) && (!size.length || size.some((k) => liqIs(r, k)))
  );
}

/** Seta do volume contra o normal: ↑ acima, ↓ bem abaixo. */
export const liqArrow = (x) => (x == null ? "" : x >= LIQ.hot ? " ↑" : x < LIQ.cold ? " ↓" : "");

const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; // prettier-ignore
export function liqTip(l, n = null) {
  const when = l.today ? `hoje, até ${hhmm(l.min)} de NY` : `no último pregão (${l.day.slice(8)}/${l.day.slice(5, 7)})`; // prettier-ignore
  const part = l.today ? "até este horário" : "do dia";
  const word = l.x >= 2 ? "muito acima do" : l.x >= LIQ.hot ? "acima do" : l.x < LIQ.cold ? "bem abaixo do" : l.x < 0.9 ? "abaixo do" : "perto do"; // prettier-ignore
  const cmp = l.x == null ? " Sem comparação com o normal agora: início do pregão, pregão encurtado ou histórico deste ativo insuficiente ou com falha na fonte." : ` Volume ${num(l.x, 1)}x o normal ${part}: ${word} normal (mediana dos 20 pregões anteriores).`; // prettier-ignore
  const low = l.key === "lo" ? " Pouco líquido: diferença entre compra e venda tende a ser maior; use ordem limitada." : ""; // prettier-ignore
  return `${n ? `${n}º mais líquido desta lista. ` : ""}Giro de US$ ${usdTxt(l.usd)} ${when} (aprox.: ${num(l.vol / 1e6, l.vol < 1e7 ? 2 : 0)} mi de ações × preço médio). Liquidez ${LEVEL[l.key]}.${cmp}${low} Líquido não é o mesmo que rápido: veja a Velocidade.`; // prettier-ignore
}
