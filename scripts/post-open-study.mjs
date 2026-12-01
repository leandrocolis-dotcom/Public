// Estudo da coluna "Tendência" da Watchlist (assets/post-open-trend.js) — pedido do usuário em 01/12/2026.
// Dados: barras de 5 min do Yahoo (60 pregões, o máximo grátis), só pregão regular, watchlist do usuário
// (data/accel-watch.json) + SPY, QQQ, TQQQ, SQQQ, SOXL, SOXS.
// Regras REGISTRADAS em 01/12/2026, ANTES de rodar (não mexer depois do resultado):
//   Checagens: barras que fecham às :00 e :30, de 10:30 a 15:00 NY; entrada no fechamento da barra, comprado.
//   R1 = ▲ (preço acima da mínima de 9h30–10h E acima do preço de 30 min atrás).
//   R2 = ▲ com a mínima da abertura preservada (depois das 10h o preço nunca furou a mínima dos 30 min iniciais).
//   Saídas: S60 = 60 min depois; FEC = fechamento do pregão (barra das 15h55). Nova entrada no mesmo ativo só depois
//   de sair da anterior (por saída).
//   Custo 0,10% ida e volta. Referência = retorno médio de TODAS as checagens do mesmo ativo com a mesma saída (deriva).
//   Aprova se: líquido − referência > 0,05 p.p. por operação, bootstrap por pregão p < 0,05 ÷ 4 = 0,0125
//   (2 regras × 2 saídas, Bonferroni), positivo nas duas metades do período e ≥ 150 operações.
//   Informativo (não aprova nada): ▼ comprado (deveria perder) e a diferença ▲ − ▼.
// Adendo REGISTRADO em 01/12/2026, depois da 1ª rodada (reprovada) e ANTES de rodar: o usuário pediu as janelas de
//   10 min, 20 min e 1 h para o "subindo" (--mom 2, 4 e 12 barras; 30 min = 6 é a rodada original). Mesmas checagens,
//   regras, saídas, custo e referência. Com 4 janelas × 2 regras × 2 saídas, o corte das janelas novas vira
//   p < 0,05 ÷ 16 ≈ 0,0031 (a rodada de 30 min mantém o veredito já publicado).
// Uso: node scripts/post-open-study.mjs [--cache pasta] [--mom barras]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { regularSessions } from "../assets/strong-trend.js";
import { postOpenTrend } from "../assets/post-open-trend.js";
import { nyClock } from "../assets/sessions.js";
import { EXTRA, bars } from "./strong-trend-study.mjs";

const ROOT = new URL("../", import.meta.url);
const COST = 0.001;
const MIN_EXCESS = 0.0005;
const argv = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const MOM = Number(argv("--mom") ?? 6);
const P_CUT = MOM === 6 ? 0.05 / 4 : 0.05 / 16;

const sub = (d, n) => ({
  t: d.t.slice(0, n),
  h: d.h.slice(0, n),
  l: d.l.slice(0, n),
  c: d.c.slice(0, n),
});

/** Checagens de um pregão: [{ min, i, rd, r60, rFec }] com retornos brutos de compra no fechamento da barra i. */
export function dayChecks(d, momBars = 6) {
  const out = [];
  const last = d.c.length - 1;
  const closeMin = nyClock(d.t[last] * 1000).min + 5;
  if (closeMin < 955) return out; // pregão encurtado: fora
  for (let i = 0; i < d.c.length; i++) {
    const min = nyClock(d.t[i] * 1000).min + 5;
    if (min < 630 || min > 900 || min % 30 !== 0) continue;
    const rd = postOpenTrend(sub(d, i + 1), null, momBars);
    if (!rd) continue;
    const j60 = d.t.findIndex((t) => t >= d.t[i] + 3600);
    out.push({
      min,
      i,
      j60,
      rd,
      r60: j60 > 0 ? d.c[j60] / d.c[i] - 1 : null,
      rFec: d.c[last] / d.c[i] - 1,
      last,
    });
  }
  return out;
}

