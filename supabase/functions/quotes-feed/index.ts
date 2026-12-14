// Supabase Edge Function "quotes-feed": cotações em tempo real empurradas para o app (Realtime Broadcast).
// v2 (docs/PLANO-OTIMIZACAO.md, Fase 1). Versão anterior em index.v1.ts (voltar atrás = renomear e reimplantar).
// O pg_cron (job `pendulo-quotes-feed`) chama a função a cada 15 s, SÓ se algum aparelho avisou presença nos
// últimos 10 min (pendulo_demand, gravada pelo app via pendulo_touch). A cada chamada:
// - camada QUENTE (toda rodada): referências + ativos que os aparelhos têm na tela, até 1 consulta ao Yahoo;
// - camada MORNA (a cada 60 s): o resto do universo + carteiras, só dos mercados abertos agora;
// - mercado fechado não é buscado (regra única de sessão em assets/sessions.js, com feriados);
// - 1ª rodada da instância: busca tudo e manda o pacote completo.
// O canal leva só o que mudou (assets/feed-delta.js): completo a cada 5 min, `seq` crescente, pulso de 60 s.
// A foto completa vai para `pendulo_quotes` no máximo 1 vez por minuto, com os contadores do dia (`stats`).
// A busca roda AQUI, direto no Yahoo (→ spark → Nasdaq), com o mesmo código do app: quotes.bundle.js é o
// api/quotes.js (+ sessions/feed-tiers/feed-delta) empacotado por `npm run build:feed`.
// O pacote vem do SITE (arquivo estático, sem CPU da Vercel), uma vez por instância, como na função `push`:
// mudou api/quotes.js? `npm run build:feed` + publicar o main basta (sem reimplantar). Falhou: a chamada dá
// erro e a próxima (15 s) tenta de novo. Voltar atrás: versão com import local em git (cb9eb05).
const BUNDLE_URL =
  "https://etf-portfolio-ten.vercel.app/supabase/functions/quotes-feed/quotes.bundle.js";
const r0 = await fetch(BUNDLE_URL, { signal: AbortSignal.timeout(15000) });
if (!r0.ok) throw new Error(`quotes.bundle.js HTTP ${r0.status}`);
const B = await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(await r0.text())}`);
if (typeof B.fetchAll !== "function") throw new Error("quotes.bundle.js sem fetchAll");
const {
  addStats,
  feedSession,
  fetchAll,
  hotList,
  newMem,
  nyClock,
  pickTier,
  planPacket,
  SNAP_EVERY,
  SYMBOL_RE,
  SYMBOLS,
  yahooCalls,
  ZERO_STATS,
} = B;

const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const URL_ = Deno.env.get("SUPABASE_URL")!;
// ?force (teste manual) só com o cabeçalho x-feed-secret igual a este segredo (sem segredo = force desligado)
const FORCE_SECRET = Deno.env.get("FEED_SECRET") ?? "";
const TOPIC = "pendulo-quotes";
const MAX_EXTRA = 60; // mesmo limite do /api/quotes
const EXTRAS_TTL = 5 * 60_000;
const DEMAND_WINDOW = 10 * 60_000;
const UNIVERSE = new Set<string>(SYMBOLS);
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// Memória da instância (some quando ela esfria: a próxima rodada busca tudo e manda o pacote completo).
let mem = newMem();
let full: Record<string, unknown> = {}; // última cotação completa (com 52 semanas etc.) de cada ativo
let lastWarmAt = 0;
let snapAt = 0;
let extrasCache = { at: 0, list: [] as string[] };
let pending = { ...ZERO_STATS };
let hasStats = true;

async function rest(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, {
    method: init.method ?? "GET",
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (!r.ok)
    throw new Error(`${path.split("?")[0]}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  const txt = r.status === 204 ? "" : await r.text();
  return txt ? JSON.parse(txt) : null;
}

/** Tickers das carteiras da nuvem fora do universo; lidos no máximo a cada 5 min (memória). */
async function extras(now: number) {
  if (now - extrasCache.at < EXTRAS_TTL) return extrasCache.list;
  const rows = await rest("pendulo_portfolio?select=holdings");
  const count = new Map<string, number>();
  for (const r of rows ?? [])
    for (const h of r.holdings ?? []) {
      const s = String(h?.sym ?? "")
        .toUpperCase()
        .trim();
      if (SYMBOL_RE.test(s.replace(/^\^/, "")) && !UNIVERSE.has(s))
        count.set(s, (count.get(s) ?? 0) + 1);
    }
  // mais carteiras primeiro, para o corte de 60 não deixar de fora o que mais gente usa
  const list = [...count]
    .sort((a, b) => b[1] - a[1])
    .map(([s]) => s)
    .slice(0, MAX_EXTRA);
  extrasCache = { at: now, list };
  return list;
}

