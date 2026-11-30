// Diário que só cresce do identificador de tendência curta (assets/trend-id.js), para validar com pregões NOVOS o
// resultado de docs/ESTUDO-TENDENCIA-CURTA.md (estudo até 25/11/2026). Mesmas regras do estudo, sem reajuste:
// a cada 30 min (10:30–15:00 NY) lê o regime das últimas 3 h e mede os 60 min seguintes; custo 0,10%; referência =
// a mesma aposta em 20 horas sorteadas do ativo. Só grava pregões depois do corte e nunca reescreve um dia já gravado.
// → data/trend-journal.json. Roda no workflow train-model.yml. Material educacional; não é recomendação.
import { readFile, writeFile } from "node:fs/promises";
import { bars, baseRet, events } from "./trend-study.mjs";

const ROOT = new URL("../", import.meta.url);
const FILE = new URL("data/trend-journal.json", ROOT);
const CUTOFF = "2026-11-25"; // último pregão do estudo
const r5 = (x) => Math.round(x * 1e5) / 1e5;

/** Resumo de uma regra no diário. Veredito só com ≥ 20 pregões novos. */
export function summarize(days, rule) {
  const xs = Object.values(days)
    .flat()
    .filter((x) => x.r === rule);
  const nd = Object.values(days).filter((d) => d.some((x) => x.r === rule)).length;
  if (!xs.length) return { n: 0, days: 0 };
  const m = (f) => (100 * xs.reduce((a, x) => a + f(x), 0)) / xs.length;
  const out = { n: xs.length, days: nd, net: m((x) => x.n), edge: m((x) => x.n - x.b), win: (100 * xs.filter((x) => x.n > 0).length) / xs.length }; // prettier-ignore
  out.verdict = nd < 20 ? "coletando" : out.edge > 0.05 ? "confirma" : "não confirma";
  return out;
}

export function mergeDays(prev, evs, today) {
  const days = { ...prev };
  for (const e of evs) {
    if (e.day <= CUTOFF || e.day >= today || prev[e.day]) continue; // só pregões novos e encerrados; nunca reescreve
    (days[`~${e.day}`] ??= []).push({ s: e.sym, r: e.rule, d: e.bet, n: r5(e.net), b: r5(e.base) });
  }
  for (const k of Object.keys(days))
    if (k.startsWith("~")) ((days[k.slice(1)] = days[k]), delete days[k]);
  return days;
}

async function main() {
  const prev = await readFile(FILE, "utf8")
    .then(JSON.parse)
    .catch(() => ({ days: {} }));
  const syms = JSON.parse(await readFile(new URL("data/accel-watch.json", ROOT), "utf8")).syms;
  const evs = [];
  for (const s of syms) {
    try {
      const b = await bars(s);
      if (b.c.length < 300) continue;
      for (const e of events(s, b)) evs.push({ ...e, base: baseRet(b, e) });
    } catch {
      /* sem dados */
    }
  }
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const days = mergeDays(prev.days ?? {}, evs, today);
  const out = { updated: new Date().toISOString(), cutoff: CUTOFF, T1: summarize(days, "T1"), T2: summarize(days, "T2"), days }; // prettier-ignore
  await writeFile(FILE, JSON.stringify(out));
  console.log(JSON.stringify({ T1: out.T1, T2: out.T2 }));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
