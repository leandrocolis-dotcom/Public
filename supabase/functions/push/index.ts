// Supabase Edge Function "push": avisos push com o app fechado.
// GET ?key -> { publicKey } (chave VAPID pública para o app inscrever o aparelho)
// GET      -> envia os avisos pendentes e devolve { users, sent }; ?dry simula sem enviar.
// GET ?tick -> chamada do pg_cron (a cada minuto): tudo no pré/pregão/pós de NY; fora disso, tudo de 10 em 10 min
//   e, nos outros minutos, só o regime do mercado (?only=mkt, chamada leve) enquanto houver futuro negociando.
// POST ?release { sha } -> aviso "versão nova do app" a todos os aparelhos, uma vez por usuário e versão
//   (chave release:<sha12> em pendulo_push_sent). Sem segredo: só avisa se o sha for o que está no ar
//   (api/verify?version do app) e o commit mudar o app; o texto sai da mensagem do commit (mesma regra de
//   scripts/lib/release-notice.mjs). Disparo manual por scripts/release-push.mjs (o workflow foi removido em 26/11/2026).
//   Ao tocar, o sw.js limpa o cache e recarrega.
// Roda com a service key do próprio projeto (ambiente da função). As chaves VAPID são geradas no
// primeiro uso e ficam em pendulo_push_keys (sem acesso público). O QUE avisar é calculado AQUI, com o mesmo
// código do app empacotado (push.bundle.js = api/push-alerts.js + api/quotes, intraday, history e analyze;
// `npm run build:push`): desde 22/11/2026 a função não chama mais as funções da Vercel a cada minuto (cota de
// CPU do plano grátis). O pacote é um arquivo estático do site (CDN, sem CPU), baixado uma vez por instância e
// carregado na memória: atualiza sozinho a cada deploy do app, sem reimplantar a função (o Supabase não aceita
// import de URL fora da lista dele, e o pacote é grande demais para subir pelo conector). Se o pacote falhar,
// cai na rota antiga POST /api/push-alerts (reserva, para o push nunca parar). Da Vercel, fora isso, só lê
// data/*.json (estático) e, uma vez por deploy, api/verify?version para o aviso de versão nova.
import webpush from "npm:web-push@3.6.7";

const APP = "https://etf-portfolio-ten.vercel.app";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const URL_ = Deno.env.get("SUPABASE_URL")!;
const CORS = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" };
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, ...extra } });

// data/*.json do app (arquivo estático na CDN da Vercel: não usa CPU de função); api/* roda aqui dentro, com
// cache na memória da instância (o cron de 1 min a mantém quente)
const getStatic = (p: string) =>
  fetch(`${APP}/${p}`, { signal: AbortSignal.timeout(10000) })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
const BUNDLE = `${APP}/supabase/functions/push/push.bundle.js`;
type Core = {
  computeAlerts: (body: unknown, get: unknown) => Promise<any>;
  ESC_ROUND?: number;
  localGet: (o: unknown) => unknown;
};
let core: Promise<{ m: Core; get: unknown }> | null = null;
/** Pacote do cálculo: baixado e carregado uma vez por instância (falhou: tenta de novo na próxima chamada). */
function loadCore() {
  core ??= fetch(BUNDLE, { signal: AbortSignal.timeout(15000) })
    .then((r) => {
      if (!r.ok) throw new Error(`push.bundle.js HTTP ${r.status}`);
      return r.text();
    })
    .then((code) => import(`data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`))
    .then((m: Core) => ({ m, get: m.localGet({ getStatic }) }))
    .catch((e) => {
      core = null;
      throw e;
    });
  return core;
}
let warm = false; // 1ª chamada da instância: sem cache, pula a varredura de liderança (limite de 2 s de CPU)

