// Vercel Function: decide QUAIS avisos push cada usuário deve receber (regime, níveis, sinais e notícias da carteira).
// POST { users: [{ id, holdings, prefs, sent: [chaves já enviadas], broker? }] } -> { alerts: { id: [aviso...] } }
// Só cálculo, sem banco e sem segredo. Quem lê o banco e envia é a Edge Function do Supabase (supabase/functions/push),
// que desde 22/11/2026 roda `computeAlerts` empacotado (push.bundle.js) em vez de chamar esta rota; ela fica para
// teste manual e reserva.
import { fetchNews } from "./news.js";
import { mergeItems } from "../assets/news.js";
import { alertsFor } from "../scripts/lib/push-alerts.mjs";
import { deadlineIn } from "./_http.js";
import { ruleStats } from "../assets/signals.js";
import { nyDate } from "../assets/live.js";
import { analyzeTicker } from "../assets/integrated.js";
import { fetchEco, lastDays } from "./_eco.js";
import { dedupeBR, normalizeNasdaqEco, normalizeNasdaqEcoBR } from "../assets/macro-alerts.js";
import { usSession } from "../assets/refresh.js";
import { PRE, nyClock, sessionInfo } from "../assets/sessions.js";
import { REGIME_SYMS, regimePair } from "../assets/regime-history.js";
import { mktRegimeAlerts } from "../assets/mkt-regime-alerts.js";
import { regimePub } from "../assets/regime-pub.js";
import { regimeReversal, reversalAlerts } from "../assets/regime-reversal.js";
import { topicTitle } from "../assets/notif-topics.js";
import { quietNow } from "../assets/weekend.js";
import { btgLoginAlerts } from "../assets/btg-login.js";
import { allocAlerts } from "../assets/alloc-alerts.js";
import { rsiPushAlerts, rsiPushSyms } from "../assets/rsi-push.js";
import { ixPushAlerts } from "../assets/ix-push.js";
import { ESC_CFG, escPushAlerts, escSyms } from "../assets/escadinha.js";
import { watchLists } from "../assets/watchlist.js";

/** Login do conector BTG (caiu / expira em 20 min): `u.broker` = linha de pendulo_broker que a Edge Function manda. */
const btgFor = (u) => btgLoginAlerts(u.broker, u.prefs ?? {}, new Set(u.sent ?? []));

/** Aviso do regime do mercado ligado nas preferências: troca de faixa (mktregime) ou radar de virada (reversal). */
export const mktOn = (a, prefs) => (a.topic === "rev" ? prefs.reversal !== false : prefs.mktregime !== false); // prettier-ignore

/** Só os avisos do regime do mercado de um usuário (chamada leve), com as mesmas regras de alertsFor. */
/** 🔕 pausado (16/12/2026): vale a escolha da inscrição do aparelho OU a das prefs na nuvem (qualquer aparelho). */
export const mutedUser = (u) => u?.prefs?.muteAll === true || u?.cp?.muteAll === true;
/** Corte final: usuário com 🔕 não recebe NENHUM push, venha de qualquer rodada. */
export function dropMuted(users, alerts) {
  for (const u of users ?? []) if (mutedUser(u) && alerts?.[u.id]) alerts[u.id] = [];
  return alerts;
}

export function mktFor(mkt, prefs, sent, nowSec = Date.now() / 1000) {
  if (quietNow(prefs, nowSec)) return [];
  return mkt
    .filter((a) => mktOn(a, prefs) && !sent.has(a.key))
    .map((a) => ({ ...a, title: topicTitle(a.topic ?? "mkt", a.title) }));
}

