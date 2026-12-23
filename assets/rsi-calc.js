// IFR inteligente (RSI Intelligence Engine, 10/12/2026, pedido do usuário; docs/IFR-INTELIGENTE.md) — 1/5: cálculo.
// Reaproveita o IFR de Wilder do gráfico (rsi em assets/chart-ta.js: média suavizada de Wilder, nunca média simples).
// Barras: api/intraday?symbols=…&win=rsi (5 pregões de 5 min só do regular: t em s, h, l, c, v, g = gmtoffset)
// e win=m1 (1 min, com pré/pós). 15 e 60 min são montados das barras de 5 min, alinhados à abertura (9h30 NY).
// Pré/pós (10/12/2026, pedido do usuário): win=rsix traz também pré e pós com a marca de sessão `s`. No pregão o
// motor usa SÓ o regular (igual a antes); fora dele, o regular + a cauda estendida depois do último pregão (pós de
// ontem + pré de hoje, ou o pós de hoje), para o IFR acompanhar o preço que andou depois do fechamento.
// Valor intrabar (última barra ainda aberta) só para exibir; eventos e scores usam SÓ barras fechadas.
import { rsi } from "./chart-ta.js";

export { rsi };

export const RSI_CFG = Object.freeze({
  tf: Object.freeze({
    m1: Object.freeze({ min: 1, n: 9 }),
    m5: Object.freeze({ min: 5, n: 14 }),
    m15: Object.freeze({ min: 15, n: 14 }),
    m60: Object.freeze({ min: 60, n: 14 }),
  }),
  extra: 6, // barras fechadas além do aquecimento (n + 1) para inclinação de 5 barras
  settleS: 15, // o Yahoo publica o negócio 3–15 s depois: barra só é final se a busca foi ≥ 15 s após o fim dela
  staleBars: 3, // no pregão, última barra mais velha que 3 barras do tempo gráfico = desatualizado
});

const OPEN_MIN = 570; // 9h30 NY
const CLOSE_MIN = 960; // 16h NY
const POST_END = 1200; // 20h NY
const EARLY_CLOSE = 780; // 13h NY (meio pregão)

/** Minuto do dia em NY e data local de um carimbo (s) com o gmtoffset do Yahoo (s). */
export function nyMinute(t, g) {
  const x = t + g;
  return { day: Math.floor(x / 86400), min: Math.floor((x % 86400) / 60) };
}

/**
 * Agrupa barras de 5 min em barras de `span` min. Regular alinhado à abertura (9h30, corta no fechamento); com marca
 * de sessão `s`, pré alinhado para trás a partir das 9h30 e pós a partir do fechamento (16h, ou 13h no meio pregão),
 * sem nunca juntar barra de sessões diferentes. Sem marca, só o horário regular entra (como antes).
 * `allDay` (futuros, moedas, cripto, bolsas de fora: `isAllDay`) = o dia todo, alinhado à hora cheia, sem corte.
 * Devolve { t (início, s), h, l, c, v, end (s, fim previsto), parts }.
 */
export function resample(b, span, g = b?.g ?? 0, allDay = false) {
  const out = { t: [], o: [], h: [], l: [], c: [], v: [], end: [], parts: [] };
  if (!b?.t?.length) return out;
  let key = null;
  for (let i = 0; i < b.t.length; i++) {
    const { day, min } = nyMinute(b.t[i], g);
    const ses = b.s ? b.s[i] : "reg";
    if (!allDay && ses === "reg" && (min < OPEN_MIN || min >= CLOSE_MIN)) continue;
    const anchor = allDay ? 0 : ses === "post" ? (min >= CLOSE_MIN ? CLOSE_MIN : EARLY_CLOSE) : OPEN_MIN; // prettier-ignore
    const slot = Math.floor((min - anchor) / span);
    const k = `${day}|${ses}|${slot}`;
    if (k !== key) {
      key = k;
      const startMin = anchor + slot * span;
      const endMin = allDay ? startMin + span : Math.min(startMin + span, ses === "reg" ? CLOSE_MIN : ses === "pre" ? OPEN_MIN : POST_END); // prettier-ignore
      out.t.push(day * 86400 + startMin * 60 - g);
      out.o.push(b.o?.[i] ?? null);
      out.end.push(day * 86400 + endMin * 60 - g);
      out.h.push(b.h?.[i] ?? b.c[i]);
      out.l.push(b.l?.[i] ?? b.c[i]);
      out.c.push(b.c[i]);
      out.v.push(b.v?.[i] ?? 0);
      out.parts.push(1);
    } else {
      const j = out.t.length - 1;
      out.h[j] = Math.max(out.h[j], b.h?.[i] ?? b.c[i]);
      out.l[j] = Math.min(out.l[j], b.l?.[i] ?? b.c[i]);
      out.c[j] = b.c[i];
      out.v[j] += b.v?.[i] ?? 0;
      out.parts[j] += 1;
    }
  }
  return out;
}

