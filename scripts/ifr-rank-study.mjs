// Backtest da Nota de entrada e do stop por intensidade (10/12/2026, pedido do usuário). Modo sombra.
// Dados: barras de 5 min do Yahoo (range=60d, só pregão regular), os mesmos 20 ativos de scripts/rsi-study.mjs.
// Regras REGISTRADAS em 10/12/2026 ANTES de rodar (não reajustar pesos/limites pelo resultado):
//  P1 (a nota ordena?): em cada barra fechada, sem olhar o futuro, calcula entryScore (assets/ifr-rank.js) com a
//     mesma linha da tela (leitura, estado confirmado da máquina, ✅, divergência, preço vs 3 barras atrás).
//     Faixas ≥ 70 / 55–69 / 35–54 / < 35. Retorno de COMPRA em 30 e 60 min (6/12 barras, dentro do pregão) menos o
//     retorno médio de todas as barras do mesmo ativo e horizonte (sorteio). Aprovado se ≥ 70 tiver excesso > 0 E
//     maior que < 35 em desenvolvimento (2/3 iniciais dos pregões) E validação (1/3 final), com n ≥ 30.
//  P2 (entrada operável): compra no fechamento da barra em que a nota cruza para ≥ 70 (vinha < 70), no máximo uma
//     posição aberta por ativo. Saída pelo stop ou no fechamento do pregão. Custo = BTG (roundTrip, US$ 10.000) +
//     spread 0,02% e slippage 0,01% por lado. Stops comparados no MESMO conjunto de entradas:
//       S-fixo: máxima desde a entrada − 2 ATR (k fixo);  S-int: suggestStop (assets/ifr-stop.js), k pela leitura.
//     Stop inicial = entrada − k × ATR. Execução no stop (ou na abertura da barra, se abriu abaixo). Stop recalculado
//     no fechamento de cada barra, vale a partir da seguinte. Aprovado S-int se média líquida por operação > S-fixo
//     em dev E validação. Resultado em p.p. por operação e US$ numa ordem de US$ 10.000.
// Uso: node scripts/ifr-rank-study.mjs [--cache pasta]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { nyClock } from "../assets/sessions.js";
import { rsiFrame } from "../assets/rsi-calc.js";
import { rsiRead } from "../assets/rsi-scores.js";
import { stepState } from "../assets/rsi-state.js";
import { divSignal } from "../assets/rsi-divergence.js";
import { rsiEntry } from "../assets/watch-rsi4.js";
import { liveMove } from "../assets/rsi-live.js";
import { entryScore } from "../assets/ifr-rank.js";
import { suggestStop } from "../assets/ifr-stop.js";
import { roundTrip } from "../assets/broker-costs.js";

const ROOT = new URL("../", import.meta.url);
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");
const SYMS = ["SPY", "QQQ", "IWM", "TQQQ", "SOXL", "NVDA", "AAPL", "MSFT", "AMZN", "META", "TSLA", "AMD", "XLK", "XLF", "XLE", "SMH", "ARKK", "GLD", "TLT", "SQQQ"]; // prettier-ignore
const NOTIONAL = 10_000;
const COST = roundTrip("long", NOTIONAL / 100, 100, { spread: 0.0002, slip: 0.0001 }).total / NOTIONAL; // prettier-ignore
const HZ = [6, 12];
const WINDOW_DAYS = 6;
const WARM_DAYS = 4;
const BANDS = [["≥70", 70, 101], ["55–69", 55, 70], ["35–54", 35, 55], ["<35", -1, 35]]; // prettier-ignore

async function fetchBars(sym) {
  const f = CACHE ? `${CACHE}/${sym}_rsi5m.json` : null;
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
    if (![q.high[i], q.low[i], q.close[i]].every((y) => y > 0)) return;
    out.t.push(t);
    out.o.push(q.open?.[i] > 0 ? q.open[i] : q.close[i]);
    out.h.push(q.high[i]);
    out.l.push(q.low[i]);
    out.c.push(q.close[i]);
    out.v.push(q.volume[i] ?? 0);
  });
  if (f && out.t.length) await writeFile(f, JSON.stringify(out));
  return out;
}