/** Avisos do regime do mercado (os mesmos para todos): nota agora × 60 min atrás pelas barras de 5 min. */
export async function marketRegimeAlerts(get, flow, nowSec = Date.now() / 1000) {
  if (!flow?.close) return { alerts: [], pair: null };
  const list = [...REGIME_SYMS].sort().map(encodeURIComponent).join(",");
  const [bars, q] = await Promise.all([
    get(`api/intraday?symbols=${list}&win=short`),
    get(`api/quotes?only=1&extra=${list}`),
  ]);
  const daily = { dates: flow.dates, close: flow.close };
  const pair = regimePair({ daily, series: bars?.series, quotes: q?.quotes, nowSec });
  // radar de virada (trilha de 3 h a cada 5 min, mesma conta): vem primeiro, é o aviso mais urgente
  let rev = [];
  try {
    const r = regimeReversal({ daily, series: bars?.series, quotes: q?.quotes, nowSec });
    rev = reversalAlerts(r, { nowSec }).map((a) => ({ ...a, topic: "rev" }));
  } catch {
    rev = [];
  }
  return { alerts: [...rev, ...(pair ? mktRegimeAlerts(pair.now, pair.past, { nowSec, trail: pair.trail }) : [])], pair }; // prettier-ignore
}

/** Agenda da Nasdaq de um dia: indicadores de fora + Brasil (só os de impacto alto/médio, sem o dia repetido). */
export const ecoAll = (rows, d) => [
  ...normalizeNasdaqEco(rows, d),
  ...normalizeNasdaqEcoBR(rows, d).filter((e) => e.impact === "high" || e.impact === "medium"),
];
/** A Nasdaq repete eventos do Brasil em dois dias seguidos: fica um só (senão o aviso sairia duas vezes). */
export const dedupeEco = (eco) => [...eco.filter((e) => e.cc !== "BRL"), ...dedupeBR(eco.filter((e) => e.cc === "BRL"))]; // prettier-ignore

/** Histórico de 2 anos + preço ao vivo (substitui ou acrescenta o pregão de hoje) para cada ativo. */
export function withLive(series, quotes) {
  const out = {};
  for (const [sym, h] of Object.entries(series ?? {})) {
    if (!h?.close?.length) continue;
    const close = [...h.close];
    const dates = [...h.dates];
    const q = quotes?.[sym];
    if (q?.p > 0 && q.t) {
      const d = nyDate(q.t);
      if (d === dates.at(-1)) close[close.length - 1] = q.p;
      else if (d > dates.at(-1)) {
        close.push(q.p);
        dates.push(d);
      }
    }
    out[sym] = { dates, close };
  }
  return out;
}

/**
 * Calcula os avisos de cada usuário. `get(caminho)` devolve o JSON de `api/...` ou `data/...` (ou null): na Vercel
 * é HTTP no próprio app; na Edge Function do Supabase é a chamada direta às mesmas funções (sem passar pela Vercel).
 */
/** Carteira › Alocação com o app fechado: stop cruzado, emergência, sem proteção, abaixo de S3, sem stop às 20h. */
function allocFor(u, quotes) {
  if (!u.alloc) return [];
  const held = Object.fromEntries((u.holdings ?? []).map((h) => [h.sym, +h.qty]));
  const sent = new Set(u.sent ?? []);
  const now = Date.now();
  return allocAlerts({ states: u.alloc, held, quotes, now, regular: usSession() === "open", today: nyDate(now / 1000) }) // prettier-ignore
    .filter((a) => !sent.has(a.key));
}

/**
 * Avisos do IFR com o app fechado (11/12/2026): barras de 5 min com pré/pós (win=rsix) dos ativos que cada usuário
 * acompanha ou avisa por lista (prefs da nuvem `u.cp`); mesma conta do trackRsi do app. Fora do pré/pregão/pós: nada.
 */
/** Algum lote traz a barra de 5 min que começa em `t0` (segundos)? */
export const hasBarAt = (bars, t0) =>
  bars.some((b) => Object.values(b?.series ?? {}).some((s) => s?.t?.includes(t0)));

const lotsOf = (a) => {
  const out = [];
  for (let i = 0; i < a.length; i += 40) out.push(a.slice(i, i + 40));
  return out;
};
const encL = (l) => encodeURIComponent(l.join(","));
const heldOf = (u) =>
  (u.holdings ?? []).map((h) => String(h.sym).toUpperCase()).filter((s) => !s.includes("."));

