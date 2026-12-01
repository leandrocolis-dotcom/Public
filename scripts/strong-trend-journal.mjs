// Diário que só cresce do motor de tendência forte (assets/strong-trend.js), para validar com pregões NOVOS o estudo
// de docs/ESTUDO-TENDENCIA-FORTE.md (corte 30/11/2026). Mesmas regras do estudo, sem reajuste: checagens :00/:30 de
// 10:00 a 14:30 NY, regras FORTE e ZAB, saídas 60 min e stop móvel, custo 0,10%. Sem referência do dia (a deriva do
// próprio dia já contém a tendência que o motor tenta pegar): o diário mede o ganho líquido puro. Só calcula pregões depois do último gravado e nunca reescreve um dia. → data/strong-trend-journal.json.
// Roda no workflow fechamento.yml. Material educacional; não é recomendação.
import { readFile, writeFile } from "node:fs/promises";
import { EXTRA, bars, checks } from "./strong-trend-study.mjs";

const ROOT = new URL("../", import.meta.url);
const FILE = new URL("data/strong-trend-journal.json", ROOT);
export const CUTOFF = "2026-11-30";
const COST = 0.001;
const r5 = (x) => Math.round(x * 1e5) / 1e5;

/** Operações de um dia a partir das checagens. */
export function tradesOf(cs) {
  const out = [];
  for (const c of cs)
    for (const [rule, ok] of [
      ["FORTE", c.rd.level === "forte" && c.free],
      ["ZAB", c.rd.zab && c.freeZ],
    ]) {
      if (!ok) continue;
      for (const [ex, k] of [
        ["S60", "fwd60"],
        ["SST", "sst"],
      ])
        if (c[k] != null) out.push({ s: c.sym, r: `${rule}.${ex}`, n: r5(c.rd.dir * c[k] - COST) });
    }
  return out;
}

/** Resumo por regra; veredito só com ≥ 20 pregões novos. */
export function summarize(days, rule) {
  const xs = Object.values(days)
    .flat()
    .filter((x) => x.r === rule);
  const nd = Object.values(days).filter((d) => d.some((x) => x.r === rule)).length;
  if (!xs.length) return { n: 0, days: 0, verdict: "coletando" };
  const m = (f) => (100 * xs.reduce((a, x) => a + f(x), 0)) / xs.length;
  const out = { n: xs.length, days: nd, net: m((x) => x.n), win: (100 * xs.filter((x) => x.n > 0).length) / xs.length }; // prettier-ignore
  out.verdict = nd < 20 ? "coletando" : out.net > 0.05 ? "confirma" : "não confirma";
  return out;
}

async function main() {
  const prev = await readFile(FILE, "utf8")
    .then(JSON.parse)
    .catch(() => ({ days: {} }));
  const days = prev.days ?? {};
  const last = Object.keys(days).sort().at(-1) ?? CUTOFF;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const watch = JSON.parse(await readFile(new URL("data/accel-watch.json", ROOT), "utf8")).syms;
  const byDay = {};
  for (const s of [...new Set([...watch, ...EXTRA])]) {
    try {
      for (const c of checks(s, await bars(s), last > CUTOFF ? last : CUTOFF))
        if (c.day < today) (byDay[c.day] ??= []).push(c);
    } catch {
      /* sem dados */
    }
  }
  for (const [d, cs] of Object.entries(byDay)) if (!days[d]) days[d] = tradesOf(cs);
  const rules = ["FORTE.S60", "FORTE.SST", "ZAB.S60", "ZAB.SST"];
  const out = { updated: new Date().toISOString(), cutoff: CUTOFF, ...Object.fromEntries(rules.map((r) => [r, summarize(days, r)])), days }; // prettier-ignore
  await writeFile(FILE, JSON.stringify(out));
  console.log(JSON.stringify(Object.fromEntries(rules.map((r) => [r, out[r]]))));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
