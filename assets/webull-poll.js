// Preço da Webull direto no aparelho (14/12/2026, pedido do usuário: "melhore ao máximo a defasagem").
// Medido no pós de 14/12: negócio → aparelho 0,82 s (Webull, consulta a cada ~1 s) × 2,48 s (streamer do Yahoo),
// no mesmo minuto. Endereço público da Webull (sem chave, CORS liberado), não oficial: se mudar ou recusar, o
// app segue com o streamer do Yahoo e o robô. Os negócios entram na MESMA fila do streamer (`inject`), então o
// limite de redesenhos não muda e vale o negócio mais novo de qualquer fonte (tickPatch nunca volta no tempo).
import { streamable } from "./yahoo-stream.js";

export const WB_BASE = "https://quotes-gw.webullfintech.com/api";
export const WB_CFG = { everyMs: 1_000, maxSyms: 40, failPause: 60_000, maxFails: 5 };

/** Ativo que a Webull lista com o mesmo ticker (ações/ETFs dos EUA sem classe com hífen). */
export const wbAble = (s) => streamable(s) && !s.includes("-");

const SES = { T: 1, F: 0, A: 2 }; // pregão, pré, pós (outros: fechado / leilão = ignora)

/** Linha da Webull → negócio no formato do streamer { id, price, time(ms), mh } ou null (puro). */
export function wbTick(row) {
  if (!row?.symbol) return null;
  const mh = SES[row.status];
  if (mh == null) return null;
  const price = Number(mh === 1 ? row.close : row.pPrice);
  const time = Date.parse(row.tradeTime ?? "");
  if (!(price > 0) || !Number.isFinite(time)) return null;
  return { id: row.symbol, price, time, mh };
}

/** Resposta da busca → tickerId do ticker exato (puro). */
export function wbIdOf(sym, res) {
  const hit = (res?.data ?? []).find((x) => x?.symbol === sym && x?.regionCode === "US");
  return hit?.tickerId ?? null;
}

const ID_KEY = "pendulo.wbIds"; // só no aparelho
function loadIds() {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(ID_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

/**
 * Consulta a Webull a cada `everyMs` enquanto `wanted()`; manda os negócios a `inject(ticks)`.
 * Falhas seguidas pausam `failPause`. Devolve { stop, stats }.
 */
export function startWebullPoll({
  syms,
  wanted,
  inject,
  cfg = WB_CFG,
  fetchFn = globalThis.fetch,
}) {
  const stats = { polls: 0, ticks: 0, fails: 0, lastAt: 0, lag: [] };
  if (typeof fetchFn !== "function") return { stop() {}, stats };
  const ids = loadIds();
  const seen = {}; // sym -> hora do último negócio repassado
  let stopped = false;
  let timer = null;
  let fails = 0;
  let pauseUntil = 0;
  let busy = false;

  const getJSON = async (url) => {
    const r = await fetchFn(url); // sem opções: "no-store" vira consulta prévia (CORS) que a Webull recusa
    if (!r.ok) throw new Error(`webull ${r.status}`);
    return r.json();
  };
  async function resolve(list) {
    for (const s of list.filter((x) => !(x in ids)).slice(0, 3)) {
      try {
        const res = await getJSON(`${WB_BASE}/search/pc/tickers?keyword=${encodeURIComponent(s)}&pageIndex=1&pageSize=5`); // prettier-ignore
        ids[s] = wbIdOf(s, res) ?? 0; // 0 = a Webull não tem: não busca de novo
      } catch {
        return; // tenta na próxima rodada
      }
    }
    try {
      globalThis.localStorage?.setItem(ID_KEY, JSON.stringify(ids));
    } catch {
      // armazenamento cheio: segue só na memória
    }
  }
  async function poll() {
    const now = Date.now();
    if (busy || !wanted() || now < pauseUntil) return;
    const list = [...new Set((syms() ?? []).filter(wbAble))].slice(0, cfg.maxSyms);
    if (!list.length) return;
    busy = true;
    try {
      await resolve(list);
      const want = list.map((s) => ids[s]).filter((x) => x > 0);
      if (!want.length) return;
      const rows = await getJSON(`${WB_BASE}/bgw/quote/realtime?ids=${want.join(",")}&includeSecu=1&delay=0&more=1`); // prettier-ignore
      stats.polls++;
      fails = 0;
      const at = Date.now();
      const ticks = [];
      for (const row of Array.isArray(rows) ? rows : []) {
        const tk = wbTick(row);
        if (!tk || !(tk.time > (seen[tk.id] ?? 0))) continue;
        seen[tk.id] = tk.time;
        ticks.push(tk);
        stats.lag.push((at - tk.time) / 1000);
      }
      if (stats.lag.length > 200) stats.lag.splice(0, stats.lag.length - 200);
      if (ticks.length) {
        stats.ticks += ticks.length;
        stats.lastAt = at;
        inject(ticks);
      }
    } catch {
      stats.fails++;
      if (++fails >= cfg.maxFails) {
        pauseUntil = Date.now() + cfg.failPause;
        fails = 0;
      }
    } finally {
      busy = false;
    }
  }
  const loop = async () => {
    if (stopped) return;
    await poll();
    if (!stopped) timer = setTimeout(loop, cfg.everyMs);
  };
  timer = setTimeout(loop, 0);
  return {
    stats,
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