/** Versão da rodada própria da escadinha no pacote: a função push só a usa se o pacote do site a tiver. */
export const ESC_ROUND = 2;

/**
 * Escadinha com o app fechado (v2, 15/12/2026): carteira + listas da Watchlist, barras de 1 min (win=m1, as MESMAS do
 * app) + QQQ. Rodada PRÓPRIA da função push (sem esperar o resto dos avisos): `st` guarda as barras entre as passadas
 * do mesmo minuto (segundos 5/20/35/50); a 1ª busca todos, as seguintes só quem ainda não tem a barra que acabou de
 * fechar e negociou dela em diante (hora do último negócio na cotação) ou no minuto anterior, furando o cache. Devolve { idDoUsuário: avisos } e grava em st.missing quantos ainda faltam.
 */
export async function escAlertsAll(users, get, nowS = Date.now() / 1000, st = {}) {
  if (usSession() === "closed") return {};
  const wantEsc = new Map(users.map((u) => [u.id, u.cp ? escSyms(u.cp, heldOf(u), watchLists(u.cp)) : []])); // prettier-ignore
  const esyms = [...new Set([...wantEsc.values()].flat())].slice(0, 119);
  if (!esyms.length) return {};
  if (!esyms.includes(ESC_CFG.mkt)) esyms.push(ESC_CFG.mkt);
  const t0 = Math.floor(nowS / 60) * 60 - 60; // início da barra de 1 min que acabou de fechar
  if (st.t0 !== t0) Object.assign(st, { t0, series: {}, n: 0 });
  const has = (s, t) => !!st.series[s]?.t?.includes(t);
  // cotação primeiro (cache de 15 s): a hora do último negócio diz quem negociou no minuto que fechou
  const q = await get(`api/quotes?only=1&extra=${encL(esyms)}`);
  const lastTrade = (s) => {
    const x = q?.quotes?.[s];
    const sec = (v) => (v > 1e11 ? v / 1000 : v);
    return Math.max(sec(+x?.t || 0), sec(+x?.xt || 0));
  };
  // falta a barra t0 de quem negociou nela (ou no minuto anterior): ativo parado não tem barra nova para esperar
  const late = (s) => {
    if (has(s, t0)) return false;
    const lt = lastTrade(s);
    return lt >= t0 || has(s, t0 - 60) || s === ESC_CFG.mkt; // negociou da barra em diante
  };
  const ask = st.n === 0 ? esyms : esyms.filter(late);
  if (ask.length) {
    const tag = st.n ? `&r=${st.n}` : "";
    const got = await Promise.all(
      lotsOf(ask).map((l) => get(`api/intraday?symbols=${encL(l)}&win=m1${tag}`)),
    );
    for (const b of got) {
      const at = Date.parse(b?.fetched_at ?? "") / 1000;
      for (const [s, x] of Object.entries(b?.series ?? {}))
        if (x?.t?.length) {
          if (Number.isFinite(at)) x.at = at; // corte das barras fechadas pela hora da busca (escTrack)
          st.series[s] = x;
        }
    }
  }
  st.n++;
  st.missing = esyms.filter(late).length;
  const nowE = Math.max(nowS, Date.now() / 1000);
  const regular = usSession() === "open";
  const out = {};
  for (const u of users) {
    if (!wantEsc.get(u.id)?.length || quietNow(u.prefs ?? {}, nowE)) continue;
    try {
      out[u.id] = escPushAlerts({ prefs: u.cp, held: heldOf(u), lists: watchLists(u.cp), series1: st.series, quotes: q?.quotes ?? {}, nowS: nowE, regular, sent: new Set(u.sent ?? []) }); // prettier-ignore
    } catch {
      /* sem escadinha para este usuário */
    }
  }
  return out;
}

