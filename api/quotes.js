// Vercel Function: cotações ao vivo do Yahoo Finance para o universo do site (gratuito, sem chave).
// GET /api/quotes?night=AAA,BBB -> { fetched_at, night: { SÍMBOLO: { xp, regP } } } (sessão noturna 20:00–4:00 de NY)
// GET /api/quotes[?extra=AAA,BBB][&only=1 (só os extras, até 180)] -> { fetched_at, version, market_state, quotes: { SÍMBOLO: {p, t, ms, v, av, pc, b?, a?, n?} }, missing, errors }
// Busca o universo do site + até 60 símbolos extras (os da carteira do usuário), validados por formato.
import { ASSETS } from "../assets/universe.js";
import { FLOW_ASSETS } from "../assets/flow-universe.js";
import { BR_SYMBOLS } from "../assets/br-universe.js";

import { deadlineIn, httpFetch, timeLeft } from "./_http.js";
import { nasdaq } from "./verify.js";

const EXT_TTL = 60000;
const extCache = new Map(); // SYM -> { at, v } (v = { k, p, t } ou null)
/** Pré/pós da Nasdaq com 60 s de cache por instância (o robô de cotações chama a cada 15 s). */
async function nasdaqExtCached(sym, deadline) {
  const c = extCache.get(sym);
  if (c && Date.now() - c.at < EXT_TTL) return c.v;
  const n = await nasdaq(sym, deadline).catch(() => null);
  const v = n?.ext ?? null;
  extCache.set(sym, { at: Date.now(), v });
  return v;
}
import { activeContract, rootOf } from "../assets/futures.js";
import { nyClock, sessionInfo } from "../assets/sessions.js";
import { isLeveraged } from "../assets/portfolio.js";
import { fixPrevClose, pcChecked } from "../assets/prev-close.js";

export const SYMBOLS = [
  ...new Set([
    ...Object.values(ASSETS).map((a) => a.yahoo),
    ...FLOW_ASSETS.map((a) => a.sym),
    ...BR_SYMBOLS, // Mercado › Local: a B3 também vai no canal de tempo real (quotes-feed, 15 s)
  ]),
];
const CHUNK = 60;
const MAX_EXTRA = 60;
const MAX_ONLY = 180; // ?only=1: só os extras, sem o universo (listas grandes da aba Oportunidades)
export const SYMBOL_RE = /^[A-Z0-9][A-Z0-9.\-=^]{0,14}$/;

/** Símbolos extras da URL (carteira): só formatos válidos, sem duplicar o universo, no máximo 60. */
export function parseExtra(raw, { only = false } = {}) {
  const set = new Set(only ? [] : SYMBOLS);
  return [
    ...new Set(
      String(raw ?? "")
        .toUpperCase()
        .split(",")
        .map((x) => x.trim())
        .filter((x) => SYMBOL_RE.test(x.replace(/^\^/, "")) && !set.has(x)), // índices (^BVSP) também
    ),
  ].slice(0, only ? MAX_ONLY : MAX_EXTRA);
}

let session = null; // { cookie, crumb, at }: reaproveitado enquanto a instância estiver quente

const get = (url, headers = {}, deadline = null) =>
  httpFetch(url, { headers, redirect: "manual", deadline });