/** Ativos pedidos pelos aparelhos com presença recente (o mais recente primeiro). Falha = só referências. */
async function demand(now: number): Promise<string[][]> {
  try {
    const since = encodeURIComponent(new Date(now - DEMAND_WINDOW).toISOString());
    const rows = await rest(`pendulo_demand?select=syms&at=gt.${since}&order=at.desc&limit=50`);
    return (rows ?? []).map((r: { syms?: string[] }) => r.syms ?? []);
  } catch {
    return [];
  }
}

async function broadcast(payload: unknown) {
  const body = JSON.stringify({
    messages: [{ topic: TOPIC, event: "quotes", payload, private: false }],
  });
  const r = await fetch(`${URL_}/realtime/v1/api/broadcast`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body,
  });
  if (!r.ok) throw new Error(`broadcast HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  return body.length;
}

// Rodadas por chamada (14/12/2026, medição da latência: o pg_cron chama a cada 15 s, mas com horários tortos uma de
// cada 4 chamadas caía na trava e o intervalo real era de 22 s, p90 32 s). Agora cada chamada faz ROUNDS rodadas a
// cada ROUND_GAP (camada quente a cada 5 s; a morna segue a cada 60 s), com o mesmo número de chamadas da função.
const ROUNDS = Math.max(1, Number(Deno.env.get("FEED_ROUNDS") ?? 5) || 5); // teste roda com 1
const ROUND_GAP = Number(Deno.env.get("FEED_GAP_MS") ?? 5_000) || 5_000; // teste usa um intervalo curto
// trava de 9 s: o pg_cron chega em rajadas tortas (medido: 12, 16, 29 s entre chamadas); quem chega depois de 9 s
// assume e a chamada anterior para na próxima rodada (lê claimed_at antes de cada rodada extra)
const CLAIM_GAP = 9_000;
// rodadas em 0, 5, 10, 17 e 22 s: a chamada seguinte do cron (~15 s) assume ANTES da rodada de 17 s (sem duas
// buscas no mesmo instante, visto no QA de 14/12); cron atrasado (até 29 s medido) = a chamada antiga cobre o vão
const offsetOf = (k: number) => k * ROUND_GAP + (k * ROUND_GAP >= 15_000 ? 2_000 : 0);
const CALL_BUDGET = 27_000; // pg_net espera 30 s pela resposta: a última busca precisa caber
let instRounds = 0; // rodadas desta instância (0 = acabou de nascer: começa pela camada quente)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Last = { claimed_at: string; stats?: Record<string, unknown> } | null;

async function run(force: boolean) {
  const t0 = Date.now();
  const first: { skipped?: boolean; last?: Last; result?: Record<string, unknown> } = await claim(
    force,
    t0,
  );
  if (first.skipped) return first;
  const out: Record<string, unknown>[] = [first.result ?? {}];
  for (let k = 1; k < ROUNDS; k++) {
    const left = t0 + offsetOf(k) - Date.now();
    if (left < ROUND_GAP / 5) break; // rodada anterior lenta: não invade a próxima chamada
    await wait(left);
    if (await newerClaim(t0)) break; // outra chamada assumiu: ela segue com as rodadas
    const s = feedSession(Date.now());
    if (s === null && !force) break;
    try {
      out.push(await round(s, first.last ?? null, t0 + CALL_BUDGET));
    } catch (e) {
      out.push({ error: String((e as Error)?.message ?? e) });
    }
  }
  if (bg) await bg; // completa em segundo plano termina antes da resposta (prazo até t0 + 27 s)
  return {
    ...out[0],
    rounds: out.length,
    each: out.map((r) => r?.tier ?? r?.error ?? r?.idle ?? null),
    bg: !!bg,
  };
}

/** Outra chamada marcou claimed_at depois de `t0`? (falha de leitura = não: segue rodando) */
async function newerClaim(t0: number) {
  try {
    const r = (await rest("pendulo_quotes?id=eq.1&select=claimed_at"))?.[0];
    return !!r && new Date(r.claimed_at).getTime() > t0;
  } catch {
    return false;
  }
}

async function claim(force: boolean, now: number) {
  const s = feedSession(now);
  // coluna `stats` vem do SQL da Fase 1; sem ela (SQL ainda não aplicado) a função segue sem contadores
  let last: { claimed_at: string; stats?: Record<string, unknown> } | null = null;
  try {
    last = (await rest("pendulo_quotes?id=eq.1&select=claimed_at,stats"))?.[0] ?? null;
  } catch {
    hasStats = false;
    last = (await rest("pendulo_quotes?id=eq.1&select=claimed_at"))?.[0] ?? null;
  }
  // idade contada do INÍCIO da última busca (claimed_at): o cron a cada 15 s sempre passa da trava de 10 s
  const age = last ? now - new Date(last.claimed_at).getTime() : Infinity;
  if (age < CLAIM_GAP || (!force && s === null)) return { skipped: true, session: s, age };
  // trava atômica: duas chamadas sobrepostas (a busca leva até 25 s, o cron dispara a cada 15 s) não
  // buscam juntas; só segue quem conseguir marcar claimed_at
  const won = await rest(
    `pendulo_quotes?id=eq.1&claimed_at=lt.${encodeURIComponent(new Date(now - CLAIM_GAP).toISOString())}`,
    {
      method: "PATCH",
      body: { claimed_at: new Date(now).toISOString() },
      prefer: "return=representation",
    },
  );
  if (!won?.length) return { skipped: true, session: s, busy: true };
  return { skipped: false, last, result: await round(s, last, now + CALL_BUDGET) };
}

async function round(s: string | null, last: Last, until = Date.now() + 22_000) {
  const now = Date.now();
  const [ex, dem] = await Promise.all([extras(now), demand(now)]);
  const hot = hotList(dem, now);
  const coldHot = instRounds === 0 && ROUNDS > 1; // só vale com a rodada completa logo atrás, 5 s depois
  instRounds++;
  let pick = pickTier({ now, universe: SYMBOLS, extra: ex, hot, lastWarmAt, session: s, coldHot }); // prettier-ignore
  if (!pick.tier) return { skipped: true, session: s, idle: true };
  // rodada completa/morna (~375 ativos, 8–14 s) em SEGUNDO PLANO (pregão de 14/12: vãos de até 15,6 s entre
  // pacotes porque ela segurava as rodadas quentes); esta rodada e as seguintes fazem só a quente
  if (pick.tier !== "hot" && s !== "night" && ROUNDS > 1) {
    const hp = pickTier({ now, universe: SYMBOLS, extra: ex, hot, lastWarmAt: now, session: s });
    if (hp.tier === "hot") {
      if (!bg) {
        const big = pick;
        bg = fetchRound(big, s, last, now, until, hot.length, ex.length)
          .catch(() => null)
          .finally(() => (bg = null));
      }
      pick = hp;
    }
  }
  return await fetchRound(pick, s, last, now, until, hot.length, ex.length);
}

let bg: Promise<unknown> | null = null; // rodada completa/morna em andamento (a chamada espera por ela no fim)

async function fetchRound(
  pick: { tier: string; syms: string[]; extra: string[] },
  s: string | null,
  last: Last,
  now: number,
  until: number,
  nHot: number,
  nExtra: number,
) {
  // mesmo prazo do /api/quotes (22 s): responde com o que já tem antes do teto do pg_net (30 s)
  const data = await fetchAll(pick.syms, pick.extra, { deadline: Math.min(Date.now() + 22_000, until) }); // prettier-ignore
  if (!(data?.count > 0))
    throw new Error(`Yahoo: sem cotações (${data?.errors?.join(" | ") ?? "?"})`);
  if (pick.tier !== "hot") lastWarmAt = now;
  data.version = "supabase";
  data.feed = { session: s, at: new Date().toISOString(), tier: pick.tier };
  full = { ...full, ...data.quotes };

  const plan = planPacket(mem, data, now);
  mem = plan.mem;
  const bytes = plan.packet ? await broadcast(plan.packet) : 0;
  const calls =
    (data.calls?.quote ?? yahooCalls([...pick.syms, ...pick.extra])) +
    (data.calls?.spark ?? 0) +
    (data.calls?.nasdaq ?? 0);
  pending = {
    runs: pending.runs + 1,
    yahoo_calls: pending.yahoo_calls + calls,
    packets: pending.packets + (plan.packet ? 1 : 0),
    bytes_sent: pending.bytes_sent + bytes,
    symbols_sent: pending.symbols_sent + (plan.packet?.count ?? 0),
  };

  // foto completa + contadores: no máximo 1 gravação por minuto (antes: a cada 15 s)
  let saved = false;
  // só depois da 1ª rodada completa da instância (a quente sozinha gravaria uma foto com ~60 ativos)
  if (lastWarmAt && now - snapAt >= SNAP_EVERY - 5_000) {
    const quotes = full;
    const snap = {
      ...data,
      quotes,
      count: Object.keys(quotes).length,
      total: Math.max(SYMBOLS.length, Object.keys(quotes).length),
      missing: [],
      feed: { ...data.feed, seq: mem.seq, kind: "full" },
    };
    await rest("pendulo_quotes?id=eq.1", {
      method: "PATCH",
      prefer: "return=minimal",
      body: {
        data: snap,
        market_state: snap.market_state ?? (quotes.SPY as { ms?: string })?.ms ?? null,
        at: data.feed.at,
        ...(hasStats ? { stats: addStats(last?.stats, pending, nyClock(now).date) } : {}),
      },
    });
    pending = { ...ZERO_STATS };
    snapAt = now;
    saved = true;
  }
  return {
    sent: !!plan.packet,
    session: s,
    tier: pick.tier,
    kind: plan.packet?.feed?.kind ?? null,
    seq: mem.seq,
    count: plan.packet?.count ?? 0,
    fetched: data.count,
    yahoo_calls: calls,
    bytes_sent: bytes,
    hot: nHot,
    extra: nExtra,
    saved,
  };
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const force =
      url.searchParams.has("force") &&
      !!FORCE_SECRET &&
      req.headers.get("x-feed-secret") === FORCE_SECRET;
    return json({ ok: true, ...(await run(force)) });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