/** Barras nativas (5 min ou 1 min) com o fim de cada uma. */
export function withEnds(b, span) {
  const t = b?.t ?? [];
  return { t, o: b?.o ?? t.map(() => null), h: b?.h ?? b?.c ?? [], l: b?.l ?? b?.c ?? [], c: b?.c ?? [], v: b?.v ?? [], end: t.map((x) => x + span * 60) }; // prettier-ignore
}

/**
 * IFR de um tempo gráfico. nowS = agora (s). Separa o valor intrabar do confirmado (última barra FECHADA).
 * Devolve { ok, reason, tf, n, closed: {t,h,l,c,v,r} (só fechadas), live, value, last (t da última fechada), stale }.
 */
export function rsiFrame(
  bars,
  tfKey,
  nowS,
  { regular = true, cfg = RSI_CFG, asOf = null, allDay = false } = {},
) {
  const { min, n } = cfg.tf[tfKey];
  let full = tfKey === "m1" || tfKey === "m5" ? withEnds(bars, min) : resample(bars, min, bars?.g ?? 0, allDay); // prettier-ignore
  if (tfKey === "m60") full = withOlderHours(full, bars?.h60);
  let k = full.t.length;
  // fechada = terminou ANTES de os dados serem buscados (asOf), não só antes do relógio: barra que fechou depois da
  // busca veio parcial e daria um IFR provisório como confirmado (11/12/2026: 60,44 → 60,69 na barra das 12h30)
  const cut = Number.isFinite(asOf) ? Math.min(nowS, asOf - (cfg.settleS ?? 0)) : nowS;
  while (k > 0 && full.end[k - 1] > cut) k--; // barras ainda abertas ficam fora do confirmado
  const cl = { t: full.t.slice(0, k), o: full.o.slice(0, k), h: full.h.slice(0, k), l: full.l.slice(0, k), c: full.c.slice(0, k), v: full.v.slice(0, k) }; // prettier-ignore
  const base = { tf: tfKey, n, min, g: bars?.g ?? 0 };
  if (cl.c.length < n + 1 + cfg.extra)
    return { ...base, ok: false, reason: `poucas barras (${cl.c.length} de ${n + 1 + cfg.extra})`, closed: { ...cl, r: [] } }; // prettier-ignore
  const r = rsi(cl.c, n);
  const rAll = full.t.length > k ? rsi(full.c, n) : r;
  const lastEnd = full.end[k - 1];
  const stale = regular && nowS - lastEnd > cfg.staleBars * min * 60;
  return {
    ...base,
    warming: cl.c.length < WARM_K * n, // semente do Wilder ainda pesa (> ~3% com menos de 4n barras)
    ok: true,
    reason: stale ? "desatualizado" : null,
    stale,
    closed: { ...cl, r },
    value: r.at(-1),
    live: rAll.at(-1),
    // barras ainda abertas (sem confirmação) com o IFR provisório de cada uma
    open: { t: full.t.slice(k), r: full.t.length > k ? rAll.slice(k) : [] },
    last: cl.t.at(-1),
    lastEnd,
  };
}