export async function getSession(force = false, deadline = null) {
  if (!force && session && Date.now() - session.at < 30 * 60 * 1000) return session;
  const r1 = await get("https://fc.yahoo.com", {}, deadline);
  const cookie = (r1.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const r2 = await get(
    "https://query1.finance.yahoo.com/v1/test/getcrumb",
    { Cookie: cookie },
    deadline,
  );
  const crumb = (await r2.text()).trim();
  if (!r2.ok || !crumb || crumb.length > 40) throw new Error(`crumb HTTP ${r2.status}`);
  session = { cookie, crumb, at: Date.now() };
  return session;
}

async function quoteChunk(symbols, s, deadline = null) {
  const url =
    "https://query1.finance.yahoo.com/v7/finance/quote?symbols=" +
    encodeURIComponent(symbols.join(",")) +
    "&crumb=" +
    encodeURIComponent(s.crumb);
  const r = await get(url, { Cookie: s.cookie }, deadline);
  if (r.status === 401 || r.status === 403)
    throw Object.assign(new Error("crumb inválido"), { auth: true });
  if (!r.ok) throw new Error(`quote HTTP ${r.status}`);
  const j = await r.json();
  return j?.quoteResponse?.result ?? [];
}

// Reserva sem crumb: só preço e horário (sem volume), 20 símbolos por chamada.
async function sparkChunk(symbols, deadline = null) {
  const url =
    "https://query1.finance.yahoo.com/v7/finance/spark?range=1d&interval=1d&symbols=" +
    encodeURIComponent(symbols.join(","));
  const r = await get(url, {}, deadline);
  if (!r.ok) throw new Error(`spark HTTP ${r.status}`);
  const j = await r.json();
  return (j?.spark?.result ?? [])
    .map((x) => ({ symbol: x.symbol, meta: x.response?.[0]?.meta }))
    .filter((x) => x.meta?.regularMarketPrice);
}

const chunks = (arr, n) =>
  Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

// Barras diárias dos últimos pregões (índices e futuros), para conferir o fechamento anterior do Yahoo
// (assets/prev-close.js). Guardadas por instância: o robô de cotações chama a cada poucos segundos.
const BARS_TTL = 15 * 60_000;
const BARS_RETRY = 30_000;
const BARS_MAX = 2500; // prazo próprio: a conferência nunca segura as cotações
const barsCache = new Map(); // SYM -> { at (próxima busca), v }
async function dailyBars(symbols, deadline = null) {
  const now = Date.now();
  deadline = Math.min(deadline ?? Infinity, now + BARS_MAX);
  const need = symbols.filter((x) => !(barsCache.get(x)?.at > now));
  await Promise.allSettled(
    chunks(need, 20).map(async (cs) => {
      const got = {};
      try {
        const path = `/v7/finance/spark?range=10d&interval=1d&symbols=${encodeURIComponent(cs.join(","))}`;
        let r = await get(`https://query1.finance.yahoo.com${path}`, {}, deadline);
        if (!r.ok) r = await get(`https://query2.finance.yahoo.com${path}`, {}, deadline);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        for (const x of (await r.json())?.spark?.result ?? []) {
          const y = x.response?.[0];
          if (y?.timestamp?.length)
            got[x.symbol] = { tz: y.meta?.exchangeTimezoneName, t: y.timestamp, c: y.indicators?.quote?.[0]?.close ?? [] }; // prettier-ignore
        }
      } catch {
        // sem as barras: seguem as últimas boas (ou o pc do Yahoo) e tenta de novo em 1 min
      }
      for (const x of cs)
        barsCache.set(x, {
          at: now + (got[x] ? BARS_TTL : BARS_RETRY),
          v: got[x] ?? barsCache.get(x)?.v ?? null,
        });
    }),
  );
}

/** Corrige o fechamento anterior que ficou um pregão atrasado na fonte. Muta quotes (pcFix = data do pc velho). */
export function applyPrevClose(quotes, barsOf) {
  for (const [sym, q] of Object.entries(quotes)) {
    const f = fixPrevClose(sym, q, barsOf(sym));
    if (f) Object.assign(q, { pc: f.pc }, f.from ? { pcFix: f.from } : { t: f.t });
  }
  return quotes;
}

/**
 * Pré ou pós-mercado (ações/ETFs dos EUA): o preço estendido mais recente, se for posterior ao fechamento
 * regular. xk: "pre" | "post"; xp: preço; xt: horário (s); xc: variação vs. o regular (fração).
 */
export function extendedHours(q) {
  const cands = [
    ["pre", q.preMarketPrice, q.preMarketTime],
    ["post", q.postMarketPrice, q.postMarketTime],
  ].filter(([, p, t]) => p > 0 && t > (q.regularMarketTime ?? 0));
  if (!cands.length) return {};
  const [k, p, t] = cands.sort((a, b) => b[2] - a[2])[0];
  // negócio isolado em ETF pouco líquido (UAE a 18,50 com fechamento 22,64 às 4h de NY, 01/12/2026): ETF sem
  // alavancagem não anda > 10% no pré/pós sem o mercado andar junto; ações (balanço) e alavancados ficam livres
  const xc = q.regularMarketPrice > 0 ? p / q.regularMarketPrice - 1 : null;
  if (
    q.quoteType === "ETF" &&
    Math.abs(xc) > 0.1 &&
    !isLeveraged(q.symbol, q.longName ?? q.shortName)
  )
    return {};
  return {
    xk: k,
    xp: p,
    xt: t,
    xc,
  };
}

/**
 * Melhor oferta (Long & Short: spread e preço limite; docs/long-short/MAPEAMENTO.md). b: bid, a: ask. Só quando
 * os dois existem, são > 0 e b ≤ a: oferta ausente ou cruzada não entra (o app trata como preço não confiável).
 */
export function bidAsk(q) {
  const b = q?.bid;
  const a = q?.ask;
  if (!(b > 0 && a > 0 && b <= a)) return {};
  // oferta velha: o Yahoo às vezes devolve bid/ask de outro dia (QQQ 717 com preço 658 no pré de 01/12/2026)
  const refs = [q.regularMarketPrice, q.preMarketPrice, q.postMarketPrice].filter((x) => x > 0);
  const mid = (b + a) / 2;
  return refs.length && !refs.some((r) => Math.abs(mid / r - 1) <= 0.03) ? {} : { b, a };
}

/**
 * Futuros: o contínuo do Yahoo (XX=F) congela ou salta perto do vencimento. Para cada XX=F pedido, busca
 * também o contrato vigente pelo calendário (assets/futures.js) e devolve a cotação dele sob o mesmo nome,
 * com fut = código do contrato (ex.: "HEZ26"). Sem cotação do contrato, fica o contínuo.
 * Devolve { "HE=F": "HEZ26.CME", ... }.
 */
export function futContracts(symbols, now = new Date()) {
  const out = {};
  for (const s of symbols) {
    const c = rootOf(s) && activeContract(s, now);
    if (c) out[s] = c.sym;
  }
  return out;
}

/** Troca a cotação do contínuo pela do contrato vigente (mesmo nome, campo fut). Muta quotes. */
export function applyFutContracts(quotes, map, keep = new Set()) {
  for (const [cont, sym] of Object.entries(map)) {
    const k = quotes[sym];
    if (!keep.has(sym)) delete quotes[sym]; // contrato pedido só por causa do contínuo
    if (!k) continue;
    const c = quotes[cont];
    // sempre o contrato vigente: o histórico (scripts/fut-adjust.mjs) também está no nível dele
    quotes[cont] = { ...k, fut: sym.split(".")[0], ...(c && "n" in c ? { n: c.n } : {}) };
  }
  return quotes;
}

export async function fetchAll(symbols = SYMBOLS, extra = [], { deadline = null } = {}) {
  const extraSet = new Set(extra);
  symbols = [...symbols, ...extra];
  const fut = futContracts(symbols);
  const asked = symbols;
  symbols = [...new Set([...symbols, ...Object.values(fut)])];
  const quotes = {};
  const wanted = new Set(symbols); // o Yahoo às vezes devolve apelidos de símbolos: ficam de fora
  const errors = [];
  const calls = { quote: 0, spark: 0, nasdaq: 0 }; // consultas feitas (contadores do robô de cotações)
  const bars = dailyBars(symbols.filter(pcChecked), deadline); // em paralelo com as cotações
  let s = null;
  try {
    s = await getSession(false, deadline);
  } catch (e) {
    errors.push(`sessão Yahoo: ${e.message}`);
  }
  if (s) {
    const run = async (sess) => {
      const cs = chunks(symbols, CHUNK);
      calls.quote += cs.length;
      return Promise.allSettled(cs.map((c) => quoteChunk(c, sess, deadline)));
    };
    let results = await run(s);
    if (
      results.some((r) => r.status === "rejected" && r.reason?.auth) &&
      timeLeft(deadline) > 6000
    ) {
      try {
        results = await run(await getSession(true, deadline));
      } catch (e) {
        errors.push(`sessão Yahoo (renovação): ${e.message}`);
      }
    }
    for (const r of results) {
      if (r.status === "rejected") {
        errors.push(`cotação: ${r.reason?.message ?? r.reason}`);
        continue;
      }
      for (const q of r.value) {
        if (!wanted.has(q.symbol)) continue;
        if (typeof q.regularMarketPrice !== "number" || !q.regularMarketTime) continue;
        quotes[q.symbol] = {
          p: q.regularMarketPrice,
          t: q.regularMarketTime,
          ms: q.marketState ?? null,
          v: q.regularMarketVolume ?? null,
          dh: q.regularMarketDayHigh ?? null,
          dl: q.regularMarketDayLow ?? null,
          h52: q.fiftyTwoWeekHigh ?? null,
          l52: q.fiftyTwoWeekLow ?? null,
          av3: q.averageDailyVolume3Month ?? null,
          mc: q.marketCap ?? null,
          av: q.averageDailyVolume10Day ?? null,
          pc: q.regularMarketPreviousClose ?? null,
          ro: q.regularMarketOpen ?? null, // abertura oficial do pregão (Motor Intraday V1, M1)
          ...extendedHours(q),
          ...bidAsk(q),
          ...(extraSet.has(q.symbol) ? { n: q.shortName ?? q.longName ?? null } : {}),
        };
      }
    }
  }
  const missing1 = symbols.filter((x) => !quotes[x]);
  if (missing1.length && timeLeft(deadline) > 1500) {
    const cs = chunks(missing1, 20);
    calls.spark += cs.length;
    const results = await Promise.allSettled(cs.map((c) => sparkChunk(c, deadline)));
    for (const r of results) {
      if (r.status === "rejected") {
        errors.push(`reserva (spark): ${r.reason?.message ?? r.reason}`);
        continue;
      }
      for (const { symbol, meta } of r.value) {
        if (!wanted.has(symbol)) continue;
        quotes[symbol] = {
          p: meta.regularMarketPrice,
          t: meta.regularMarketTime,
          ms: null,
          v: null,
          av: null,
          pc: meta.chartPreviousClose ?? null,
        };
      }
    }
  }
  // 3ª camada: Nasdaq (fonte independente, sem chave) para ações/ETFs dos EUA que o Yahoo não devolveu.
  const missing2 = symbols.filter((x) => !quotes[x] && /^[A-Z]{1,5}$/.test(x)).slice(0, 15);
  if (missing2.length && timeLeft(deadline) > 3000) {
    calls.nasdaq += missing2.length;
    const got = await Promise.all(missing2.map((x) => nasdaq(x, deadline).catch(() => null)));
    got.forEach((n, i) => {
      if (n?.price > 0)
        quotes[missing2[i]] = {
          p: n.price,
          t: Math.floor(Date.now() / 1000),
          ms: n.open ? "REGULAR" : null,
          v: null,
          av: null,
          pc: n.prevClose,
          src: "nasdaq",
        };
    });
  }
  // Pré/pós pela Nasdaq quando o Yahoo não tem negócio estendido (ETF pouco líquido: HIBL, 01/12/2026). Só nas
  // horas estendidas, só ações/ETFs dos EUA, até 12 por chamada (os pedidos extras primeiro) e 60 s de cache.
  const extNeed = symbols
    .filter(
      (x) =>
        quotes[x] &&
        !quotes[x].xp &&
        /^(PRE|POST|POSTPOST|PREPRE)$/.test(quotes[x].ms ?? "") &&
        /^[A-Z]{1,5}$/.test(x),
    ) // prettier-ignore
    .sort((a, b) => extraSet.has(b) - extraSet.has(a))
    .slice(0, 12);
  if (extNeed.length && timeLeft(deadline) > 3000) {
    const got = await Promise.all(extNeed.map((x) => nasdaqExtCached(x, deadline)));
    got.forEach((e, i) => {
      const q = quotes[extNeed[i]];
      if (!e || !(e.t > (q.t ?? 0)) || !(q.p > 0)) return;
      const xc = e.p / q.p - 1;
      if (Math.abs(xc) > 0.25) return; // negócio isolado fora de qualquer faixa razoável
      Object.assign(q, { xk: e.k, xp: e.p, xt: e.t, xc, xsrc: "nasdaq" });
    });
    calls.nasdaq += got.filter((e) => e !== undefined).length;
  }
  // Sem negócio estendido na cotação nem na Nasdaq (ETF novo listado na Cboe: ANTT, 21/12/2026): último negócio
  // real das barras de 1 min do gráfico do Yahoo com pré/pós. Só preço negociado; nada estimado.
  const extLeft = extNeed.filter((x) => !quotes[x].xp).slice(0, 8);
  if (extLeft.length && timeLeft(deadline) > 3000) {
    const got = await Promise.all(extLeft.map((x) => chartExtCached(x, deadline)));
    got.forEach((e, i) => {
      const q = quotes[extLeft[i]];
      if (!e || !(e.t > (q.t ?? 0)) || !(q.p > 0)) return;
      const xc = e.p / q.p - 1;
      if (Math.abs(xc) > 0.25) return;
      Object.assign(q, { xk: e.k, xp: e.p, xt: e.t, xc, xsrc: "chart" });
    });
  }
  await bars;
  const blind = Object.keys(quotes).filter((x) => pcChecked(x) && !barsCache.get(x)?.v);
  if (blind.length > 5) errors.push(`fechamento anterior sem conferência: ${blind.length} ativos`);
  applyPrevClose(quotes, (x) => barsCache.get(x)?.v); // antes da troca de nome: barras do próprio contrato
  applyFutContracts(quotes, fut, new Set(asked));
  // VIX real nas horas estendidas da CBOE (3:15–9:30 de NY): o /v7/quote repete o fechamento, mas o gráfico de 5 min
  // tem o índice ao vivo. Medido em 30/11/2026 (60 pregões): a estimativa pelo VIXY errava 1,9% em média; pelo ES, 3,1%.
  if (quotes["^VIX"] && vixGthWindow(Date.now())) {
    try {
      const g = await vixGth(deadline);
      if (g && g.t > (quotes["^VIX"].t ?? 0)) Object.assign(quotes["^VIX"], { gp: g.p, gt: g.t });
    } catch (e) {
      errors.push(`VIX estendido: ${e.message}`);
    }
  }
  symbols = asked;
  const viaNasdaq = Object.values(quotes).filter((q) => q.src === "nasdaq").length;
  return {
    fetched_at: new Date().toISOString(),
    version: (process.env.VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 7),
    source: viaNasdaq ? `Yahoo Finance + Nasdaq (${viaNasdaq})` : "Yahoo Finance",
    market_state: quotes.SPY?.ms ?? null,
    count: Object.keys(quotes).length,
    total: symbols.length,
    quotes,
    missing: symbols.filter((x) => !quotes[x]),
    errors,
    calls,
  };
}

/** Janela das horas estendidas do VIX (CBOE GTH antes do pregão): 3:15–9:30 de NY em dia de pregão. */
export function vixGthWindow(ms) {
  const { date, min } = nyClock(ms);
  return sessionInfo(date).open && min >= 195 && min < 570;
}

/** Último VIX das barras de 5 min (com as horas estendidas). { p, t } ou null. */
export async function vixGth(deadline = null) {
  const r = await get("https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX?interval=5m&range=1d&includePrePost=true", {}, deadline); // prettier-ignore
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const res = (await r.json())?.chart?.result?.[0];
  const t = res?.timestamp ?? [];
  const c = res?.indicators?.quote?.[0]?.close ?? [];
  for (let i = t.length - 1; i >= 0; i--) if (c[i] > 0) return { p: c[i], t: t[i] };
  return null;
}

const MAX_NIGHT = 25;

/**
 * Sessão noturna (20:00–4:00 de NY): o Yahoo só expõe o último negócio dela no fulldayPrice do gráfico
 * (o /v7/quote repete o regular). Um pedido por símbolo, por isso só a carteira (até 25).
 * Devolve { SYM: { xp, regP, postP } } só quando o preço noturno difere do último pós/regular.
 */
/** Último negócio do pré/pós nas barras de 1 min (pura): { k, p, t } ou null. Pregão regular não conta. */
export function chartExt(res) {
  const t = res?.timestamp ?? [];
  const c = res?.indicators?.quote?.[0]?.close ?? [];
  for (let i = t.length - 1; i >= 0; i--) {
    if (!(c[i] > 0)) continue;
    const min = nyClock(t[i] * 1000).min;
    if (min >= 570 && min < 960) return null; // último negócio é do pregão: nada a acrescentar
    return { k: min < 570 ? "pre" : "post", p: c[i], t: t[i] };
  }
  return null;
}

const chartCache = new Map();
async function chartExtCached(sym, deadline) {
  const c = chartCache.get(sym);
  if (c && Date.now() - c.at < 30_000) return c.v;
  let v = null;
  try {
    const r = await get(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1m&range=1d&includePrePost=true`,
      {},
      deadline,
    );
    if (r.ok) v = chartExt((await r.json())?.chart?.result?.[0]);
  } catch {
    v = null;
  }
  chartCache.set(sym, { at: Date.now(), v });
  return v;
}

export function nightOf(meta) {
  const xp = meta?.fulldayPrice;
  const reg = meta?.regularMarketPrice;
  if (!(xp > 0) || !(reg > 0) || Math.abs(xp - reg) < 1e-9) return null;
  return { xp, regP: reg };
}

export async function nightQuotes(symbols, deadline = null) {
  const out = {};
  const got = await Promise.allSettled(
    symbols.map(async (sym) => {
      const r = await get(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=1d`,
        {},
        deadline,
      );
      if (!r.ok) throw new Error(`${sym} HTTP ${r.status}`);
      const j = await r.json();
      return [sym, nightOf(j?.chart?.result?.[0]?.meta)];
    }),
  );
  for (const g of got) if (g.status === "fulfilled" && g.value[1]) out[g.value[0]] = g.value[1];
  return out;
}

