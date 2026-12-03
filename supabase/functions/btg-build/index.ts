// Monta e grava a foto do BTG a partir da leitura crua (pendulo_btg_raw, 03/12/2026; ver supabase/btg-raw.sql).
// Chamada pelo pg_net de pendulo_btg_raw_put com { id }. verify_jwt desligado: só processa linha ainda não
// processada, então chamar de novo não faz mal. A lógica é a MESMA da rotina antiga: scripts/btg-snapshot.mjs,
// baixado do site (como o push.bundle.js da função push) e importado como módulo.
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP = "https://etf-portfolio-ten.vercel.app";

const db = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(15000),
  });
const rpc = (fn: string, args: unknown) =>
  db(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });

// deno-lint-ignore no-explicit-any
let mod: Promise<any> | null = null;
const snapMod = () =>
  (mod ??= fetch(`${APP}/scripts/btg-snapshot.mjs`, { signal: AbortSignal.timeout(15000) })
    .then((r) => {
      if (!r.ok) throw new Error(`btg-snapshot.mjs HTTP ${r.status}`);
      return r.text();
    })
    .then((code) => import(`data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`))
    .catch((e) => {
      mod = null;
      throw e;
    }));

// A rotina às vezes cola lixo antes do JSON (03/12/2026 22h29 UTC: "={...}" em rf/fn/bal): começa no 1º { ou [.
const clean = (t: string | null) => {
  if (t == null) return t;
  const i = t.search(/[{[]/);
  return i > 0 ? t.slice(i) : t.trim();
};

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const id = Number((await req.json().catch(() => ({})))?.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: "id" }, 400);
  const rows = await (await db(`pendulo_btg_raw?id=eq.${id}&done_at=is.null&select=*`)).json();
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return json({ ok: false, why: "já processada ou inexistente" });
  let result: string;
  try {
    const m = await snapMod();
    const r = m.snapshotSql(row.user_id, clean(row.pos), clean(row.rf), clean(row.fn), Date.now(), clean(row.bal ?? null)); // prettier-ignore
    if (r.ok) {
      const a = await rpc("pendulo_btg_apply", { p_user: row.user_id, p_snap: r.snap });
      const body = await a.text();
      const o = r.snap.offshore;
      result = a.ok
        ? `OK: ${o.positions.length} posições (${o.positions.map((p: { sym: string }) => p.sym).join(", ")}), exterior US$ ${o.totalUsd}; ${body.slice(0, 200)}`
        : `ERRO ao gravar: HTTP ${a.status} ${body.slice(0, 200)}`;
    } else {
      result = `RECUSADA: ${r.why}`;
      await rpc("pendulo_btg_note", {
        p_user: row.user_id,
        p_detail: `leitura do BTG recusada: ${r.why}`,
      });
    }
  } catch (e) {
    result = `ERRO: ${String((e as Error)?.message ?? e).slice(0, 200)}`;
  }
  await db(`pendulo_btg_raw?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ done_at: new Date().toISOString(), result }) }); // prettier-ignore
  console.log(`btg-build ${id}: ${result}`);
  return json({ ok: result.startsWith("OK"), result });
});