function boot(rows, B = 4000) {
  const byDay = new Map();
  for (const r of rows) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r.x]);
  const days = [...byDay.values()];
  let le = 0;
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let b = 0; b < B; b++) {
    let s = 0;
    let n = 0;
    for (let k = 0; k < days.length; k++) {
      const v = days[Math.floor(rnd() * days.length)];
      for (const x of v) s += x;
      n += v.length;
    }
    if (n && s / n <= 0) le++;
  }
  return le / B;
}

const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

function summarize(trades, mid) {
  const ex = trades.map((t) => t.x);
  const h1 = trades.filter((t) => t.day < mid).map((t) => t.x);
  const h2 = trades.filter((t) => t.day >= mid).map((t) => t.x);
  return {
    n: trades.length,
    gross: avg(trades.map((t) => t.r)),
    net: avg(trades.map((t) => t.r - COST)),
    excess: avg(ex),
    win: trades.length ? trades.filter((t) => t.r - COST > 0).length / trades.length : null,
    h1: avg(h1),
    h2: avg(h2),
    p: trades.length ? boot(trades) : null,
  };
}

async function main() {
  const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
  if (arg("--cache")) await mkdir(arg("--cache"), { recursive: true });
  const watch = JSON.parse(await readFile(new URL("data/accel-watch.json", ROOT), "utf8")).syms;
  const syms = [...new Set([...watch, ...EXTRA])];
  const all = {}; // sym -> [{ day, checks }]
  for (let k = 0; k < syms.length; k += 8) {
    await Promise.all(
      syms.slice(k, k + 8).map(async (s) => {
        try {
          const ss = regularSessions(await bars(s));
          all[s] = ss.map((d) => ({ day: d.date, checks: dayChecks(d, MOM) }));
        } catch {
          /* ativo sem dados */
        }
      }),
    );
  }
  const days = [...new Set(Object.values(all).flatMap((x) => x.map((d) => d.day)))].sort();
  const mid = days[Math.floor(days.length / 2)];
  const rules = {
    R1: (rd) => rd.dir > 0,
    R2: (rd) => rd.dir > 0 && rd.held,
    DN: (rd) => rd.dir < 0,
  };
  const res = {};
  const byTime = {};
  for (const exit of ["S60", "FEC"]) {
    const key = exit === "S60" ? "r60" : "rFec";
    for (const [rid, pass] of Object.entries(rules)) {
      const trades = [];
      for (const [s, ds] of Object.entries(all)) {
        const allR = ds.flatMap((d) => d.checks.map((c) => c[key])).filter((x) => x != null);
        const ref = avg(allR);
        if (ref == null) continue;
        for (const d of ds) {
          let busy = -1;
          for (const c of d.checks) {
            if (c.i < busy || c[key] == null || !pass(c.rd)) continue;
            trades.push({ sym: s, day: d.day, min: c.min, r: c[key], x: c[key] - COST - ref });
            busy = exit === "S60" ? c.j60 : c.last + 1;
          }
        }
      }
      res[`${rid}_${exit}`] = summarize(trades, mid);
      if (rid === "R1") {
        const t = {};
        for (const tr of trades) (t[tr.min] ??= []).push(tr.x);
        byTime[exit] = Object.fromEntries(Object.entries(t).map(([m, xs]) => [`${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`, { n: xs.length, excess: avg(xs) }])); // prettier-ignore
      }
    }
  }
  const verdict = (r) => r.n >= 150 && r.excess > MIN_EXCESS && r.p < P_CUT && r.h1 > 0 && r.h2 > 0;
  for (const k of ["R1_S60", "R1_FEC", "R2_S60", "R2_FEC"]) res[k].approved = verdict(res[k]);
  const out = {
    ran_at: new Date().toISOString(),
    period: [days[0], days.at(-1)],
    days: days.length,
    assets: Object.keys(all).length,
    cost: COST,
    momMin: MOM * 5,
    pCut: P_CUT,
    rules: "ver cabeçalho de scripts/post-open-study.mjs",
    results: res,
    byTimeR1: byTime,
  };
  await writeFile(
    new URL(
      MOM === 6 ? "data/post-open-study.json" : `data/post-open-study-${MOM * 5}m.json`,
      ROOT,
    ),
    JSON.stringify(out, null, 1),
  );
  console.log(JSON.stringify(out, null, 1));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
