// Estudo da aceleração unificada (assets/accel.js) na watchlist do usuário: barras de 60 min do Yahoo de ~2 anos
// (só o pregão regular, para custo e liquidez reais), cada ativo pelo próprio preço (é o que se compra).
// Operação: entra no fechamento da barra em que U cruza +40; sai no fechamento da 1ª barra com U < 0 ou depois de
// 14 barras. Custo 0,10% ida e volta (spread de ETF alavancado); teste de estresse com 0,20%.
// Referência: para cada operação, 20 entradas sorteadas no MESMO ativo, em horas do mesmo período, com a MESMA
// duração (tira a tendência do ativo: muito ETF inverso cai no longo prazo por decaimento).
// Regras REGISTRADAS em 30/11/2026, antes de rodar, no teste (último 1/3 dos pregões):
//   (a) retorno médio por operação, líquido de 0,10%, > referência sorteada + 0,10 p.p.;
//   (b) bootstrap por pregão p < 0,05 para (a); (c) vale também no treino; (d) ≥ 200 operações no teste.
// 2ª rodada (REGISTRADA em 30/11/2026 antes de rodar, depois de a regra de 60 min perder para o sorteio):
//   D1 = a mesma regra no DIÁRIO (fast 5, slow 20, vol 60, saída em até 10 pregões), como na literatura de aceleração;
//   P1 = recuo de quem ganha força, em 60 min: vL ≥ 0,15 σ/barra e U volta a ficar ≥ 0 depois de ter estado ≤ −40
//        nas últimas 6 barras; mesma saída (U < 0 depois de ter subido acima de 0, ou 14 barras).
//   Bonferroni nas 2: p < 0,025. Demais regras iguais.
// 3ª rodada (REGISTRADA antes de rodar; confirma o achado do estudo de velocidade de 2 anos, "queda muito rápida
// repica"): F1 = comprar quando U cruza para BAIXO de −40 (desaceleração forte), sair quando U volta ≥ 0 ou em
// 14 barras, em 60 min. Família com 4 testes: Bonferroni p < 0,0125.
// → data/accel-study.json + docs/ESTUDO-ACELERACAO.md. Uso: node scripts/accel-study.mjs [--cache pasta]
// Material educacional; não é recomendação de investimento.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { ACC, accelSeries } from "../assets/accel.js";
import { nyClock } from "../assets/sessions.js";