/** opts.noEsc: a escadinha saiu na rodada própria (escAlertsAll) da função push. */
export async function rsiAlertsAll(users, get, nowS = Date.now() / 1000, opts = {}) {
  const ses = usSession();
  if (ses === "closed") return {};
  const want = new Map(users.map((u) => [u.id, u.cp ? rsiPushSyms(u.cp, heldOf(u)).filter((s) => !s.includes(".")) : []])); // prettier-ignore
  const syms = [...new Set([...want.values()].flat())].slice(0, 120);
  // escadinha junto (rota da Vercel / chamada sem rodada própria): busca no segundo 18, com a barra de 1 min de todos
  const sec1 = Math.floor(nowS) % 60;
  const escP = opts.noEsc
    ? Promise.resolve({})
    : (async () => {
        if (sec1 < 18) await new Promise((r) => setTimeout(r, (18 - sec1) * 1000));
        return escAlertsAll(users, get, Math.max(nowS, Date.now() / 1000));
      })().catch(() => ({}));
  if (!syms.length) return escP;
  // o cron roda no segundo :00 e a barra de 5 min fecha no mesmo instante: espera ~20 s para o Yahoo publicar
  // a barra recém-fechada (senão o aviso só sairia no minuto seguinte). Só espera parada, sem CPU.
  const sec = Math.floor(nowS) % 300;
  const qP = get(`api/quotes?only=1&extra=${encL(syms)}`);
  if (sec < 20) await new Promise((r) => setTimeout(r, (20 - sec) * 1000));
  const lots = lotsOf(syms);
  const fetchBars = (tag = "") =>
    Promise.all(lots.map((l) => get(`api/intraday?symbols=${encL(l)}&win=rsix${tag}`)));
  let bars = await fetchBars();
  // barra recém-fechada ainda não publicada (nenhum ativo tem a barra que fechou na virada): busca de novo
  // 15 s depois, furando o cache, em vez de deixar o aviso para o minuto seguinte
  if (sec < 20 && !hasBarAt(bars, Math.floor(nowS / 300) * 300 - 300)) {
    await new Promise((r) => setTimeout(r, 15e3));
    bars = await fetchBars("&r=1");
  }
  const [q, esc] = await Promise.all([qP, escP]);
  if (sec < 20) nowS = Math.max(nowS, Date.now() / 1000);
  const series = Object.assign({}, ...bars.map((b) => b?.series ?? {}));
  const out = {};
  for (const u of users) {
    out[u.id] = [...(esc[u.id] ?? [])];
    if (!want.get(u.id)?.length || quietNow(u.prefs ?? {}, nowS)) continue;
    try {
      out[u.id].push(...rsiPushAlerts({ prefs: u.cp, held: heldOf(u), series, quotes: q?.quotes ?? {}, nowS, regular: ses === "open", sent: new Set(u.sent ?? []) })); // prettier-ignore
    } catch {
      /* IFR falhou: segue com a escadinha */
    }
  }
  return out;
}

/**
 * Motor Intraday V1 com o app fechado (14/12/2026): barras de 1 min do pregão de hoje (win=ix) dos ativos do universo
 * do IFR (acompanhados + listas com 🔔); replay pelo motor a cada minuto. No pré, no pregão e no pós (15/12/2026; cada
 * trecho é uma instância própria) e até 6 min depois do pós (encerramento no registro). Devolve avisos e
 * o registro (pendulo_ix_log / pendulo_ix_cov) por usuário.
 */
/**
 * Janela do motor intraday: dia de pregão, das 4:00 até 6 min depois do fim do pós (horário de NY). Depois das 20h a
 * função roda a cada 10 min: a rodada das 20:00 (que espera até o segundo 20) pega a última vela do pós e o encerramento.
 */
export function ixWindow(ms = Date.now()) {
  const { date, min } = nyClock(ms);
  const info = sessionInfo(date);
  return info.open && min >= PRE && min < info.postEnd + 6;
}