/** Avisos de cada usuário: calcula aqui; se o pacote não carregar, pede à rota antiga da Vercel (reserva). */
async function alertsOf(
  body: Record<string, unknown>,
): Promise<{ alerts: Record<string, any[]>; ixlog: Record<string, any>; via: string; pub?: any }> {
  try {
    const { m, get } = await loadCore();
    const r = await m.computeAlerts(body.only ? body : { ...body, noLeaders: !warm }, get);
    warm = true;
    return { alerts: r.alerts ?? {}, ixlog: r.ixlog ?? {}, via: "local", pub: r.pub ?? null };
  } catch (e) {
    const r = await fetch(`${APP}/api/push-alerts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(40000),
    });
    if (!r.ok)
      throw new Error(`pacote: ${(e as Error)?.message}; reserva push-alerts HTTP ${r.status}`);
    const j = await r.json();
    return {
      alerts: j.alerts ?? {},
      ixlog: j.ixlog ?? {},
      via: `vercel (${(e as Error)?.message})`,
    };
  }
}

type Opts = { method?: string; body?: unknown; prefer?: string };
async function rest(path: string, { method = "GET", body, prefer }: Opts = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok)
    throw new Error(
      `${method} ${path.split("?")[0]}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`,
    );
  const txt = r.status === 204 ? "" : await r.text();
  return txt ? JSON.parse(txt) : null;
}

// Widget do iPhone (18/12/2026): nota do pêndulo em Storage PÚBLICO (bucket pendulo-pub, supabase/pub-bucket.sql),
// lida sem chave em /storage/v1/object/public/pendulo-pub/regime.json. Só nota, faixa, variação de 1 h e módulos.
async function publishRegime(pub: unknown) {
  const r = await fetch(`${URL_}/storage/v1/object/pendulo-pub/regime.json`, {
    method: "POST",
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      "x-upsert": "true",
      "cache-control": "max-age=30",
    },
    body: JSON.stringify(pub),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 120)}`);
}

async function vapidKeys() {
  const read = async () =>
    (await rest("pendulo_push_keys?id=eq.1&select=public_key,private_key"))[0];
  let k = await read();
  if (!k) {
    const g = webpush.generateVAPIDKeys();
    await rest("pendulo_push_keys?on_conflict=id", {
      method: "POST",
      prefer: "resolution=ignore-duplicates,return=minimal",
      body: [{ id: 1, public_key: g.publicKey, private_key: g.privateKey }],
    });
    k = await read();
  }
  return { publicKey: k.public_key as string, privateKey: k.private_key as string };
}

// pendulo_settings (19/12/2026, egress do Supabase): antes a linha inteira (~140 KB, com a curva do P&L) a cada
// rodada. Agora só as chaves que os avisos leem (pendulo.prefs|*, pendulo.alloc|a.*) e, depois da 1ª leitura da
// instância, só as que mudaram (cursor "s" do servidor, supabase/settings-delta.sql); o resto fica na memória.
// Sem a função no banco: caminho antigo.
const setCache = new Map<string, Record<string, unknown>>();
let setCur = 0;
async function settingsRows(): Promise<{ user_id: string; data: Record<string, unknown> }[]> {
  let rows: any[];
  try {
    rows = await rest("rpc/pendulo_settings_for_push", {
      method: "POST",
      body: { since: setCur },
    });
  } catch (e) {
    if (!/HTTP 404/.test((e as Error)?.message ?? "")) throw e;
    return await rest("pendulo_settings?select=user_id,data");
  }
  const full = !setCur;
  let fresh = false;
  let cur = setCur;
  for (const r of rows ?? []) {
    if (!full && !setCache.has(r.user_id)) fresh = true; // usuário novo: a próxima rodada relê tudo
    setCache.set(r.user_id, {
      ...(full ? {} : (setCache.get(r.user_id) ?? {})),
      ...(r.data ?? {}),
    });
    cur = Math.max(cur, Number(r.cur) || 0);
  }
  setCur = fresh ? 0 : cur;
  return [...setCache].map(([user_id, data]) => ({ user_id, data }));
}

async function send(dry: boolean, only: string | null = null, extra: Record<string, unknown> = {}) {
  const keys = await vapidKeys();
  webpush.setVapidDetails(
    "https://github.com/leandrocolis-dotcom/etf-portfolio",
    keys.publicKey,
    keys.privateKey,
  );
  const [subs, portfolios, brokers, settings] = await Promise.all([
    rest("pendulo_push_subscriptions?select=endpoint,user_id,p256dh,auth,prefs,updated_at"),
    rest("pendulo_portfolio?select=user_id,holdings"),
    // login do conector BTG (aviso "🔑 Reconectar BTG" / "⏳ expira"): falhar aqui não pode parar os outros avisos
    rest("pendulo_broker?select=user_id,synced_at,try_at,try_detail,login_at").catch(() => []),
    // Carteira › Alocação (estado salvo pelo app: níveis e stop informado por ativo); falhar não para o resto
    settingsRows().catch(() => []),
  ]);
  const byUser = new Map<string, any[]>();
  for (const s of subs) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
  const pfBy = new Map(portfolios.map((p: any) => [p.user_id, p.holdings ?? []]));
  const brokerBy = new Map((brokers ?? []).map((b: any) => [b.user_id, b]));
  const allocBy = new Map(
    (settings ?? []).map((r: any) => {
      const st: Record<string, unknown> = {};
      for (const [k, c] of Object.entries(r.data ?? {}))
        if (k.startsWith("pendulo.alloc|a.") && (c as any)?.v) st[k.slice(16)] = (c as any).v;
      return [r.user_id, Object.keys(st).length ? st : null];
    }),
  );
  // preferências salvas na nuvem pelo app (campo a campo, "pendulo.prefs|campo"): avisos do IFR com o app fechado
  const cpBy = new Map(
    (settings ?? []).map((r: any) => {
      const cp: Record<string, unknown> = {};
      for (const [k, c] of Object.entries(r.data ?? {}))
        if (k.startsWith("pendulo.prefs|") && (c as any)?.v !== undefined)
          cp[k.slice(14)] = (c as any).v;
      return [r.user_id, cp];
    }),
  );
  const since = new Date(Date.now() - 3 * 864e5).toISOString();
  const users = [];
  for (const [id, devices] of byUser) {
    // sem carteira também recebe o que vale para todos (regime do mercado, dados macro)
    const holdings = pfBy.get(id) ?? [];
    const sent = await rest(`pendulo_push_sent?user_id=eq.${id}&sent_at=gte.${since}&select=key`);
    // preferências do aparelho atualizado por último (mesma regra de userPrefs em scripts/lib/push-alerts.mjs):
    // um aparelho antigo não desfaz o "silenciar no fim de semana" ligado em outro
    const last = [...devices].sort((a, b) => String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? "")))[0]; // prettier-ignore
    users.push({ id, holdings, prefs: last?.prefs ?? {}, sent: sent.map((r: any) => r.key), broker: brokerBy.get(id) ?? null, alloc: allocBy.get(id) ?? null, cp: cpBy.get(id) ?? null }); // prettier-ignore
  }
  if (!users.length) return { users: byUser.size, sent: 0, log: [] };
  const { alerts, ixlog, via, pub } = await alertsOf(
    only ? { users, only, ...extra } : { users, ...extra },
  );
  let sentN = 0;
  const log: string[] = [];
  // nota pública do pêndulo para o widget do iPhone (só dado de mercado): falhar aqui não para os avisos
  if (pub && !dry)
    await publishRegime(pub).catch((e) => log.push(`regime.json: ${(e as Error)?.message}`));
  // Motor intraday (docs/MOTOR-INTRADAY.md): log de eventos e cobertura por ativo/dia. Falha no log não
  // impede o envio dos avisos; vira linha no log da execução.
  if (!dry)
    for (const [uid, x] of Object.entries(ixlog ?? {})) {
      try {
        const rows = (x?.log ?? []).map((r: any) => ({ user_id: uid, ...r }));
        if (rows.length)
          await rest("pendulo_ix_log?on_conflict=user_id,ev_key", {
            method: "POST",
            prefer: "resolution=ignore-duplicates,return=minimal",
            body: rows,
          });
        const cov = (x?.cov ?? []).map((r: any) => ({
          user_id: uid,
          ...r,
          updated_at: new Date().toISOString(),
        }));
        if (cov.length)
          await rest("pendulo_ix_cov?on_conflict=user_id,sym,day", {
            method: "POST",
            prefer: "resolution=merge-duplicates,return=minimal",
            body: cov,
          });
      } catch (e) {
        log.push(`ix log: ${(e as Error)?.message}`);
      }
    }
  for (const u of users) {
    // 🔕 pausado (prefs do aparelho ou da nuvem): nenhum push, mesmo com pacote antigo na memória
    if ((u as any).prefs?.muteAll === true || (u as any).cp?.muteAll === true) continue;
    const devices = byUser.get(u.id)!;
    const dead = new Set<string>();
    for (const a of alerts[u.id] ?? []) {
      if (dry) {
        log.push(`${a.title} · ${a.body}`);
        continue;
      }
      const payload = JSON.stringify({ title: a.title, body: a.body, tag: a.tag, url: a.url });
      let delivered = 0;
      for (const d of devices) {
        try {
          await webpush.sendNotification(
            { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
            payload,
            { TTL: 6 * 3600, urgency: "high" },
          );
          delivered++;
        } catch (e: any) {
          if (e.statusCode === 404 || e.statusCode === 410) dead.add(d.endpoint);
          else log.push(`falha ao enviar (${e.statusCode ?? e.message})`);
        }
      }
      if (delivered) {
        sentN++;
        await rest("pendulo_push_sent?on_conflict=user_id,key", {
          method: "POST",
          prefer: "resolution=ignore-duplicates,return=minimal",
          body: [a.key, ...(a.covers ?? [])].map((key: string) => ({ user_id: u.id, key })),
        });
      }
    }
    for (const ep of dead)
      await rest(`pendulo_push_subscriptions?endpoint=eq.${encodeURIComponent(ep)}`, {
        method: "DELETE",
      });
  }
  return { users: byUser.size, sent: sentN, via, log };
}

