// Estudo do identificador de tendência curta (assets/trend-id.js) na watchlist do usuário (data/accel-watch.json):
// barras de 5 min do Yahoo (60 pregões, o máximo), só pregão regular. A cada 30 min (10:30–15:00 NY) lê o regime das
// últimas 3 h (36 barras) e mede o retorno dos 60 min seguintes NA DIREÇÃO prevista.
// Regras REGISTRADAS em 30/11/2026, antes de rodar:
//   T1 "tendência" → aposta na continuação (dir = sinal do t);   T2 "reversão" (VR ≤ 0,9) → aposta contra a última
//   hora. Custo 0,10% ida e volta. Referência = mesma aposta em horas sorteadas do mesmo ativo (deriva do ativo).
//   Aprova a regra se: ganho médio líquido − referência > 0,05 p.p., bootstrap por pregão p < 0,025 (2 regras,
//   Bonferroni), vale nas duas metades e ≥ 150 operações. Uso: node scripts/trend-study.mjs [--cache pasta]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { TREND, trendRead } from "../assets/trend-id.js";
import { nyClock } from "../assets/sessions.js";

const ROOT = new URL("../", import.meta.url);
const CACHE = process.argv.includes("--cache")
  ? process.argv[process.argv.indexOf("--cache") + 1]
  : null;
const COST = 0.001;
const H = 12; // 60 min

export async function bars(sym) {
  const f = CACHE ? `${CACHE}/${sym}_5m.json` : null;
  if (f) {
    try {
      return JSON.parse(await readFile(f, "utf8"));
    } catch {
      /* baixa */
    }
  }
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=5m&range=60d`, { headers: { "User-Agent": "Mozilla/5.0" } }); // prettier-ignore
  const x = (await r.json())?.chart?.result?.[0];
  const out = { t: [], c: [] };
  (x?.timestamp ?? []).forEach((t, i) => {
    const c = x.indicators.quote[0].close[i];
    if (c > 0) (out.t.push(t), out.c.push(c));
  });
  if (f) await writeFile(f, JSON.stringify(out));
  return out;
}

export function events(sym, b) {
  const out = [];
  for (let i = TREND.n + 12; i < b.c.length - H; i++) {
    const { min, date } = nyClock(b.t[i] * 1000);
    if (min < 630 || min > 900 || min % 30 !== 0) continue;
    if (nyClock(b.t[i + H] * 1000).date !== date) continue;
    const day0 = nyClock(b.t[i - TREND.n] * 1000).date;
    if (day0 !== date) continue; // janela inteira dentro do pregão de hoje
    const rd = trendRead(b.c.slice(0, i + 1));
    if (!rd) continue;
    const fwd = b.c[i + H] / b.c[i] - 1;
    const last1h = b.c[i] / b.c[i - 12] - 1;
    const bet =
      rd.regime === "tendência" ? rd.dir : rd.regime === "reversão" ? -Math.sign(last1h) : 0;
    if (!bet) continue;
    out.push({
      sym,
      day: date,
      rule: rd.regime === "tendência" ? "T1" : "T2",
      bet,
      net: bet * fwd - COST,
      i,
    });
  }
  return out;
}

export function baseRet(b, ev) {
  let seed = ev.i * 31 + 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let s = 0;
  for (let k = 0; k < 20; k++) {
    const i = Math.floor(rnd() * (b.c.length - H - 1));
    s += ev.bet * (b.c[i + H] / b.c[i] - 1) - COST;
  }
  return s / 20;
}

function boot(xs, B = 2000) {
  const days = [...new Set(xs.map((x) => x.day))];
  const by = new Map(days.map((d) => [d, xs.filter((x) => x.day === d)]));
  let seed = 5;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let le = 0;
  for (let b = 0; b < B; b++) {
    let s = 0;
    let n = 0;
    for (let k = 0; k < days.length; k++) for (const x of by.get(days[Math.floor(rnd() * days.length)])) ((s += x.net - x.base), n++); // prettier-ignore
    if (s / n <= 0.0005) le++;
  }
  return Math.round((le / B) * 1000) / 1000;
}

async function main() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const syms = JSON.parse(await readFile(new URL("data/accel-watch.json", ROOT), "utf8")).syms;
  const ev = [];
  for (const s of syms) {
    try {
      const b = await bars(s);
      if (b.c.length < 1500) continue;
      for (const e of events(s, b)) ev.push({ ...e, base: baseRet(b, e) });
    } catch {
      /* sem dados */
    }
  }
  const days = [...new Set(ev.map((x) => x.day))].sort();
  const half = days[Math.floor(days.length / 2)];
  const st = (xs) => ({
    n: xs.length,
    net: (100 * xs.reduce((a, x) => a + x.net, 0)) / Math.max(1, xs.length),
    edge: (100 * xs.reduce((a, x) => a + x.net - x.base, 0)) / Math.max(1, xs.length),
    win: (100 * xs.filter((x) => x.net > 0).length) / Math.max(1, xs.length),
  });
  const res = {};
  for (const rule of ["T1", "T2"]) {
    const xs = ev.filter((x) => x.rule === rule);
    const a = st(xs);
    const h1 = st(xs.filter((x) => x.day < half));
    const h2 = st(xs.filter((x) => x.day >= half));
    const p = boot(xs);
    res[rule] = { ...a, h1: h1.edge, h2: h2.edge, p, pass: a.edge > 0.05 && p < 0.025 && h1.edge > 0 && h2.edge > 0 && a.n >= 150 }; // prettier-ignore
  }
  const out = { generated: new Date().toISOString(), params: TREND, days: days.length, first: days[0], last: days.at(-1), rules: res }; // prettier-ignore
  await writeFile(new URL("data/trend-study.json", ROOT), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out.rules));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
