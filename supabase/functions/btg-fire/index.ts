// Supabase Edge Function "btg-fire": botão "Atualizar BTG" sem o Mac.
// POST (com o token de login do app) -> dispara a rotina do Claude pelo endereço de API (claude.ai/code/routines › API).
// A sessão disparada lê o BTG e entrega as respostas cruas por pendulo_btg_raw_put; a Edge Function btg-build monta,
// confere e grava a foto (supabase/btg-raw.sql). O app acompanha pela data de pendulo_broker.synced_at. Só o dono da
// conta BTG dispara; no máximo 1 disparo a cada 3 min.
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Rotina ÚNICA (03/12/2026, pedido do usuário): "BTG carteira (botão do app)", sem horário automático desde 04/12/2026 (só o botão do app).
// Usa o PRIMEIRO par de segredos gravado (trig_01Uh6ScVcYQv9JVXLCGVD6ei nos logs). Desde 04/12/2026 a repetição é do
// vigia pendulo_btg_watch (até 3 tentativas, supabase/btg-watch.sql), não de uma 2ª conta.
const ROUTINES = [
  [Deno.env.get("BTG_ROUTINE_URL_2") ?? "", Deno.env.get("BTG_ROUTINE_TOKEN_2") ?? ""],
  [Deno.env.get("BTG_ROUTINE_URL") ?? "", Deno.env.get("BTG_ROUTINE_TOKEN") ?? ""],
]
  .filter(([url, token]) => url && token)
  .slice(0, 1)
  .map(([url, token]) => ["1", url, token]);