// Vigia da escada IBKR com o app fechado (07/12/2026, pedido do usuário; Carteira › IBKR, docs/IBKR-ORDENS.md).
// Degrau "armed" (venda abaixo / compra acima do preço) que bateu: passa a "queued" (a tarefa agendada cria a
// pré-ordem para aprovação no app da IBKR) e manda um push. Mesma regra de armedHit em assets/ibkr-ladder.js
// (manter iguais). Só no pré/pregão/pós de NY: fora disso o último preço é velho e não deve disparar nada.
const ibkrHit = (side: string, trigger: number, price: number) =>
  price > 0 && trigger > 0 && (side === "SELL" ? price <= trigger : price >= trigger);
const px = (v: number) => `US$ ${v.toFixed(v < 10 ? 3 : 2)}`;

async function watchIbkr(dry: boolean) {
  const armed = await rest(
    "pendulo_ibkr_orders?status=eq.armed&select=id,user_id,sym,side,qty,trigger&limit=200",
  );
  if (!armed?.length) return { armed: 0, hit: 0 };
  const { get } = await loadCore();
  const syms = [...new Set(armed.map((o: any) => o.sym))].slice(0, 180);
  const r: any = await (get as (p: string) => Promise<any>)(
    `api/quotes?only=1&extra=${syms.join(",")}`,
  );
  const quotes = r?.quotes ?? {};
  const hit = armed.filter((o: any) => ibkrHit(o.side, +o.trigger, +quotes[o.sym]?.p));
  if (dry || !hit.length)
    return { armed: armed.length, hit: hit.length, dry, priced: Object.keys(quotes).length };
  let keys: { publicKey: string; privateKey: string } | null = null;
  let pushed = 0;
  for (const o of hit) {
    // só quem ainda está "armed" troca (não briga com o app aberto, que faz a mesma coisa)
    const moved = await rest(`pendulo_ibkr_orders?id=eq.${o.id}&status=eq.armed`, {
      method: "PATCH",
      prefer: "return=representation",
      body: { status: "queued", triggered_at: new Date().toISOString() },
    });
    if (!moved?.length) continue;
    const devices = await rest(
      `pendulo_push_subscriptions?user_id=eq.${o.user_id}&select=endpoint,p256dh,auth`,
    );
    if (!devices?.length) continue;
    if (!keys) {
      keys = await vapidKeys();
      webpush.setVapidDetails("https://github.com/leandrocolis-dotcom/etf-portfolio", keys.publicKey, keys.privateKey); // prettier-ignore
    }
    const price = +quotes[o.sym].p;
    const payload = JSON.stringify({
      title: `🪜 Gatilho IBKR: ${o.sym}`,
      body: `${o.side === "SELL" ? "Venda" : "Compra"} de ${+o.qty} a ${px(price)} (gatilho ${px(+o.trigger)}). Pré-ordem na fila para aprovação no app da IBKR.`, // prettier-ignore
      tag: `ibkr-${o.id}`,
      url: "./?tab=ibkr",
    });
    for (const d of devices) {
      try {
        await webpush.sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          payload,
          { TTL: 6 * 3600, urgency: "high" },
        );
        pushed++;
      } catch (e: any) {
        if (e.statusCode === 404 || e.statusCode === 410)
          await rest(`pendulo_push_subscriptions?endpoint=eq.${encodeURIComponent(d.endpoint)}`, {
            method: "DELETE",
          });
      }
    }
  }
  return { armed: armed.length, hit: hit.length, pushed };
}