export async function ixAlertsAll(users, get, nowS = Date.now() / 1000) {
  if (!ixWindow(nowS * 1000)) return {};
  const held = (u) =>
    (u.holdings ?? []).map((h) => String(h.sym).toUpperCase()).filter((s) => !s.includes("."));
  const want = new Map(users.map((u) => [u.id, (u.cp ? rsiPushSyms(u.cp, held(u)) : held(u)).filter((s) => !s.includes("."))])); // prettier-ignore
  const syms = [...new Set([...want.values()].flat())].slice(0, 120);
  if (!syms.length) return {};
  // o cron roda no segundo :00, quando o candle de 1 min acaba de fechar: espera ~20 s para o Yahoo publicá-lo
  const sec = Math.floor(nowS) % 60;
  if (sec < 20) await new Promise((r) => setTimeout(r, (20 - sec) * 1000));
  nowS = Math.max(nowS, Date.now() / 1000);
  const lots = [];
  for (let i = 0; i < syms.length; i += 40) lots.push(syms.slice(i, i + 40));
  const enc = (l) => encodeURIComponent(l.join(","));
  const [q, ...bars] = await Promise.all([
    get(`api/quotes?only=1&extra=${enc(syms)}`),
    ...lots.map((l) => get(`api/intraday?symbols=${enc(l)}&win=ix`)),
  ]);
  const series = Object.assign({}, ...bars.map((b) => b?.series ?? {}));
  const out = {};
  for (const u of users) {
    const ss = want.get(u.id) ?? [];
    if (!ss.length) continue;
    const r = ixPushAlerts({ syms: ss, holdings: u.holdings ?? [], alloc: u.alloc ?? {}, series, quotes: q?.quotes ?? {}, nowS, sent: new Set(u.sent ?? []), prefs: u.cp ?? {} }); // prettier-ignore
    if (quietNow(u.prefs ?? {}, nowS)) r.alerts = [];
    out[u.id] = r;
  }
  return out;
}

export async function computeAlerts(body, get) {
  const r = await computeAlerts0(body, get);
  if (r?.alerts) dropMuted(body?.users ?? [], r.alerts);
  return r;
}