const ROOT = new URL("../", import.meta.url);
const arg = (k) => (process.argv.indexOf(k) > 0 ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");
const COST = 0.001;
const VARIANT = arg("--variant") ?? "h1"; // h1 (1ª rodada) | d1 | p1 | f1
const P = VARIANT === "d1" ? { ...ACC, fast: 5, slow: 20, vol: 60, maxBars: 10 } : ACC;

async function bars(sym) {
  const f = CACHE
    ? `${CACHE}/${sym.replace(/[^A-Za-z0-9]/g, "_")}_${VARIANT === "d1" ? "1d" : "60m"}.json`
    : null;
  if (f) {
    try {
      return JSON.parse(await readFile(f, "utf8"));
    } catch {
      /* baixa */
    }
  }
  const iv = VARIANT === "d1" ? "1d&range=5y" : "60m&range=730d";
  const u = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${iv}`;
  const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const x = (await r.json())?.chart?.result?.[0];
  const out = { t: [], c: [] };
  (x?.timestamp ?? []).forEach((t, i) => {
    const c = x.indicators.quote[0].close[i];
    if (c > 0) (out.t.push(t), out.c.push(c));
  });
  if (f) await writeFile(f, JSON.stringify(out));
  return out;
}

async function watchSyms() {
  const j = JSON.parse(await readFile(new URL("data/accel-watch.json", ROOT), "utf8"));
  return j.syms.filter((s) => /^[A-Z]{1,5}$/.test(s));
}

function trades(sym, b) {
  const S = accelSeries(b.c, P);
  const out = [];
  for (let i = 1; i < b.c.length - 1; i++) {
    const a = S[i];
    const pv = S[i - 1];
    if (!a || !pv) continue;
    const enter =
      VARIANT === "f1"
        ? a.U <= -40 && pv.U > -40
        : VARIANT === "p1"
          ? a.vL >= 0.15 &&
            a.U >= 0 &&
            pv.U < 0 &&
            S.slice(Math.max(0, i - 6), i).some((x) => x && x.U <= -40)
          : a.U >= P.enter && pv.U < P.enter && a.vS > 0;
    if (!enter) continue;
    let j = i + 1;
    const done = (x) => (VARIANT === "f1" ? (x?.U ?? 0) >= 0 : (x?.U ?? 0) < P.exit);
    while (j < b.c.length - 1 && j - i < P.maxBars && !done(S[j])) j++;
    out.push({
      sym,
      i,
      j,
      day: nyClock(b.t[i] * 1000).date,
      ret: b.c[j] / b.c[i] - 1,
      bars: j - i,
    });
    i = j; // sem sobreposição no mesmo ativo
  }
  return out;
}

function baseline(b, tr, k = 20) {
  // sorteio determinístico: horas do mesmo ativo, mesma duração
  let seed = tr.i * 7919 + tr.j;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let s = 0;
  let n = 0;
  for (let q = 0; q < k; q++) {
    const i = 130 + Math.floor(rnd() * Math.max(1, b.c.length - 140 - tr.bars));
    const j = i + tr.bars;
    if (b.c[i] > 0 && b.c[j] > 0) ((s += b.c[j] / b.c[i] - 1), n++);
  }
  return n ? s / n : 0;
}

function stats(xs) {
  if (!xs.length) return { n: 0 };
  const m = (k) => xs.reduce((a, x) => a + x[k], 0) / xs.length;
  return {
    n: xs.length,
    net: m("net") * 100,
    base: m("base") * 100,
    edge: (m("net") - m("base")) * 100,
    win: (100 * xs.filter((x) => x.net > 0).length) / xs.length,
    bars: m("bars"),
  };
}
function boot(xs, B = 2000) {
  const days = [...new Set(xs.map((x) => x.day))];
  const by = new Map(days.map((d) => [d, xs.filter((x) => x.day === d)]));
  let seed = 3;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let le = 0;
  for (let b = 0; b < B; b++) {
    let s = 0;
    let n = 0;
    for (let k = 0; k < days.length; k++)
      for (const x of by.get(days[Math.floor(rnd() * days.length)])) ((s += x.net - x.base), n++);
    if (s / n <= 0.001) le++;
  }
  return Math.round((le / B) * 1000) / 1000;
}

async function main() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const syms = await watchSyms();
  const all = [];
  const miss = [];
  for (const s of syms) {
    try {
      const b = await bars(s);
      if (b.c.length < (VARIANT === "d1" ? 200 : 400)) continue;
      for (const tr of trades(s, b)) all.push({ ...tr, net: tr.ret - COST, net2: tr.ret - 2 * COST, base: baseline(b, tr) }); // prettier-ignore
    } catch {
      miss.push(s);
    }
  }
  const days = [...new Set(all.map((x) => x.day))].sort();
  const cut = days[Math.floor((days.length * 2) / 3)];
  const train = all.filter((x) => x.day < cut);
  const test = all.filter((x) => x.day >= cut);
  const T = stats(test);
  const p = boot(test);
  const rules = { a: T.edge > 0.1, b: p < 0.05, c: stats(train).edge > 0.1, d: T.n >= 200 };
  const bySym = Object.entries(Object.groupBy(test, (x) => x.sym))
    .map(([s, xs]) => ({ sym: s, ...stats(xs) }))
    .filter((x) => x.n >= 5)
    .sort((a, b) => b.edge - a.edge);
  const out = {
    generated: new Date().toISOString(),
    params: ACC,
    syms: syms.length,
    missing: miss,
    cut,
    first: days[0],
    last: days.at(-1),
    train: stats(train),
    test: T,
    stress: stats(test.map((x) => ({ ...x, net: x.net2 }))),
    p,
    rules,
    approved: Object.values(rules).every(Boolean),
    best: bySym.slice(0, 10),
    worst: bySym.slice(-10),
  };
  out.variant = VARIANT;
  const prev = await readFile(new URL("data/accel-study.json", ROOT), "utf8")
    .then(JSON.parse)
    .catch(() => ({}));
  await writeFile(
    new URL("data/accel-study.json", ROOT),
    JSON.stringify({ ...prev, [VARIANT]: out }, null, 1),
  );
  console.log(JSON.stringify({ n: all.length, train: out.train, test: T, stress: out.stress, p, rules, approved: out.approved, miss: miss.length })); // prettier-ignore
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