const SILENT = new Set(["docs", "test", "tests", "chore", "ci", "build", "style"]);

/** Mesma regra de scripts/lib/release-notice.mjs (manter as duas iguais). */
function releaseNotice(message: string) {
  const title = "Pêndulo atualizado";
  if (/\[(skip push|no push|skip ci)\]/i.test(message)) return null;
  const first = message.split("\n")[0].trim();
  const m = first.match(/^(\w+)(\([^)]*\))?!?:\s*(.+)$/);
  const type = m?.[1].toLowerCase();
  if (type && SILENT.has(type)) return null;
  let summary = (m ? m[3] : first).replace(/\s*\(#\d+\)\s*$/, "").trim();
  if (!summary) return { title, body: "Uma versão nova já está disponível. Toque para abrir." };
  summary = summary.charAt(0).toUpperCase() + summary.slice(1);
  const prefix = type === "fix" ? "Correção" : type === "perf" ? "Mais rápido" : "Novidade";
  let body = `${prefix}: ${summary}`;
  if (body.length > 140) body = body.slice(0, 139).trimEnd() + "…";
  return { title, body };
}

/** Confere no app em produção (/api/verify?version) que o commit pedido é o que está no ar e monta o aviso. */
async function verifiedNotice(
  sha: string,
): Promise<{ notice?: { title: string; body: string }; skip?: string }> {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("sha inválido");
  const r = await fetch(`${APP}/api/verify?version`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`api/verify?version HTTP ${r.status}`);
  const live = await r.json();
  if (live?.env !== "production" || live?.sha !== sha) return { skip: "não é a versão no ar" };
  const n = releaseNotice(String(live?.message ?? ""));
  return n ? { notice: n } : { skip: "commit sem mudança visível" };
}

async function release(v: { sha?: string }) {
  const sha = String(v.sha ?? "").toLowerCase();
  const check = await verifiedNotice(sha);
  if (!check.notice) return { sent: 0, skipped: check.skip };
  const version = sha.slice(0, 12);
  const keys = await vapidKeys();
  webpush.setVapidDetails(
    "https://github.com/leandrocolis-dotcom/etf-portfolio",
    keys.publicKey,
    keys.privateKey,
  );
  const subs = await rest("pendulo_push_subscriptions?select=endpoint,user_id,p256dh,auth");
  const byUser = new Map<string, any[]>();
  for (const s of subs) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
  const payload = JSON.stringify({
    title: check.notice.title,
    body: check.notice.body,
    tag: "app-update",
    url: `./?app-update=${version}`,
    update: true,
    version,
  });
  let sent = 0;
  for (const [userId, devices] of byUser) {
    // reivindica o aviso deste usuário (insert que ignora duplicado devolve [] se já foi enviado)
    const claimed = await rest("pendulo_push_sent?on_conflict=user_id,key", {
      method: "POST",
      prefer: "resolution=ignore-duplicates,return=representation",
      body: [{ user_id: userId, key: `release:${version}` }],
    });
    if (!claimed?.length) continue;
    let delivered = 0;
    for (const d of devices) {
      try {
        await webpush.sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          payload,
          { TTL: 24 * 3600, urgency: "normal" },
        );
        delivered++;
      } catch (e: any) {
        if (e.statusCode === 404 || e.statusCode === 410)
          await rest(`pendulo_push_subscriptions?endpoint=eq.${encodeURIComponent(d.endpoint)}`, {
            method: "DELETE",
          });
      }
    }
    if (delivered) sent++;
  }
  return { users: byUser.size, sent, version };
}