function sessions(b) {
  const out = [];
  let cur = null;
  for (let i = 0; i < b.t.length; i++) {
    const { date, min } = nyClock(b.t[i] * 1000);
    if (min < 570 || min >= 960) continue;
    const g = Math.round(Date.parse(`${date}T00:00:00Z`) / 1000 + min * 60 - b.t[i]);
    if (cur?.date !== date) out.push((cur = { date, t: [], o: [], h: [], l: [], c: [], v: [] }));
    for (const k of ["o", "h", "l", "c", "v"]) cur[k].push(b[k][i]);
    cur.t.push(b.t[i] + g);
  }
  return out.filter((d) => d.t.length >= 70);
}

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

/** Anda um ativo barra a barra: devolve as barras avaliadas { day, i, score, rets, atr, read, st }. */
function walk(ss) {
  const bars = [];
  let sm = null;
  for (let d = WARM_DAYS; d < ss.length; d++) {
    const lo = Math.max(0, d - WINDOW_DAYS + 1);
    const cat = { t: [], o: [], h: [], l: [], c: [], v: [], g: 0 };
    for (let k = lo; k <= d; k++) for (const key of ["t", "o", "h", "l", "c", "v"]) cat[key].push(...ss[k][key]); // prettier-ignore
    const off = ss.slice(lo, d).reduce((s, x) => s + x.t.length, 0);
    const day = ss[d];
    const dayBars = [];
    for (let i = 0; i < day.t.length; i++) {
      const n = off + i + 1;
      const win = { t: cat.t.slice(0, n), o: cat.o.slice(0, n), h: cat.h.slice(0, n), l: cat.l.slice(0, n), c: cat.c.slice(0, n), v: cat.v.slice(0, n), g: 0 }; // prettier-ignore
      const nowS = day.t[i] + 300;
      const read = rsiRead({ m5: rsiFrame(win, "m5", nowS), m15: rsiFrame(win, "m15", nowS), m60: rsiFrame(win, "m60", nowS) }); // prettier-ignore
      sm = stepState(sm, read, nowS * 1000).next;
      const st = sm?.st ?? null;
      let atr = null;
      if (n >= 14) {
        let s = 0;
        for (let k = n - 14; k < n; k++) s += cat.h[k] - cat.l[k];
        atr = s / 14;
      }
      let score = null;
      if (read.ok) {
        const live = liveMove(day.c[i], cat.c.slice(Math.max(0, n - 4), n - 1), atr);
        score = entryScore({ read, sm: { st }, entry: !!rsiEntry(read)?.ok, div: divSignal(read), live }).score; // prettier-ignore
      }
      const rets = {};
      for (const hz of HZ) if (i + hz < day.t.length) rets[hz] = day.c[i + hz] / day.c[i] - 1;
      dayBars.push({ i, score, rets, atr, read, st });
    }
    bars.push({ date: day.date, day, list: dayBars });
  }
  return bars;
}

/** Simula as entradas (nota cruza ≥ 70) com um tipo de stop. */
function trades(bars, mode) {
  const out = [];
  for (const { date, day, list } of bars) {
    let pos = null;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (pos) {
        const o = day.o[i];
        const exitPx = o <= pos.stop ? o : day.l[i] <= pos.stop ? pos.stop : null;
        if (exitPx != null) {
          out.push({ date, r: exitPx / pos.px - 1 - COST, why: "stop" });
          pos = null;
          continue;
        }
        pos.high = Math.max(pos.high, day.h[i]);
        if (b.atr > 0) {
          const kf = mode === "fix" ? 2 : typeof mode === "number" ? mode : null;
          const s = kf != null ? { stop: Math.max(pos.stop, pos.high - kf * b.atr) } : suggestStop({ high: pos.high, atr: b.atr, cur: pos.stop, read: b.read, st: b.st }); // prettier-ignore
          pos.stop = s.stop;
        }
        if (i === list.length - 1) {
          out.push({ date, r: day.c[i] / pos.px - 1 - COST, why: "fechamento" });
          pos = null;
        }
        continue;
      }
      const prev = list[i - 1]?.score;
      if (b.score >= 70 && prev != null && prev < 70 && b.atr > 0 && i < list.length - 2) {
        const k = mode === "fix" ? 2 : typeof mode === "number" ? mode : suggestStop({ high: day.c[i], atr: b.atr, read: b.read, st: b.st }).k; // prettier-ignore
        pos = { px: day.c[i], high: day.c[i], stop: day.c[i] - k * b.atr };
      }
    }
  }
  return out;
}

