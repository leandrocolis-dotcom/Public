// Vercel Function: barras de 5 min dos últimos 5 pregões de UM ativo do universo (Yahoo Finance, gratuito).
// GET /api/intraday?symbol=SPY -> { symbol, fetched_at, market_state, gmtoffset, bars: { t, o, h, l, c, v } }
// ?leaders=1 -> Candidatos a liderança (api/_leaders.js).
// ?prepost=1 inclui pré (4:00–9:30) e pós-mercado (16:00–20:00) com bars.s = "pre" | "reg" | "post".
// Aceita ticker válido (mesma regra de /api/history; não é um proxy aberto). t em segundos Unix.
// Futuro contínuo (XX=F): barras do contrato VIGENTE, o mesmo que /api/quotes usa (campo fut), para o gráfico
// ter o mesmo preço das tabelas. Pré/pós só existe em ações e ETFs: futuros, moedas, índices e cripto = "reg".
import { ASSETS } from "../assets/universe.js";
import { deadlineIn, httpFetch } from "./_http.js";
import { SYMBOL_RE } from "./quotes.js";
import { activeContract, rootOf } from "../assets/futures.js";
import { sessionInfo } from "../assets/sessions.js";
import { compactForTrend } from "../assets/strong-trend.js";

export const ALLOWED = new Set(Object.values(ASSETS).map((a) => a.yahoo));

/** Sessão da barra pelo horário local da bolsa: pré antes de 9:30, pós a partir de 16:00 (13:00 nos encurtados). */
export function sessionOf(t, gmt) {
  const local = t + (gmt ?? 0);
  const m = Math.floor((((local % 86400) + 86400) % 86400) / 60);
  const day = sessionInfo(new Date(local * 1000).toISOString().slice(0, 10));
  return m < 570 ? "pre" : m >= (day.open ? day.closeMin : 960) ? "post" : "reg";
}

/** Resposta do Yahoo (v8/chart) -> barras sem buracos (descarta barras sem preço). */
export function parseChart(json, prepost = false) {
  const r = json?.chart?.result?.[0];
  const q = r?.indicators?.quote?.[0];
  if (!r || !q || !r.timestamp) return null;
  const bars = { t: [], o: [], h: [], l: [], c: [], v: [] };
  // pré/pós só em ações e ETFs (sem tipo informado: decide pelo símbolo)
  const it = r.meta?.instrumentType;
  const ext = it ? ["EQUITY", "ETF", "MUTUALFUND"].includes(it) : !/[=^]|-USD$/.test(String(r.meta?.symbol ?? "")); // prettier-ignore
  r.timestamp.forEach((t, i) => {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    if (![o, h, l, c].every((x) => typeof x === "number" && Number.isFinite(x))) return;
    bars.t.push(t);
    bars.o.push(o);
    bars.h.push(h);
    bars.l.push(l);
    bars.c.push(c);
    bars.v.push(q.volume?.[i] ?? 0);
    if (prepost) (bars.s ??= []).push(ext ? sessionOf(t, r.meta?.gmtoffset) : "reg");
  });
  if (!bars.t.length) return null;
  return {
    symbol: r.meta?.symbol,
    market_state: r.meta?.marketState ?? null,
    gmtoffset: r.meta?.gmtoffset ?? null,
    prev_close: r.meta?.chartPreviousClose ?? null,
    bars,
  };
}

async function fetchSym(sym, prepost, range = "5d", interval = "5m", opts = {}) {
  const url =
    "https://query1.finance.yahoo.com/v8/finance/chart/" +
    encodeURIComponent(sym) +
    `?range=${range}&interval=${interval}&includePrePost=${prepost}`;
  return httpFetch(url, opts, async (r) => {
    if (!r.ok) throw new Error(`chart HTTP ${r.status}`);
    return parseChart(await r.json(), prepost);
  });
}

export async function fetchIntraday(
  symbol,
  prepost = false,
  range = "5d",
  interval = "5m",
  opts = {},
) {
  const c = rootOf(symbol) && activeContract(symbol, new Date());
  let out = null;
  let fut = null;
  if (c) {
    // contrato vigente (o mesmo das cotações); sem barras dele, fica o contínuo do Yahoo
    out = await fetchSym(c.sym, prepost, range, interval, opts).catch(() => null);
    if (out) fut = c.sym.split(".")[0];
  }
  out ??= await fetchSym(symbol, prepost, range, interval, opts);
  if (!out) throw new Error("sem barras");
  return { ...out, symbol, ...(fut ? { fut } : {}), fetched_at: new Date().toISOString(), source: "Yahoo Finance" }; // prettier-ignore
}