/** Futuros da CME negociando (domingo 18h a sexta 17h de NY, sem a pausa das 17h às 18h): há preço novo no mundo. */
function globexOpen(now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      hour: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  const h = Number(p.hour);
  if (p.weekday === "Sat") return false;
  if (p.weekday === "Sun") return h >= 18;
  if (p.weekday === "Fri") return h < 17;
  return h !== 17;
}

/**
 * Rodada própria da escadinha (15/12/2026): passadas nos segundos 5, 20, 35 e 50 do minuto. A 1ª busca as barras de
 * 1 min de todos e avisa na hora; as seguintes só rebuscam quem ainda não tem a barra que acabou de fechar e negociou
 * dela em diante (no pós a barra sai no Yahoo do segundo 4 ao 50). Barras guardadas em `st`; para quando ninguém falta.
 */
async function escRounds(dry: boolean) {
  const st: Record<string, any> = {};
  const out: any[] = [];
  for (const at of [5, 20, 35, 50]) {
    const sec = new Date().getUTCSeconds();
    if (sec > at + 10) continue; // atrasou (instância nova): segue para a próxima passada
    if (sec < at) await new Promise((r) => setTimeout(r, (at - sec) * 1000));
    try {
      const r: any = await send(dry, "esc", { escState: st });
      out.push({ at, sent: r?.sent ?? 0, missing: st.missing ?? null });
    } catch (e) {
      out.push({ at, error: String((e as Error)?.message ?? e) }); // falhou: a passada seguinte tenta de novo
      continue;
    }
    if (!st.missing) break; // ninguém faltando (ou nada a vigiar: sessão fechada, sem usuários)
  }
  return out;
}

