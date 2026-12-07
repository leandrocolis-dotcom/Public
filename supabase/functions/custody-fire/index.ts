// Supabase Edge Function "custody-fire": botão "Atualizar IBKR" (e futuras custódias) na Carteira.
// POST { broker: "IBKR" } com o token de login do app -> dispara a rotina do Claude daquela custódia pelo endereço de
// API (claude.ai/code/routines › rotina › API). A sessão disparada lê o MCP da corretora, monta a foto, confere e grava
// por pendulo_custody_apply (ou registra a falha por pendulo_custody_fail); o app acompanha pendulo_custody.
// Segredos por custódia: <BROKER>_ROUTINE_URL e <BROKER>_ROUTINE_TOKEN (ex.: IBKR_ROUTINE_URL). Sem eles:
// { ok: false, why: "nuvem_off" }. Só o dono da carteira dispara; no máximo 1 disparo a cada 3 min por custódia.
// Nada da corretora passa por aqui.
// Pré-ordens (07/12/2026, docs/IBKR-ORDENS.md): POST { broker: "IBKR", job: "orders" } dispara a rotina das pré-ordens
// (segredos IBKR_ORDERS_ROUTINE_URL/_TOKEN; sem eles, a mesma rotina da leitura com o texto do pedido), que lê a fila
// pendulo_ibkr_orders (status queued) e cria as instruções para aprovação no app da IBKR. Trava de 45 s por usuário.
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BROKERS = ["IBKR"];
const COOLDOWN_MS = 3 * 60 * 1000;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: CORS });
const rest = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(10000),
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, why: "método" }, 405);
  const body = await req.json().catch(() => ({}));
  const broker = String(body?.broker ?? "").toUpperCase();
  if (!BROKERS.includes(broker)) return json({ ok: false, why: "custódia desconhecida" }, 400);
  if (body?.job === "orders") return fireOrders(req, broker);
  const url = Deno.env.get(`${broker}_ROUTINE_URL`) ?? "";
  const tok = Deno.env.get(`${broker}_ROUTINE_TOKEN`) ?? "";
  if (!url || !tok) return json({ ok: false, why: "nuvem_off" });

  const auth = req.headers.get("Authorization") ?? "";
  const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: auth }, signal: AbortSignal.timeout(10000) }); // prettier-ignore
  if (!u.ok) return json({ ok: false, why: "sem login" }, 401);
  const uid = (await u.json())?.id;
  // dono da carteira: tem a linha da custódia ou a do BTG
  const own = await rest(`pendulo_custody?user_id=eq.${uid}&broker=eq.${broker}&select=synced_at,last_attempt_at,fired_at`).then((r) => r.json()); // prettier-ignore
  const btg = Array.isArray(own) && own.length ? [1] : await rest(`pendulo_broker?user_id=eq.${uid}&select=user_id`).then((r) => r.json()); // prettier-ignore
  if (!Array.isArray(btg) || !btg.length) return json({ ok: false, why: "sem permissão" }, 403);
  const row = own?.[0] ?? null;
  const prev: string | null = row?.fired_at ?? null;
  const at = Date.parse(prev ?? "");
  const state = { syncedAt: row?.synced_at ?? null, attemptAt: row?.last_attempt_at ?? null };
  if (Number.isFinite(at) && Date.now() - at < COOLDOWN_MS)
    return json({ ok: true, already: true, since: prev, ...state });

  // reserva atômica do disparo (dois cliques ao mesmo tempo não geram duas leituras)
  const now = new Date().toISOString();
  const claim = row
    ? await rest(`pendulo_custody?user_id=eq.${uid}&broker=eq.${broker}&${prev ? `fired_at=eq.${encodeURIComponent(prev)}` : "fired_at=is.null"}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ fired_at: now }),
      })
    : await rest("pendulo_custody?on_conflict=user_id,broker", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
        body: JSON.stringify({ user_id: uid, broker, fired_at: now, status: "error", status_detail: "ainda sem leitura" }),
      }); // prettier-ignore
  const won = claim.ok ? await claim.json() : null;
  if (!Array.isArray(won)) return json({ ok: false, why: "falha ao reservar o disparo" }, 500);
  if (!won.length) return json({ ok: true, already: true, since: now, ...state });

  let f: Response | null = null;
  try {
    f = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tok}`,
        "anthropic-beta": "experimental-cc-routine-2026-04-01",
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: `Leitura pedida pelo botão Atualizar ${broker} do app.` }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    console.error("custody-fire: rotina sem resposta", { broker, err: (e as Error)?.name });
  }
  if (f?.ok) return json({ ok: true, since: now, ...state });
  // falhou: devolve a reserva e registra na saúde
  await rest(`pendulo_custody?user_id=eq.${uid}&broker=eq.${broker}`, {
    method: "PATCH",
    body: JSON.stringify({ fired_at: prev }),
  }).catch(() => {});
  const why = f ? `rotina recusou (HTTP ${f.status})` : "rotina não respondeu";
  console.error("custody-fire:", { broker, why });
  return json({ ok: false, why }, 502);
});

