// Estudo do motor de tendência forte de 1–2 h (assets/strong-trend.js) — pedido do usuário em 01/12/2026.
// Dados: barras de 5 min do Yahoo (60 pregões, o máximo grátis), só pregão regular, watchlist do usuário
// (data/accel-watch.json) + SPY, QQQ, TQQQ, SQQQ, SOXL, SOXS. Os 14 primeiros pregões só aquecem o perfil de ruído.
// Regras REGISTRADAS em 01/12/2026, ANTES de rodar (não mexer depois do resultado):
//   Entrada: nas barras que fecham às :00 e :30, de 10:00 a 14:30 NY, quando o nível é "forte" (força ≥ 70, fora da
//   faixa de ruído e do lado do VWAP), no preço de fechamento da barra, na direção da tendência. Um sinal por ativo por
//   checagem; nova entrada no mesmo ativo só depois de sair da anterior.
//   S60 = sai em 60 min. SST = stop móvel (o mais próximo entre VWAP e borda da faixa, refeito a cada barra; fechou do
//   outro lado, sai no fechamento) com teto de 120 min e nunca depois das 15:55.
//   Custo 0,10% ida e volta (também mostrado com 0,20%, spread de alavancado pequeno).
//   Referência = a mesma direção em checagens sorteadas do mesmo ativo (deriva do ativo no período).
//   Aprova se: ganho líquido − referência > 0,05 p.p. por operação, bootstrap por pregão p < 0,025 (2 saídas,
//   Bonferroni), positivo nas duas metades do período e ≥ 150 operações.
// Adendo REGISTRADO em 01/12/2026, depois da 1ª rodada (FORTE reprovado) e ANTES de rodar a regra nova: uma única
//   regra extra, inteira do artigo de Zarattini-Aziz-Barbon (nada escolhido com os nossos dados): "ZAB" = fora da faixa
//   de ruído E do lado do VWAP, sem a nota; mesmas checagens, saídas, custo e referência. Com 3 regras de entrada × 2
//   saídas, o corte vira p < 0,05 ÷ 6 ≈ 0,0083 para ZAB (e não muda o veredito do FORTE).
// Uso: node scripts/strong-trend-study.mjs [--cache pasta]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { STRONG, noiseProfile, regularSessions, strongTrend } from "../assets/strong-trend.js";
import { nyClock } from "../assets/sessions.js";

const ROOT = new URL("../", import.meta.url);
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");
const COST = 0.001;
export const EXTRA = ["SPY", "QQQ", "TQQQ", "SQQQ", "SOXL", "SOXS"];