/** O pacote do site tem a rodada própria da escadinha? (pacote antigo trataria only=esc como rodada completa) */
const escReady = () =>
  loadCore()
    .then((c) => (c.m.ESC_ROUND ?? 0) >= 2)
    .catch(() => false);

/** Pré, pregão ou pós de NY (seg–sex, 4h–20h): o cron chama a cada minuto; fora disso só roda de 10 em 10 min. */
function fastWindow(now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      hour: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  const h = Number(p.hour);
  return !["Sat", "Sun"].includes(p.weekday) && h >= 4 && h < 20;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: { ...CORS, "Access-Control-Allow-Headers": "*" } });
  const q = new URL(req.url).searchParams;
  try {
    if (q.has("key")) {
      const { publicKey } = await vapidKeys();
      return json({ publicKey }, 200, { "Cache-Control": "public, max-age=86400" });
    }
    if (q.has("release")) {
      if (req.method !== "POST") return json({ error: "use POST" }, 405);
      return json({ ok: true, ...(await release(await req.json().catch(() => ({})))) });
    }
    // ?tick = chamada do cron (a cada minuto). Pré/pregão/pós de NY: tudo, a cada minuto. Fora disso: tudo de
    // 10 em 10 min e, nos outros minutos, só o regime do mercado (chamada leve) enquanto houver futuro negociando
    // ?ibkr = só a vigia da escada (teste manual; com ?dry não muda nada)
    if (q.has("ibkr")) return json({ ok: true, ibkr: await watchIbkr(q.has("dry")) });
    // vigia da escada IBKR desligada no cron em 09/12/2026 (IBKR não é usada); segue disponível por ?ibkr
    const ibkr = Promise.resolve(null);
    let only: string | null = q.get("only");
    if (q.has("tick") && !fastWindow() && new Date().getUTCMinutes() % 10 !== 0) {
      if (!globexOpen()) return json({ ok: true, skipped: "fora do horário" });
      only = "mkt";
    }
    // regime do mercado PRIMEIRO, numa rodada leve própria (15/12/2026): na rodada completa ele esperava notícias,
    // agenda, análises e a espera do IFR (até ~35 s) antes de sair; a completa então pula o regime (noMkt)
    const fast = !only && q.has("tick");
    // escadinha numa rodada PRÓPRIA (15/12/2026), em paralelo: antes saía junto com tudo (segundo ~21 a ~50)
    const escP = fast && !q.has("noesc") && (await escReady()) ? escRounds(q.has("dry")).catch((e) => ({ error: String(e) })) : null; // prettier-ignore
    const mkt = fast ? await send(q.has("dry"), "mkt").catch((e) => ({ error: String(e) })) : null;
    const rest_ = await send(q.has("dry"), only, {
      ...(fast && !(mkt as any)?.error ? { noMkt: true } : {}),
      ...(escP ? { noEsc: true } : {}),
    });
    return json({
      ok: true,
      only,
      mkt,
      ...rest_,
      esc: await escP,
      ibkr: await ibkr,
      at: new Date().toISOString(),
    });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