const ORDERS_COOLDOWN_MS = 45 * 1000;

async function fireOrders(req: Request, broker: string) {
  const url =
    Deno.env.get(`${broker}_ORDERS_ROUTINE_URL`) ?? Deno.env.get(`${broker}_ROUTINE_URL`) ?? "";
  const tok =
    Deno.env.get(`${broker}_ORDERS_ROUTINE_TOKEN`) ?? Deno.env.get(`${broker}_ROUTINE_TOKEN`) ?? "";
  if (!url || !tok) return json({ ok: false, why: "nuvem_off" });
  const auth = req.headers.get("Authorization") ?? "";
  const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: auth }, signal: AbortSignal.timeout(10000) }); // prettier-ignore
  if (!u.ok) return json({ ok: false, why: "sem login" }, 401);
  const uid = (await u.json())?.id;
  const q = await rest(`pendulo_ibkr_orders?user_id=eq.${uid}&status=eq.queued&select=id`).then((r) => r.json()); // prettier-ignore
  if (!Array.isArray(q) || !q.length) return json({ ok: false, why: "nada na fila" });
  const own = await rest(`pendulo_custody?user_id=eq.${uid}&broker=eq.${broker}&select=orders_fired_at`).then((r) => r.json()); // prettier-ignore
  if (!Array.isArray(own) || !own.length) return json({ ok: false, why: "sem permissão" }, 403);
  const prev: string | null = own[0].orders_fired_at ?? null;
  const at = Date.parse(prev ?? "");
  if (Number.isFinite(at) && Date.now() - at < ORDERS_COOLDOWN_MS) return json({ ok: true, already: true, queued: q.length }); // prettier-ignore
  const now = new Date().toISOString();
  const claim = await rest(`pendulo_custody?user_id=eq.${uid}&broker=eq.${broker}&${prev ? `orders_fired_at=eq.${encodeURIComponent(prev)}` : "orders_fired_at=is.null"}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ orders_fired_at: now }),
  }); // prettier-ignore
  const won = claim.ok ? await claim.json() : null;
  if (!Array.isArray(won)) return json({ ok: false, why: "falha ao reservar o disparo" }, 500);
  if (!won.length) return json({ ok: true, already: true, queued: q.length });
  let f: Response | null = null;
  try {
    f = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tok}`,
        "anthropic-beta": "experimental-cc-routine-2026-04-01",
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: `PRÉ-ORDENS: processar a fila pendulo_ibkr_orders (${q.length} na fila) conforme docs/IBKR-ORDENS.md. Não ler a carteira.` }), // prettier-ignore
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    console.error("custody-fire orders: rotina sem resposta", { err: (e as Error)?.name });
  }
  if (f?.ok) return json({ ok: true, since: now, queued: q.length });
  await rest(`pendulo_custody?user_id=eq.${uid}&broker=eq.${broker}`, { method: "PATCH", body: JSON.stringify({ orders_fired_at: prev }) }).catch(() => {}); // prettier-ignore
  return json(
    { ok: false, why: f ? `rotina recusou (HTTP ${f.status})` : "rotina não respondeu" },
    502,
  );
}
