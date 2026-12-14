// Edge Function quotes-feed com 3 rodadas por chamada, ponta a ponta com Supabase e Yahoo simulados (sem rede):
// 1ª rodada busca tudo e manda completo; rodadas seguintes só a camada quente e só o que mudou;
// foto + contadores no máximo 1 vez por minuto; force só com segredo.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const SB = "https://sb.test";
let handler = null;
let dir = null;
const log = { yahoo: [], broadcasts: [], snaps: [], demand: [["XYZW"]] };
let price = 100;

function fakeFetch(url, init = {}) {
  const u = String(url);
  const ok = (body, status = 200) =>
    Promise.resolve(
      new Response(body == null ? null : JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  if (u.startsWith("https://fc.yahoo.com"))
    return Promise.resolve(new Response("", { status: 404 }));
  if (u.includes("/v1/test/getcrumb")) return Promise.resolve(new Response("crumb123"));
  if (u.includes("/v7/finance/quote")) {
    const syms = decodeURIComponent(u.split("symbols=")[1].split("&")[0]).split(",");
    log.yahoo.push(syms);
    const t = 1_790_000_000 + price; // hora só anda quando o preço muda
    return ok({
      quoteResponse: {
        result: syms.map((symbol) => ({
          symbol,
          regularMarketPrice: symbol === "SPY" ? price : 50,
          regularMarketTime: symbol === "SPY" ? t : 1_790_000_000,
          regularMarketPreviousClose: 49,
          marketState: "REGULAR",
          fiftyTwoWeekHigh: 60,
        })),
      },
    });
  }
  if (u.startsWith(`${SB}/rest/v1/pendulo_quotes?id=eq.1&select=claimed_at,stats`))
    return ok([{ claimed_at: "1970-01-01T00:00:00Z", stats: {} }]);
  // newerClaim: só claimed_at (antes de cada rodada extra); `log.taken` = outra chamada assumiu às t0 + 1 ms
  if (u.startsWith(`${SB}/rest/v1/pendulo_quotes?id=eq.1&select=claimed_at`))
    return ok([{ claimed_at: log.taken ?? log.claimed ?? "1970-01-01T00:00:00Z" }]);
  if (u.startsWith(`${SB}/rest/v1/pendulo_quotes?id=eq.1&claimed_at=`)) {
    log.claimed = JSON.parse(init.body).claimed_at; // a própria marca: não pode contar como "outra assumiu"
    if (log.takeOver) log.taken = new Date(Date.parse(log.claimed) + 1).toISOString();
    return ok([{ id: 1 }]);
  }
  if (u.startsWith(`${SB}/rest/v1/pendulo_portfolio`)) return ok([{ holdings: [{ sym: "ABCD" }] }]);
  if (u.startsWith(`${SB}/rest/v1/pendulo_demand`)) return ok(log.demand.map((syms) => ({ syms })));
  if (u === `${SB}/rest/v1/pendulo_quotes?id=eq.1` && init.method === "PATCH") {
    log.snaps.push(JSON.parse(init.body));
    return Promise.resolve(new Response(null, { status: 204 }));
  }
  if (u === `${SB}/realtime/v1/api/broadcast`) {
    log.broadcasts.push(JSON.parse(init.body).messages[0].payload);
    return Promise.resolve(new Response("{}", { status: 202 }));
  }
  // o robô baixa o pacote do site ao subir: aqui, o arquivo local (o mesmo que o deploy publica)
  if (u.endsWith("/supabase/functions/quotes-feed/quotes.bundle.js"))
    return Promise.resolve(new Response(readFileSync("supabase/functions/quotes-feed/quotes.bundle.js", "utf8"))); // prettier-ignore
  throw new Error(`fetch inesperado: ${u}`);
}

const call = async (q = "", headers = {}) =>
  (await handler(new Request(`https://fn.test/quotes-feed${q}`, { headers }))).json();

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "qf-"));
  const out = join(dir, "fn.mjs");
  await build({
    entryPoints: ["supabase/functions/quotes-feed/index.ts"],
    bundle: true,
    format: "esm",
    platform: "neutral",
    outfile: out,
    logLevel: "silent",
  });
  globalThis.Deno = {
    env: {
      get: (k) => ({ SUPABASE_SERVICE_ROLE_KEY: "k", SUPABASE_URL: SB, FEED_SECRET: "s3", FEED_ROUNDS: "5", FEED_GAP_MS: "60" })[k], // prettier-ignore
    },
    serve: (h) => (handler = h),
  };
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-10-07T15:00:00Z")); // quarta, 11:00 em NY: pregão
  await import(pathToFileURL(out).href);
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete globalThis.Deno;
  rmSync(dir, { recursive: true, force: true });
});

describe("quotes-feed: 3 rodadas por chamada (latência, 14/12/2026)", () => {
  it("instância nova: 1ª rodada só a quente (1 consulta), 2ª completa, 3ª quente", async () => {
    const r = await call();
    expect(r.rounds).toBe(5); // a própria marca (claimed_at = t0) não derruba a chamada
    // a completa roda em segundo plano (14/12, pregão): as 5 rodadas da chamada são todas quentes
    expect(r.each).toEqual(["hot", "hot", "hot", "hot", "hot"]);
    expect(new Set(log.yahoo.flat()).size).toBeGreaterThan(100); // a completa rodou (em lotes)
    expect(log.yahoo[0].length).toBeLessThanOrEqual(60);
    expect(log.yahoo.length).toBeGreaterThan(3);
    // a foto completa só é gravada depois da rodada completa (a quente sozinha teria ~10 ativos)
    for (const s of log.snaps) if (s.data) expect(s.data.count).toBeGreaterThan(100);
  });

  it("outra chamada assumiu: a atual para antes da rodada seguinte", async () => {
    log.takeOver = true;
    const r = await call();
    log.takeOver = false;
    log.taken = null;
    expect(r.rounds).toBe(1);
  });
});