export async function bars(sym) {
  const f = CACHE ? `${CACHE}/${sym}_st5m.json` : null;
  if (f) {
    try {
      return JSON.parse(await readFile(f, "utf8"));
    } catch {
      /* baixa */
    }
  }
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=5m&range=60d`, { headers: { "User-Agent": "Mozilla/5.0" } }); // prettier-ignore
  const x = (await r.json())?.chart?.result?.[0];
  const q = x?.indicators?.quote?.[0];
  const out = { t: [], o: [], h: [], l: [], c: [], v: [] };
  (x?.timestamp ?? []).forEach((t, i) => {
    const v = [q.open[i], q.high[i], q.low[i], q.close[i]];
    if (!v.every((y) => y > 0)) return;
    out.t.push(t);
    out.o.push(v[0]);
    out.h.push(v[1]);
    out.l.push(v[2]);
    out.c.push(v[3]);
    out.v.push(q.volume[i] ?? 0);
  });
  if (f) await writeFile(f, JSON.stringify(out));
  return out;
}

const sub = (d, n) => ({ t: d.t.slice(0, n), o: d.o.slice(0, n), h: d.h.slice(0, n), l: d.l.slice(0, n), c: d.c.slice(0, n), v: d.v.slice(0, n) }); // prettier-ignore

/** Todas as checagens de um ativo: { day, min, rd, fwd60, sst } (sst = retorno com stop móvel). */
export function checks(sym, b, after = "") {
  const ss = regularSessions(b);
  const out = [];
  for (let di = STRONG.days; di < ss.length; di++) {
    const d = ss[di];
    if (d.date <= after) continue;
    const prof = noiseProfile(ss.slice(di - STRONG.days, di));
    const pc = ss[di - 1].c.at(-1);
    let busyUntil = -1;
    let busyZ = -1;
    for (let i = 0; i < d.c.length; i++) {
      const min = nyClock(d.t[i] * 1000).min + 5; // fechamento da barra
      if (min < 600 || min > 870 || min % 30 !== 0) continue;
      const rd = strongTrend(sub(d, i + 1), prof, pc);
      if (!rd) continue;
      const j60 = d.t.findIndex((t) => t >= d.t[i] + 3600);
      const fwd60 = j60 > 0 ? d.c[j60] / d.c[i] - 1 : null;
      // stop móvel
      let exitPx = null;
      for (let j = i + 1; j < d.c.length; j++) {
        const late = d.t[j] >= d.t[i] + 7200 || nyClock(d.t[j] * 1000).min + 5 >= 955;
        const r = strongTrend(sub(d, j + 1), prof, pc);
        const stop = r && r.dir === rd.dir ? r.stop : null;
        const hit = stop == null || (rd.dir > 0 ? d.c[j] < stop : d.c[j] > stop);
        if (hit || late || j === d.c.length - 1) {
          exitPx = d.c[j];
          break;
        }
      }
      const sst = exitPx ? exitPx / d.c[i] - 1 : null;
      out.push({ sym, day: d.date, min, i, rd: { level: rd.level, dir: rd.dir, score: rd.score, zab: rd.zab }, fwd60, sst, free: i > busyUntil, freeZ: i > busyZ }); // prettier-ignore
      if (rd.level === "forte") busyUntil = i + 12;
      if (rd.zab) busyZ = i + 12;
    }
  }
  return out;
}

function boot(trades, key, B = 2000) {
  const days = [...new Set(trades.map((t) => t.day))];
  const by = Object.fromEntries(days.map((d) => [d, trades.filter((t) => t.day === d).map((t) => t[key])])); // prettier-ignore
  const m = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const obs = m(trades.map((t) => t[key]));
  let le = 0;
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  for (let b = 0; b < B; b++) {
    const pick = [];
    for (let k = 0; k < days.length; k++) pick.push(...by[days[Math.floor(rnd() * days.length)]]);
    if (m(pick) <= 0) le++;
  }
  return { mean: obs, p: le / B };
}

export function evaluate(all, cost = COST) {
  // deriva por ativo (referência): média de fwd em todas as checagens do ativo
  const drift = {};
  for (const k of ["fwd60", "sst"]) {
    drift[k] = {};
    for (const c of all) {
      if (c[k] == null) continue;
      (drift[k][c.sym] ??= []).push(c[k]);
    }
    for (const s in drift[k])
      drift[k][s] = drift[k][s].reduce((a, b) => a + b, 0) / drift[k][s].length;
  }
  const res = {};
  for (const [name, k] of [
    ["S60", "fwd60"],
    ["SST", "sst"],
  ]) {
    for (const lvl of ["forte", "formando", "zab"]) {
      const tr = all
        .filter((c) => (lvl === "zab" ? c.rd.zab && c.freeZ : c.rd.level === lvl && c.free) && c[k] != null)
        .map((c) => ({ day: c.day, net: c.rd.dir * c[k] - cost, ex: c.rd.dir * (c[k] - drift[k][c.sym]) - cost, win: c.rd.dir * c[k] > cost })); // prettier-ignore
      if (!tr.length) continue;
      const days = [...new Set(tr.map((t) => t.day))].sort();
      const half = days[Math.floor(days.length / 2)];
      const m = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
      const b = boot(tr, "ex");
      const h1 = m(tr.filter((t) => t.day < half).map((t) => t.ex));
      const h2 = m(tr.filter((t) => t.day >= half).map((t) => t.ex));
      res[`${name}.${lvl}`] = {
        n: tr.length,
        net: m(tr.map((t) => t.net)),
        edge: b.mean,
        p: b.p,
        h1,
        h2,
        hit: tr.filter((t) => t.win).length / tr.length,
        approved: lvl !== "formando" && b.mean > 0.0005 && b.p < (lvl === "zab" ? 0.05 / 6 : 0.025) && h1 > 0 && h2 > 0 && tr.length >= 150, // prettier-ignore
      };
    }
  }
  return res;
}

async function main() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const watch = JSON.parse(await readFile(new URL("data/accel-watch.json", ROOT), "utf8")).syms;
  const syms = [...new Set([...watch, ...EXTRA])];
  const all = [];
  const used = [];
  for (const s of syms) {
    try {
      const c = checks(s, await bars(s));
      if (c.length) (all.push(...c), used.push(s));
    } catch (e) {
      console.error(s, e.message);
    }
  }
  const days = [...new Set(all.map((c) => c.day))].sort();
  const out = {
    generated: new Date().toISOString(),
    syms: used,
    period: [days[0], days.at(-1)],
    days: days.length,
    checks: all.length,
    strongShare: all.filter((c) => c.rd.level === "forte").length / Math.max(1, all.length),
    cost10: evaluate(all, 0.001),
    cost20: evaluate(all, 0.002),
  };
  await writeFile(new URL("data/strong-trend-study.json", ROOT), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