/**
 * Lote para a Rotação relativa intraday: ?symbols=A,B,...&win=short|long (até MAX_BATCH símbolos, com pré/pós).
 * short = 2 pregões em barras de 5 min (janelas 1h, 2h e Hoje, com a véspera para aquecer as médias);
 * long = 5 pregões em barras de 30 min (2 e 5 dias). Só fechamento, horário e sessão (resposta enxuta).
 */
// 48: o pêndulo pede 42 (pernas + VIX + substitutos); com 40, a chave em ordem alfabética cortava ^VIX e ^VIX3M
// (02/12/2026) e as janelas 1h/3h/5h, o histórico e o radar ficavam cegos para o VIX.
export const MAX_BATCH = 48;
// hour = 1 mês em barras de 60 min SÓ do pregão regular: a aceleração da Watchlist (assets/accel.js), mesma base do estudo
// trend = motor de tendência forte (assets/strong-trend.js): 1 mês de 5 min do pregão, devolve só hoje + perfil
// m1 = 2 dias em barras de 1 min (escada de alta da Watchlist)
export const BATCH_WIN = {
  short: ["2d", "5m"],
  long: ["5d", "30m"],
  hour: ["1mo", "60m"],
  trend: ["1mo", "5m"],
  m1: ["2d", "1m"],
  ix: ["1d", "1m"], // Motor Intraday V1 (assets/ix-*.js, 14/12/2026): 1 min do dia INTEIRO de hoje, com OHLCV; com pré/pós e `s` desde 15/12/2026
  c1: ["2d", "1m"], // aba Velas (14/12/2026): 1 min com abertura/máxima/mínima/volume e sessão, só as últimas C1_KEEP
  rsi: ["5d", "5m"], // IFR inteligente (assets/rsi-*.js): 5 pregões de 5 min só do regular, com h/l/v
  rsix: ["5d", "5m"], // idem com pré/pós e a marca de sessão s (o motor usa o regular no pregão e a cauda fora dele)
};
/** Lote de 1 min (escada de alta da Watchlist): só as últimas barras (2 h de negócio + folga), resposta enxuta. */
/** Lote de velas de 1 min da aba Velas: 2 h 30 de barras (o bastante para ATR, estrutura e volume relativo). */
export const C1_KEEP = 150;
export const M1_KEEP = 330; // 5 h 30 de barras de 1 min (janela mais longa da escada = 5 h)
export function parseSymbols(raw) {
  return validSymbols(raw).slice(0, MAX_BATCH);
}
/** Todos os símbolos válidos do pedido (sem o corte de MAX_BATCH): o excedente vai para `missing`, nunca some calado. */
function validSymbols(raw) {
  const out = [];
  for (const s of String(raw ?? "").split(",")) {
    const v = s.trim();
    if (v && (ALLOWED.has(v) || SYMBOL_RE.test(v.replace(/^\^/, ""))) && !out.includes(v))
      out.push(v);
  }
  return out;
}
const r6 = (x) => Number(x.toPrecision(7));
// Aquecimento do IFR de 60 min (11/12/2026, research do IFR): 5 pregões dão ~33 barras de 60 min e a semente do
// Wilder ainda pesava ~26% no valor de hoje. Junto do win=rsix vão as barras de 60 min do pregão REGULAR dos dias
// ANTERIORES à janela de 5 min (1 mês do Yahoo, alinhadas às 9h30), só para aquecer o IFR de 60 min (rsiFrame m60).
// Cache de 20 min por ativo (os dias anteriores não mudam no pregão).
const H60_TTL = 20 * 60_000;
const h60Memo = new Map();
async function olderHours(sym, b, deadline) {
  const first = b.t?.[0];
  if (!Number.isFinite(first)) return null;
  let hit = h60Memo.get(sym);
  if (!hit || Date.now() - hit.at > H60_TTL) {
    try {
      const o = await fetchIntraday(sym, false, "1mo", "60m", { timeout: 5000, deadline });
      hit = { at: Date.now(), bars: o.bars };
      h60Memo.set(sym, hit);
    } catch {
      return null; // sem as barras antigas o IFR de 60 min segue como antes (marcado em aquecimento)
    }
  }
  const h = hit.bars;
  const k = h.t.findIndex((t) => t >= first);
  const n = k < 0 ? h.t.length : k;
  if (n <= 0) return null;
  const sl = (a) => a.slice(0, n).map((x) => (x > 0 ? r6(x) : null));
  return {
    t: h.t.slice(0, n),
    o: sl(h.o ?? h.c),
    h: sl(h.h),
    l: sl(h.l),
    c: sl(h.c),
    v: h.v.slice(0, n),
  };
}
export async function fetchBatch(symbols, win = "short") {
  const [range, interval] = BATCH_WIN[win] ?? BATCH_WIN.short;
  const deadline = deadlineIn(8500);
  const series = {};
  const missing = [];
  await Promise.all(
    symbols.map(async (sym) => {
      try {
        const o = await fetchIntraday(
          sym,
          !["hour", "trend", "rsi"].includes(win), // rsix, m1, c1 e ix com pré/pós
          range,
          interval,
          {
            timeout: 6000,
            deadline,
          },
        );
        const b = o.bars;
        if (win === "trend") {
          const x = compactForTrend(b);
          if (x) series[sym] = x;
          else missing.push(sym);
          return;
        }
        if (win === "rsi" || win === "rsix") {
          series[sym] = { t: b.t, o: b.o?.map((x) => (x > 0 ? r6(x) : null)), h: b.h.map(r6), l: b.l.map(r6), c: b.c.map(r6), v: b.v, g: o.gmtoffset ?? 0 }; // prettier-ignore
          if (win === "rsix" && b.s) series[sym].s = b.s;
          if (win === "rsix") {
            const h60 = await olderHours(sym, b, deadline);
            if (h60) series[sym].h60 = h60;
          }
          return;
        }
        if (win === "ix") {
          // t = INÍCIO da barra (Yahoo); o motor identifica pelo fechamento (t + 60) e descarta a barra em formação
          series[sym] = { t: b.t, o: b.o.map(r6), h: b.h.map(r6), l: b.l.map(r6), c: b.c.map(r6), v: b.v, g: o.gmtoffset ?? 0 }; // prettier-ignore
          if (b.s) series[sym].s = b.s; // pré/pós: o motor separa os trechos pelo horário (segmentsFor)
          return;
        }
        if (win === "c1") {
          const j = Math.max(0, b.t.length - C1_KEEP);
          series[sym] = { t: b.t.slice(j), o: b.o.slice(j).map(r6), h: b.h.slice(j).map(r6), l: b.l.slice(j).map(r6), c: b.c.slice(j).map(r6), v: b.v.slice(j), g: o.gmtoffset ?? 0 }; // prettier-ignore
          if (b.s) series[sym].s = b.s.slice(j);
          return;
        }
        const k = win === "m1" ? Math.max(0, b.t.length - M1_KEEP) : 0;
        series[sym] = {
          t: b.t.slice(k),
          c: b.c.slice(k).map(r6),
          s: b.s?.slice(k),
          g: o.gmtoffset ?? 0,
        };
      } catch {
        missing.push(sym);
      }
    }),
  );
  return { win, interval, fetched_at: new Date().toISOString(), series, missing };
}