const pp = (x) => (x == null ? "–" : `${(x * 100).toFixed(3).replace(".", ",")}`);

async function main() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const all = {};
  for (const s of SYMS) {
    try {
      const ss = sessions(await fetchBars(s));
      all[s] = walk(ss);
      process.stderr.write(`${s} ${ss.length} pregões\n`);
    } catch (e) {
      process.stderr.write(`${s} sem dados: ${e.message}\n`);
    }
  }
  const dates = [...new Set(Object.values(all).flatMap((b) => b.map((x) => x.date)))].sort();
  const cut = dates[Math.floor((dates.length * 2) / 3)];
  const part = (d) => (d < cut ? "dev" : "val");
  // P1
  const p1 = { dev: {}, val: {} };
  for (const bars of Object.values(all)) {
    const ref = {};
    for (const hz of HZ) ref[hz] = mean(bars.flatMap((x) => x.list.map((b) => b.rets[hz]).filter(Number.isFinite))); // prettier-ignore
    for (const { date, list } of bars)
      for (const b of list) {
        if (b.score == null) continue;
        const band = BANDS.find(([, lo, hi]) => b.score >= lo && b.score < hi)[0];
        for (const hz of HZ) if (Number.isFinite(b.rets[hz])) ((p1[part(date)][band] ??= {})[hz] ??= []).push(b.rets[hz] - ref[hz]); // prettier-ignore
      }
  }
  const p1o = {};
  for (const p of ["dev", "val"]) for (const [band] of BANDS) for (const hz of HZ) { const a = p1[p][band]?.[hz] ?? []; ((p1o[p] ??= {})[band] ??= {})[hz] = { n: a.length, ex: mean(a), hit: a.length ? a.filter((x) => x > 0).length / a.length : null }; } // prettier-ignore
  const p1ok = ["dev", "val"].every((p) => HZ.some((hz) => { const t = p1o[p]["≥70"][hz], b = p1o[p]["<35"][hz]; return t.n >= 30 && t.ex > 0 && t.ex > b.ex; })); // prettier-ignore
  // P2
  const p2 = {};
  for (const mode of ["fix", "int"]) {
    const tr = Object.values(all).flatMap((b) => trades(b, mode));
    for (const p of ["dev", "val", "all"]) {
      const a = tr.filter((t) => p === "all" || part(t.date) === p).map((t) => t.r);
      ((p2[mode] ??= {})[p] = { n: a.length, mean: mean(a), hit: a.length ? a.filter((x) => x > 0).length / a.length : null, usd: a.length ? mean(a) * NOTIONAL : null, stops: tr.filter((t) => (p === "all" || part(t.date) === p) && t.why === "stop").length }); // prettier-ignore
    }
  }
  // EXPLORATÓRIO (adendo de 10/12/2026, depois de ver P2): stop fixo mais largo, 4 e 6 ATR de 5 min. Mesmo período =
  // não decide nada; serve para orientar o teste em pregões novos.
  const wide = {};
  for (const k of [4, 6]) {
    const tr = Object.values(all).flatMap((b) => trades(b, k));
    for (const p of ["dev", "val"]) { const a = tr.filter((t) => part(t.date) === p).map((t) => t.r); (wide[k] ??= {})[p] = { n: a.length, mean: mean(a), hit: a.length ? a.filter((x) => x > 0).length / a.length : null, stops: tr.filter((t) => part(t.date) === p && t.why === "stop").length }; } // prettier-ignore
  }
  const p2ok = ["dev", "val"].every((p) => p2.int[p].mean > p2.fix[p].mean);
  const res = {
    at: new Date().toISOString(),
    period: [dates[0], dates.at(-1)],
    cut,
    syms: Object.keys(all).length,
    cost: COST,
    p1: p1o,
    p1ok,
    p2,
    p2ok,
  };
  await writeFile(new URL("data/ifr-rank-study.json", ROOT), JSON.stringify(res, null, 1));
  const L = [`# Estudo da Nota de entrada e do stop por intensidade (IFR)`, ``, `Gerado por \`scripts/ifr-rank-study.mjs\` em ${res.at.slice(0, 10)}. Regras registradas no cabeçalho do script antes de rodar. Modo sombra.`, ``, `Período ${res.period[0]} a ${res.period[1]} (barras de 5 min do Yahoo, pregão regular), ${res.syms} ativos; desenvolvimento antes de ${cut}, validação a partir dele. Custo por operação ${pp(COST)} p.p. (BTG em US$ 10.000 + spread + slippage).`, ``, `## P1 — a nota ordena o retorno de compra? (excesso sobre o sorteio, p.p.)`, ``, `| Parte | Faixa | n | 30 min | acerto | 60 min | acerto |`, `|---|---|---|---|---|---|---|`]; // prettier-ignore
  for (const p of ["dev", "val"]) for (const [band] of BANDS) { const x = p1o[p][band]; L.push(`| ${p} | ${band} | ${x[6].n} | ${pp(x[6].ex)} | ${x[6].hit == null ? "–" : Math.round(x[6].hit * 100) + "%"} | ${pp(x[12].ex)} | ${x[12].hit == null ? "–" : Math.round(x[12].hit * 100) + "%"} |`); } // prettier-ignore
  L.push(``, `**P1 ${p1ok ? "APROVADA" : "REPROVADA"}** pela regra registrada.`, ``, `## P2 — comprar quando a nota cruza 70, stop fixo × stop por intensidade (líquido de custo)`, ``, `| Stop | Parte | operações | média p.p. | US$ em 10 mil | acerto | saídas no stop |`, `|---|---|---|---|---|---|---|`); // prettier-ignore
  for (const m of ["fix", "int"]) for (const p of ["dev", "val", "all"]) { const x = p2[m][p]; L.push(`| ${m === "fix" ? "fixo 2 ATR" : "intensidade"} | ${p} | ${x.n} | ${pp(x.mean)} | ${x.usd == null ? "–" : x.usd.toFixed(2)} | ${x.hit == null ? "–" : Math.round(x.hit * 100) + "%"} | ${x.stops} |`); } // prettier-ignore
  L.push(``, `**Stop por intensidade ${p2ok ? "APROVADO" : "REPROVADO"}** contra o fixo pela regra registrada (melhor nas duas metades).`, ``, `Não reajustar pesos nem k pelo resultado deste período; validar com pregões novos.`, ``, `## Exploratório (adendo, mesmo período: não decide)`, ``, `Stop fixo mais largo, mesmas entradas (nota cruza 70):`, ``, `| Stop | Parte | operações | média p.p. | acerto | saídas no stop |`, `|---|---|---|---|---|---|`); // prettier-ignore
  for (const k of [4, 6]) for (const p of ["dev", "val"]) { const x = wide[k][p]; L.push(`| fixo ${k} ATR | ${p} | ${x.n} | ${pp(x.mean)} | ${x.hit == null ? "–" : Math.round(x.hit * 100) + "%"} | ${x.stops} |`); } // prettier-ignore
  await writeFile(new URL("docs/ESTUDO-IFR-NOTA.md", ROOT), L.join("\n") + "\n");
  console.log(L.join("\n"));
}

main();