const FIRE_TEXT = "Leitura pedida pelo app (botão Atualizar BTG ou Reconectei).";
const COOLDOWN_MS = 3 * 60 * 1000;
const RECONNECT_MIN_MS = 60 * 1000;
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
  if (!ROUTINES.length) return json({ ok: false, why: "nuvem_off" });

  // quem pediu: o vigia das novas tentativas (pg_cron com x-cron-key, supabase/btg-watch.sql) ou o token de login do app
  let uid: string | undefined;
  const cronKey = req.headers.get("x-cron-key");
  if (cronKey) {
    const k = await rest("pendulo_btg_cron?select=key,user_id").then((r) => r.json());
    if (!Array.isArray(k) || !k[0] || k[0].key !== cronKey)
      return json({ ok: false, why: "cron" }, 401);
    uid = k[0].user_id;
  } else {
    const auth = req.headers.get("Authorization") ?? "";
    const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: auth }, signal: AbortSignal.timeout(10000) }); // prettier-ignore
    if (!u.ok) return json({ ok: false, why: "sem login" }, 401);
    uid = (await u.json())?.id;
  }
  const own = await rest(`pendulo_broker?user_id=eq.${uid}&select=synced_at`).then((r) => r.json());
  if (!Array.isArray(own) || !own.length) return json({ ok: false, why: "sem permissão" }, 403);

  const body = await req.json().catch(() => ({}));
  const setState = (patch: Record<string, unknown>) =>
    rest(`pendulo_broker?user_id=eq.${uid}`, { method: "PATCH", body: JSON.stringify(patch) }).catch(() => null); // prettier-ignore
  const [, url, token] = ROUTINES[0];

  // nova tentativa pedida pelo vigia (pendulo_btg_watch, supabase/btg-watch.sql): ele já marcou tentativa e hora
  if (cronKey && body?.retry === true) {
    await rest(`pendulo_btg_fire?user_id=eq.${uid}`, { method: "PATCH", body: JSON.stringify({ fired_at: new Date().toISOString() }) }).catch(() => null); // prettier-ignore
    const r = await fireOne("1", url, token);
    if (r !== "ok") console.error("btg-fire: nova tentativa recusada", r);
    return json(
      { ok: r === "ok", retry: true, why: r === "ok" ? null : r },
      r === "ok" ? 200 : 502,
    );
  }
  // leitura sem clique (horário automático) não existe mais (04/12/2026, pedido do usuário): só o botão do app lê
  if (cronKey) return json({ ok: false, why: "só pelo botão" }, 403);

  // um disparo por vez: a última hora de disparo fica em pendulo_btg_fire
  const readFire = () =>
    rest(`pendulo_btg_fire?user_id=eq.${uid}&select=fired_at`).then((r) => r.json());
  const last = await readFire();
  const prev: string | null = last?.[0]?.fired_at ?? null;
  const at = Date.parse(prev ?? "");
  // "Reconectei" (27/11/2026): o usuário refez o login do conector BTG no claude.ai. Marca a hora (o login dura 6 h;
  // o push avisa 20 min antes) e dispara a leitura na hora, furando a espera de 3 min (mínimo 60 s entre disparos)
  const reconnected = body?.reconnected === true;
  if (reconnected) await setState({ login_at: new Date().toISOString() });
  const already = (since: string) =>
    json({ ok: true, already: true, since, syncedAt: own[0].synced_at });
  const age = Date.now() - at;
  if (body?.fallback === true) return json({ ok: false, why: "sem_conta2" });
  if (Number.isFinite(at) && age < (reconnected ? RECONNECT_MIN_MS : COOLDOWN_MS))
    return already(prev!);

  // reserva atômica antes de disparar: dois cliques simultâneos não geram duas leituras
  const now = new Date().toISOString();
  const mine = `user_id=eq.${uid}&fired_at=eq.${encodeURIComponent(now)}`;
  const claim = prev
    ? await rest(`pendulo_btg_fire?user_id=eq.${uid}&fired_at=eq.${encodeURIComponent(prev)}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ fired_at: now }),
      })
    : await rest("pendulo_btg_fire?on_conflict=user_id", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
        body: JSON.stringify({ user_id: uid, fired_at: now }),
      });
  const won = claim.ok ? await claim.json() : null;
  if (!Array.isArray(won)) return json({ ok: false, why: "falha ao reservar o disparo" }, 500);
  if (!won.length) return already((await readFire())?.[0]?.fired_at ?? now);

  // estado da leitura (o app acompanha; o vigia repete até 3 vezes se a leitura não fechar)
  await setState({ fire_state: "lendo", fire_attempt: 1, fire_at: now, fire_detail: null });
  const r = await fireOne("1", url, token);
  if (r === "ok") return json({ ok: true, since: now, syncedAt: own[0].synced_at, fired: "1" });
  // disparo recusado (rotina pausada, token): devolve a reserva e encerra o estado com o motivo
  await setState({ fire_state: "falhou", fire_detail: r });
  await (
    prev
      ? rest(`pendulo_btg_fire?${mine}`, {
          method: "PATCH",
          body: JSON.stringify({ fired_at: prev }),
        })
      : rest(`pendulo_btg_fire?${mine}`, { method: "DELETE" })
  ).catch(() => {});
  return json({ ok: false, why: r }, 502);
});

/** Dispara uma rotina; devolve "ok" ou o motivo da recusa (log sem URL nem token). */
async function fireOne(name: string, url: string, token: string): Promise<string> {
  let f: Response;
  try {
    f = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "anthropic-beta": "experimental-cc-routine-2026-04-01",
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: FIRE_TEXT }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    console.error("btg-fire: rotina sem resposta", { name, err: (e as Error)?.name });
    return "rotina não respondeu";
  }
  if (f.ok) {
    // registra a resposta da API (sem token) para conferir se a rotina abriu a sessão
    const body = await f.text().catch(() => "");
    console.log("btg-fire: rotina aceitou", { name, routine: url.match(/trig_\w+/)?.[0] ?? "?", status: f.status, body: body.slice(0, 300) }); // prettier-ignore
    return "ok";
  }
  const err = await f.json().then((b) => b?.error ?? {}).catch(() => ({})); // prettier-ignore
  const urlOk = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_\w+\/fire$/.test(url); // prettier-ignore
  const detail = String(err.message ?? "")
    .replaceAll(token, "***")
    .slice(0, 160);
  console.error("btg-fire: rotina recusou", {
    name,
    routine: url.match(/trig_\w+/)?.[0] ?? "?", // qual rotina o segredo aponta (o id não é segredo)
    status: f.status,
    type: err.type,
    detail,
    urlOk,
  });
  // o motivo vai para o app (ex.: "Routine is paused."), sem URL nem token, para o aviso dizer o que fazer
  return `rotina recusou (HTTP ${f.status}${detail ? `: ${detail}` : err.type ? `, ${err.type}` : ""})`;
}