export default async function handler(req, res) {
  const params = new URL(req.url, "http://x").searchParams;
  // Candidatos a liderança (api/_leaders.js): mesma função, para não passar do limite de 12 funções do plano
  if (params.has("leaders")) return (await import("./_leaders.js")).default(req, res);
  if (params.has("symbols")) {
    const all = validSymbols(params.get("symbols"));
    const syms = all.slice(0, MAX_BATCH);
    if (!syms.length) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(400).json({ error: "nenhum símbolo válido" });
    }
    const w = params.get("win");
    const out = await fetchBatch(syms, w in BATCH_WIN ? w : "short");
    if (all.length > syms.length) out.missing.push(...all.slice(MAX_BATCH)); // excedente aparece como faltando
    const ok = Object.keys(out.series).length > 0;
    // win=rsix/m1 alimentam os avisos do IFR: borda curta (15 s) para a barra recém-fechada chegar logo
    const edge = w === "rsix" || w === "m1" || w === "c1" || w === "ix" ? "s-maxage=15, stale-while-revalidate=30" : "s-maxage=60, stale-while-revalidate=120"; // prettier-ignore
    res.setHeader("Cache-Control", ok ? `public, ${edge}` : "no-store");
    return res.status(ok ? 200 : 502).json(out);
  }
  const symbol = params.get("symbol") ?? "";
  if (!ALLOWED.has(symbol) && !SYMBOL_RE.test(symbol.replace(/^\^/, ""))) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(400).json({ error: "símbolo inválido" });
  }
  try {
    // ?iv=1m: barras de 1 min de 2 pregões (gráfico "1min" do painel do ativo); o padrão segue 5 min
    const out =
      params.get("iv") === "1m"
        ? await fetchIntraday(symbol, params.get("prepost") === "1", "2d", "1m")
        : await fetchIntraday(symbol, params.get("prepost") === "1");
    // Cache na borda: no máximo 1 consulta por minuto por ativo, qualquer que seja o número de acessos.
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
    res.status(200).json(out);
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e?.message ?? e), fetched_at: new Date().toISOString() });
  }
}