export default async function handler(req, res) {
  try {
    const qs = new URL(req.url, "http://x").searchParams;
    if (qs.get("night")) {
      const syms = parseExtra(qs.get("night"), { only: true })
        .filter((x) => /^[A-Z]{1,5}(-[A-Z])?$/.test(x))
        .slice(0, MAX_NIGHT);
      const night = await nightQuotes(syms, deadlineIn(9000));
      res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=60");
      return res.status(200).json({ fetched_at: new Date().toISOString(), night });
    }
    const only = qs.get("only") === "1";
    const extra = parseExtra(qs.get("extra"), { only });
    if (only && !extra.length) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(400).json({ error: "informe ?extra=AAA,BBB com only=1" });
    }
    const out = await fetchAll(only ? [] : SYMBOLS, extra, { deadline: deadlineIn(22000) });
    const ok = out.count > 0;
    // Cache na borda: no máximo 1 consulta ao Yahoo por minuto, qualquer que seja o número de acessos.
    // ba=1 (Long & Short: bid/ask para o preço limite e o spread): sem cache, senão chega com minutos de idade.
    const ba = qs.get("ba") === "1";
    res.setHeader(
      "Cache-Control",
      !ok || ba ? "no-store" : "public, s-maxage=60, stale-while-revalidate=120", // prettier-ignore
    );
    res.status(ok ? 200 : 502).json(out);
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e?.message ?? e), fetched_at: new Date().toISOString() });
  }
}
