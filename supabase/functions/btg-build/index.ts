// Monta e grava a foto do BTG a partir da leitura crua (pendulo_btg_raw, 03/12/2026; ver supabase/btg-raw.sql).
// Chamada pelo pg_net de pendulo_btg_raw_put/pendulo_btg_raw_part com { id }. verify_jwt desligado: só processa
// linha ainda não processada, então chamar de novo não faz mal. A lógica de montagem/conferência é a de
// scripts/btg-snapshot.mjs, baixado do site (com uma nova tentativa se o site falhar).
// 04/12/2026: leitura tolerante (robust.mjs). Cada campo é lido sozinho, lixo e JSON quebrado são consertados, o que
// faltar vem de uma leitura recente, da última foto boa ou da foto atual do app, e sem posições do exterior grava foto
// parcial. Se nada fechar, o vigia (pendulo_btg_watch, supabase/btg-watch.sql) só registra a falha (sem nova leitura).
import { jsonrepair } from "npm:jsonrepair@3.8.0";
import { buildRobust } from "./robust.mjs";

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
const rows = async (path: string) => {
  const r = await db(path).catch(() => null);
  const j = r?.ok ? await r.json().catch(() => null) : null;
  return Array.isArray(j) ? j : [];
};

// deno-lint-ignore no-explicit-any
let mod: Promise<any> | null = null;
const loadOnce = () =>
  fetch(`${APP}/scripts/btg-snapshot.mjs`, { signal: AbortSignal.timeout(10000) })
    .then((r) => {
      if (!r.ok) throw new Error(`btg-snapshot.mjs HTTP ${r.status}`);
      return r.text();
    })
    .then((code) => import(`data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`));
const snapMod = () =>
  (mod ??= loadOnce()
    .catch(() => new Promise((ok) => setTimeout(ok, 1500)).then(loadOnce))
    .catch((e) => {
      mod = null;
      throw e;
    }));

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const id = Number((await req.json().catch(() => ({})))?.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: "id" }, 400);
  const row = (await rows(`pendulo_btg_raw?id=eq.${id}&done_at=is.null&select=*`))[0];
  if (!row) return json({ ok: false, why: "já processada ou inexistente" });
  const uid = row.user_id;
  let result: string;
  let ok = false;
  try {
    const m = await snapMod();
    const since = new Date(Date.parse(row.created_at) - 20 * 60 * 1000).toISOString();
    const [recent, goodRows, brokerRows] = await Promise.all([
      rows(
        `pendulo_btg_raw?user_id=eq.${uid}&id=lt.${id}&created_at=gte.${since}&select=*&order=id.desc&limit=12`,
      ),
      rows(
        `pendulo_btg_raw?user_id=eq.${uid}&id=lt.${id}&result=like.OK*&select=*&order=id.desc&limit=1`,
      ),
      rows(`pendulo_broker?user_id=eq.${uid}&select=as_of,summary`),
    ]);
    const prevSnap = brokerRows[0]?.summary ?? null;
    const args = { uid, row, recent, lastGood: goodRows[0] ?? null, now: Date.now(), mod: m, repair: jsonrepair, prevSnap }; // prettier-ignore
    let r = buildRobust(args);
    if (!r.ok && r.needFx) {
      const fx = await m.fetchPtax().catch(() => null);
      if (fx) r = buildRobust({ ...args, fx });
    }
    const cur = r.ok ? (brokerRows[0] ?? null) : null;
    if (r.ok && cur?.as_of && Date.parse(r.snap.asOf) < Date.parse(cur.as_of)) {
      // o app já tem foto mais nova: não chama o apply (ele anotaria uma recusa à toa)
      ok = true;
      result = `OK: foto atual (${cur.as_of}) já é mais nova que esta leitura (${r.snap.asOf})`;
    } else if (r.ok) {
      const a = await rpc("pendulo_btg_apply", { p_user: uid, p_snap: r.snap });
      const body = await a.text();
      let applied: { ok?: boolean; why?: string } = {};
      try {
        applied = JSON.parse(body);
      } catch {
        /* texto */
      }
      const o = r.snap.offshore;
      const extra = r.how?.length ? ` [${r.how.join("; ")}]` : "";
      if (a.ok && applied.ok !== false) {
        ok = true;
        result = o.positions
          ? `OK: ${o.positions.length} posições (${o.positions.map((p: { sym: string }) => p.sym).join(", ")}), exterior US$ ${o.totalUsd}${extra}; ${body.slice(0, 120)}` // prettier-ignore
          : `OK: foto parcial, exterior US$ ${o.totalUsd} (posições mantidas)${extra}; ${body.slice(0, 120)}`;
      } else if (applied.why === "snapshot mais antigo que o atual") {
        ok = true; // o app já tem uma foto mais nova: nada a fazer
        result = `OK: foto atual já é mais nova que esta leitura${extra}`;
      } else {
        result = `ERRO ao gravar: HTTP ${a.status} ${body.slice(0, 200)}`;
      }
    } else {
      result = `MANTIDA: foto anterior segue valendo (${r.why})`;
    }
  } catch (e) {
    result = `MANTIDA: foto anterior segue valendo (${String((e as Error)?.message ?? e).slice(0, 200)})`;
  }
  await db(`pendulo_btg_raw?id=eq.${id}`, {
    method: "PATCH",
    body: JSON.stringify({ done_at: new Date().toISOString(), result: result.slice(0, 1000) }),
  }).catch(() => null);
  // registra já o resultado (ok ou falhou) sem esperar a volta do vigia de 1 min
  await rpc("pendulo_btg_watch", {}).catch(() => null);
  console.log(`btg-build ${id}: ${result}`);
  return json({ ok, result });
});