// Aquecimento do Wilder (research do IFR, 11/12/2026): o peso da média inicial cai como (1 − 1/n)^k; com 4n barras
// fica em ~3% (n = 14: 56 barras). Abaixo disso o valor depende de onde a série começou.
export const WARM_K = 4;

/**
 * Barras de 60 min do pregão regular de dias ANTERIORES (h60, de api/intraday win=rsix) antes das montadas das
 * barras de 5 min: aquecem o IFR de 60 min (5 pregões = ~33 barras, pouco para n = 14). Só entram as mais velhas
 * que a 1ª barra montada; sem h60 volta igual.
 */
export function withOlderHours(full, h60) {
  if (!h60?.t?.length) return full;
  const first = full.t.length ? full.t[0] : Infinity;
  const k = h60.t.filter((t) => t < first).length;
  if (!k) return full;
  const cut = (a, f = (x) => x) => (a ?? []).slice(0, k).map(f);
  return {
    t: [...cut(h60.t), ...full.t],
    o: [...cut(h60.o), ...full.o],
    h: [...cut(h60.h), ...full.h],
    l: [...cut(h60.l), ...full.l],
    c: [...cut(h60.c), ...full.c],
    v: [...cut(h60.v), ...full.v],
    end: [...cut(h60.t, (t) => t + 3600), ...full.end],
    parts: [...cut(h60.t, () => 12), ...(full.parts ?? full.t.map(() => 1))],
  };
}

/** Situação dos dados de um ativo: quais tempos gráficos valem como confirmação. */
export function dataQuality(frames) {
  const out = {};
  for (const [k, f] of Object.entries(frames)) {
    out[k] = !f ? "sem dados" : !f.ok ? f.reason : f.stale ? "desatualizado" : "ok";
  }
  return out;
}

/** Tempo gráfico utilizável para confirmar (existe, aquecido e não desatualizado). */
export const usable = (f) => !!f && f.ok && !f.stale;

/** Só o pregão regular (pré/pós distorcem o IFR). Série sem marca de sessão volta igual. */
export function regOnly(s) {
  if (!s?.s) return s;
  const k = s.s.map((x, i) => (x === "reg" ? i : -1)).filter((i) => i >= 0);
  return { t: k.map((i) => s.t[i]), c: k.map((i) => s.c[i]), g: s.g };
}

const FIELDS = ["t", "o", "h", "l", "c", "v", "s"];
const pick = (b, idx) => {
  const o = { g: b.g };
  for (const f of FIELDS) if (b[f]) o[f] = idx.map((i) => b[f][i]);
  if (b.h60) o.h60 = b.h60; // barras antigas de 60 min (aquecimento do IFR de 60 min) seguem junto
  return o;
};

/** Só as barras do pregão regular (marca s === "reg"), com todos os campos. Sem marca de sessão volta igual. */
export function regPart(b) {
  if (!b?.s) return b;
  return pick(
    b,
    b.s.map((x, i) => (x === "reg" ? i : -1)).filter((i) => i >= 0),
  );
}

/** Regular + a cauda estendida depois da última barra do regular (pós/pré seguintes). Sem marca volta igual. */
export function withTail(b) {
  if (!b?.s) return b;
  const lastReg = b.s.lastIndexOf("reg");
  return pick(
    b,
    b.s.map((x, i) => (x === "reg" || i > lastReg ? i : -1)).filter((i) => i >= 0),
  );
}

/**
 * Cauda estendida usada fora do pregão: { ses: "pre" | "post" | null (sessão da última barra), n (barras de
 * pré/pós na conta), t (início da última barra, s), px (último preço) }. null = sem marca de sessão ou sem cauda.
 */
export function tailInfo(b) {
  if (!b?.s?.length) return null;
  const lastReg = b.s.lastIndexOf("reg");
  const n = b.s.length - 1 - lastReg;
  if (n <= 0) return null;
  return { ses: b.s.at(-1), n, t: b.t.at(-1), px: b.c.at(-1) };
}