async function computeAlerts0(body, get) {
  const users = (body.users ?? []).slice(0, 50);
  // only = "esc": rodada própria da escadinha (função push, segundos 5/20/35 de cada minuto); escState = barras
  // guardadas entre as passadas do mesmo minuto
  if (body.only === "esc") {
    const st = body.escState ?? {};
    const alerts = await escAlertsAll(users, get, Date.now() / 1000, st);
    return { alerts, escMissing: st.missing ?? null };
  }
  // only = "mkt" (chamada leve da madrugada, a cada minuto): só o regime do mercado
  if (body.only === "mkt") {
    const flow = await get("data/flow.json");
    const { alerts: mkt, pair } = await marketRegimeAlerts(get, flow);
    const alerts = {};
    for (const u of users)
      alerts[u.id] = [...btgFor(u), ...mktFor(mkt, u.prefs ?? {}, new Set(u.sent ?? []))];
    // pub: nota pública para o widget do iPhone (a função push grava em Storage; só dado de mercado)
    const pub = regimePub(pair, { ses: usSession() });
    return { alerts, mkt: mkt.length, score: pair?.now?.score ?? null, pub };
  }
  // ativos de todas as carteiras (sem repetir): histórico de 2 anos + cotação ao vivo, em lotes
  const syms = [...new Set(users.flatMap((u) => (u.holdings ?? []).map((h) => h.sym)))].slice(
    0,
    120,
  );
  const lots = [];
  for (let i = 0; i < syms.length; i += 40) lots.push(syms.slice(i, i + 40));
  const enc = (l) => encodeURIComponent(l.join(","));
  // candidatos a liderança: a mesma varredura do app (cache de 2 min); só com algo negociando. noLeaders: a 1ª
  // chamada de uma instância nova do Supabase pula a varredura (ainda sem cache; não passa do limite de 2 s de CPU)
  const leadersP =
    !body.noLeaders && usSession() !== "closed"
      ? get("api/intraday?leaders=1")
      : Promise.resolve(null);
  const [flow, cron, live, ref, quotes, scanJ, ecoRaw, ...hist] = await Promise.all([
    get("data/flow.json"),
    get("data/news.json"),
    fetchNews([], deadlineIn(15000)).catch(() => null),
    get("data/prices.json"),
    syms.length ? get(`api/quotes?extra=${enc(syms.slice(0, 60))}`) : null,
    get("data/market-scan.json"),
    fetchEco(lastDays(2), { deadline: deadlineIn(12000), normalize: ecoAll }).catch(() => []),
    ...lots.map((l) => get(`api/history?range=2y&symbols=${enc(l)}`)),
  ]);
  const eco = dedupeEco(ecoRaw);
  // análise integrada (técnico + fundamentos) para os avisos de nível: lotes de 15, cache de 1 h na borda
  const aLots = [];
  for (let i = 0; i < Math.min(syms.length, 60); i += 15) aLots.push(syms.slice(i, i + 15));
  const analyzed = await Promise.all(aLots.map((l) => get(`api/analyze?symbols=${enc(l)}`)));
  const analyses = {};
  for (const j of analyzed)
    for (const [s, item] of Object.entries(j?.items ?? {})) analyses[s] = analyzeTicker(s, item);
  const series = withLive(Object.assign({}, ...hist.map((h) => h?.series ?? {})), quotes?.quotes);
  const global = ref?.series ? ruleStats(Object.values(ref.series)) : null;
  const news = mergeItems([live?.items ?? [], cron?.items ?? []]);
  // vigia de regime: decisão e médio prazo do fechamento anterior, só dos ativos das carteiras
  const want = new Set(syms);
  const scan = Object.fromEntries((scanJ?.rows ?? []).filter((x) => want.has(x.s)).map((x) => [x.s, x])); // prettier-ignore
  const leaders = (await leadersP)?.candidates ?? [];
  // noMkt: o regime já saiu na rodada leve que a função push faz antes desta (sem esperar o resto)
  const { alerts: mkt, pair } = body.noMkt
    ? { alerts: [], pair: null }
    : await marketRegimeAlerts(get, flow).catch(() => ({ alerts: [], pair: null }));
  const [rsi, ix] = await Promise.all([
    rsiAlertsAll(users, get, Date.now() / 1000, { noEsc: !!body.noEsc }).catch(() => ({})),
    ixAlertsAll(users, get).catch((e) => ({ error: String(e?.message ?? e) })),
  ]);
  const alerts = {};
  for (const u of users)
    alerts[u.id] = [
      ...btgFor(u),
      ...(rsi[u.id] ?? []),
      ...(ix[u.id]?.alerts ?? []),
      ...allocFor(u, quotes?.quotes ?? {}),
      ...alertsFor({
        holdings: u.holdings ?? [],
        flow,
        news,
        live: series,
        global,
        analyses,
        quotes: quotes?.quotes ?? {},
        market: { spy: ref?.series?.SPY },
        scan,
        eco,
        leaders,
        mkt,
        prefs: u.prefs ?? {},
        sent: new Set(u.sent ?? []),
      }).send,
    ];
  const ixlog = {};
  for (const u of users) if (ix[u.id]) ixlog[u.id] = { log: ix[u.id].log, cov: ix[u.id].cov };
  return {
    alerts,
    ixlog,
    flow: !!flow,
    news: news.length,
    eco: eco.length,
    leaders: leaders.length,
    mkt: mkt.length,
    score: pair?.now?.score ?? null,
    series: Object.keys(series).length,
    analyses: Object.keys(analyses).length,
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "use POST" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body ?? {});
    const origin = `https://${req.headers.host}`;
    const get = (p) => fetch(`${origin}/${p}`, { signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null); // prettier-ignore
    res.status(200).json(await computeAlerts(body, get));
  } catch (e) {
    res.status(500).json({ error: String(e?.message ?? e) });
  }
}