/**
 * Motor ÚNICO do IFR (IFR inteligente, Watchlist e gráfico do ativo usam este): 1m IFR 9 nas barras de 1 min;
 * 5/15/60m IFR 14 nas barras de 5 min de `win=rsix` (5 pregões de aquecimento). `ext` (fora do pregão) = regular
 * + cauda de pré/pós; senão só o regular. Puro.
 */
export function rsiFramesOf(s5, s1, nowS, { regular = true, ext = false } = {}) {
  if (!s5?.t?.length) return null;
  const b5 = ext ? withTail(s5) : regPart(s5);
  const r1 = s1 ? (ext ? withTail(s1) : regOnly(s1)) : null;
  // `at` (ms) = hora da busca, gravada pela central de barras; sem ela vale o relógio
  const asOf = (x) => (Number.isFinite(x?.at) ? Math.floor(x.at / 1000) : null);
  const o5 = { regular, asOf: asOf(s5), allDay: isAllDay(s5) };
  return {
    m1: r1?.t?.length ? rsiFrame(r1, "m1", nowS, { regular, asOf: asOf(s1) }) : null,
    m5: rsiFrame(b5, "m5", nowS, o5),
    m15: rsiFrame(b5, "m15", nowS, o5),
    m60: rsiFrame(b5, "m60", nowS, o5),
  };
}

/** Valores por camada (null quando a camada não tem barras suficientes). */
export const frameValues = (fr) =>
  Object.fromEntries(["m1", "m5", "m15", "m60"].map((k) => [k, fr?.[k]?.ok ? fr[k].value : null]));

/** IFR do motor alinhado aos horários de um gráfico de 5 min (barra fora da conta do motor = null). */
export function alignM5(frame, times) {
  const r = frame?.closed?.r;
  if (!frame?.ok || !r?.length) return null;
  const m = new Map(frame.closed.t.map((t, i) => [t, r[i]]));
  return times.map((t) => m.get(t) ?? null);
}

/** Tempos só do gráfico (IFR 14), além dos do motor: 30 min (também no Raio X), 2 h e 4 h (velas agrupadas). */
export const CHART_CFG = Object.freeze({
  ...RSI_CFG,
  tf: Object.freeze({
    ...RSI_CFG.tf,
    m30: Object.freeze({ min: 30, n: 14 }),
    m120: Object.freeze({ min: 120, n: 14 }),
    m240: Object.freeze({ min: 240, n: 14 }),
  }),
});

/**
 * Ativo sem pré/pós que negocia fora de 9h30–16h do próprio fuso (futuros, moedas, cripto, índice da B3): 15 min ou
 * mais montados do dia todo, como as velas do gráfico; o corte de 9h30–16h é das ações dos EUA. Pede > 5% das barras
 * fora (uma barra solta depois do fechamento de um índice dos EUA não conta).
 */
export function isAllDay(b) {
  if (!b?.s?.length || b.s.some((x) => x !== "reg")) return false;
  const out = b.t.filter((t) => {
    const { min } = nyMinute(t, b.g ?? 0);
    return min < OPEN_MIN || min >= CLOSE_MIN;
  }).length;
  return out > b.t.length * 0.05;
}

/** 2 h e 4 h: 5 pregões não aquecem o Wilder; entram antes as barras de 60 min dos dias anteriores (`h60`). */
function withOlder(b, min) {
  const h = b?.h60;
  if (min <= 60 || !h?.t?.length || !b.t.length) return b;
  const ix = h.t.map((_, i) => i).filter((i) => h.t[i] < b.t[0] && h.c[i] > 0);
  const o = { g: b.g };
  for (const f of ["t", "o", "h", "l", "c", "v"]) o[f] = [...ix.map((i) => h[f]?.[i] ?? null), ...(b[f] ?? b.t.map(() => null))]; // prettier-ignore
  if (b.s) o.s = [...ix.map(() => "reg"), ...b.s];
  return o;
}

/** IFR 14 de um tempo do gráfico (5, 15, 30, 60, 120 ou 240 min) nas barras `win=rsix`, regra de sessão do motor. */
export function chartFrame(s5, min, nowS, { regular = true, ext = false } = {}) {
  if (!s5?.t?.length || !CHART_CFG.tf[`m${min}`]) return null;
  const b = ext ? withTail(s5) : regPart(s5);
  const asOf = Number.isFinite(s5.at) ? Math.floor(s5.at / 1000) : null;
  return rsiFrame(withOlder(b, min), `m${min}`, nowS, { regular, asOf, cfg: CHART_CFG, allDay: isAllDay(s5) }); // prettier-ignore
}

/**
 * IFR do gráfico no TEMPO DAS VELAS da janela aberta (`min`; 23/12/2026, pedido do usuário: cada janela com o seu
 * IFR), dia INTEIRO, sem buraco no pré/pós: barras do regular com a conta do motor e cada trecho de pré/pós antes do
 * último pregão com o valor que o motor mostrava naquela hora (regular anterior + a cauda estendida até ali,
 * `withTail` do recorte). `ext` = fora do pregão (cauda depois do último regular já entra). Mesmos números do IFR
 * inteligente e da faixa em cada barra. `times` = início de cada vela; vela que não começa junto com a barra do motor
 * (60 min no pré) leva a última barra fechada dentro dela. Puro.
 */
export function chartRsi(s5, times, nowS, { regular = true, ext = false, min = 5 } = {}) {
  if (!s5?.t?.length || !times?.length) return null;
  const span = min * 60;
  const out = new Map();
  const put = (fr, from = -Infinity) => {
    const r = fr?.closed?.r;
    if (!fr?.ok || !r?.length) return;
    fr.closed.t.forEach((t, i) => {
      if (t + span > from && !out.has(t)) out.set(t, r[i]);
    });
  };
  const base = chartFrame(s5, min, nowS, { regular, ext });
  put(base);
  if (s5.s) {
    const lastReg = s5.s.lastIndexOf("reg");
    const first = times[0];
    for (let i = 0; i < lastReg; i++) {
      // fim de um trecho de pré/pós (a barra seguinte é do regular) que aparece no gráfico
      if (s5.s[i] === "reg" || s5.s[i + 1] !== "reg" || s5.t[i] < first) continue;
      const idx = Array.from({ length: i + 1 }, (_, k) => k);
      put(chartFrame({ ...pick(s5, idx), at: s5.at }, min, nowS, { regular: false, ext: true }), first); // prettier-ignore
    }
  }
  const keys = [...out.keys()].sort((a, b) => a - b);
  let j = -1;
  const v = times.map((t) => {
    if (out.has(t)) return out.get(t);
    if (min <= 30) return null; // 5, 15 e 30 min: velas e barras do motor começam sempre juntas
    while (j + 1 < keys.length && keys[j + 1] + span <= t + span) j++;
    return j >= 0 && keys[j] + span > t ? out.get(keys[j]) : null;
  });
  if (!v.some((x) => x != null)) return null;
  // barra em formação + preço de agora: IFR com o último preço real (`live`), PROVISÓRIO (muda até a barra
  // fechar); linha separada a partir do último ponto fechado, para o gráfico chegar ao último minuto
  const live = base?.ok ? base.live : null;
  let k = -1;
  if (base?.ok) times.forEach((t, i) => t <= base.closed.t.at(-1) + span - 1 && v[i] != null && (k = i)); // prettier-ignore
  v.prov =
    k >= 0 && Number.isFinite(live) && k < times.length - 1
      ? times.map((t, i) => {
          if (i < k) return null;
          if (i === k) return v[i];
          const o = base.open.t.indexOf(t);
          return o >= 0 ? base.open.r[o] : live; // ponto do preço ao vivo (fora da grade) = último
        })
      : null;
  return v;
}

/** IFR de 5 min do gráfico do dia inteiro (ver `chartRsi`). */
export const chartM5 = (s5, times, nowS, opt = {}) => chartRsi(s5, times, nowS, { ...opt, min: 5 });
