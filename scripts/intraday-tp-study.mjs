// Estudo "entrar cedo, sair no alvo no mesmo dia" (11/12/2026, pedido do usuário: "teste a assertividade do modelo
// exaustivamente pra checar se posso tomar decisão de investimento em cima das indicações; meu propósito é identificar
// tendências cedo, entrar com grande valor e sair no intraday depois de lucrar um determinado valor"). Modo sombra:
// não muda tela, aviso nem regra.
// Regras REGISTRADAS em 11/12/2026, ANTES de rodar (não ajustar pelo resultado):
//   Dados: Yahoo v8 chart, 5 min com pré/pós, range 60d, 40 ativos (os 20 de rsi-study + 20 voláteis/alavancados).
//   Motor do app refeito barra a barra sem olhar o futuro (igual a rsi-silent-study: janela de 5 pregões,
//   rsiFramesOf/rsiRead/stepState/screenAt), só nas barras do PREGÃO regular (máquina de estados sem pré/pós).
//   Sinais (evento = passa de falso a verdadeiro na barra fechada):
//     BUY  "O que fazer" = comprar (tone buy, com a trava do preço);   ENT  ✅ ponto de entrada;
//     HOT  divergência altista forte/confirmada;                       R70  nota de entrada ≥ 70;
//     TRD  tendência curta de alta (trendRead: |t| ≥ 2, VR ≥ 1,1, t > 0, 36 barras de hoje; o sinal "aprovado");
//     ORB  rompimento da máxima dos 30 min iniciais (referência clássica de "tendência cedo", não é do app).
//   Entrada: fechamento da barra do sinal, entre 9h35 e 15h00 de NY. Saída no mesmo dia: alvo +TP% (máxima toca),
//   stop −SL% (mínima toca; se os dois na mesma barra, conta o STOP) ou fechamento das 16h. Grade TP 0,25/0,5/1/2% ×
//   SL 0,25/0,5/1%/sem stop. Nova entrada do mesmo sinal/ativo só depois de sair. Custo = rsi-silent-study (BTG,
//   US$ 10.000, spread 0,02% + slippage 0,01% por lado; em lote grande o custo real é maior).
//   Sorteio = mesma regra de saída entrando em TODAS as barras 9h35–15h00 do mesmo ativo (média por ativo).
//   Excesso = r − sorteio do ativo. p = t unilateral de (excesso − custo) > 0 e também de (r − custo) > 0 (lucro
//   líquido absoluto). Bonferroni por 6 sinais × 16 saídas = 96. Desenvolvimento = 2/3 iniciais dos pregões,
//   validação = 1/3. APROVADO = na mesma saída, dev E validação: lucro líquido > 0 e excesso > custo com p Bonferroni
//   < 0,05 e n ≥ 30.
// Uso: node scripts/intraday-tp-study.mjs [--cache pasta]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { nyClock, sessionInfo } from "../assets/sessions.js";
import { rsiFramesOf } from "../assets/rsi-calc.js";
import { rsiRead } from "../assets/rsi-scores.js";
import { stepState } from "../assets/rsi-state.js";
import { entryScore } from "../assets/ifr-rank.js";
import { trendRead } from "../assets/trend-id.js";
import { liveMove } from "../assets/rsi-live.js";
import { COST, extSessions, screenAt, tTest } from "./rsi-silent-study.mjs";
import { SYMS as BASE } from "./rsi-study.mjs";

const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");
const EXTRA = ["GOOGL", "NFLX", "AVGO", "COIN", "PLTR", "MU", "CRM", "ORCL", "UBER", "SHOP", "MSTR", "TSM", "BA", "JPM", "XOM", "UPRO", "TNA", "LABU", "NVDL", "TSLL"]; // prettier-ignore
export const SYMS = [...BASE, ...EXTRA];
export const SIGS = ["BUY", "ENT", "HOT", "R70", "TRD", "ORB"];
export const TPS = [0.0025, 0.005, 0.01, 0.02];
export const SLS = [0.0025, 0.005, 0.01, null];
const W0 = 575; // 9h35
const W1 = 900; // 15h00

async function fetchBars(sym) {
  const f = CACHE ? `${CACHE}/${sym}_rsix5m_60d.json` : null;
  if (f) {
    try {
      return JSON.parse(await readFile(f, "utf8"));
    } catch {
      /* baixa */
    }
  }
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=5m&range=60d&includePrePost=true`, { headers: { "User-Agent": "Mozilla/5.0" } }); // prettier-ignore
  const x = (await r.json())?.chart?.result?.[0];
  const q = x?.indicators?.quote?.[0];
  const out = { t: [], o: [], h: [], l: [], c: [], v: [] };
  (x?.timestamp ?? []).forEach((t, i) => {
    if (![q.high[i], q.low[i], q.close[i]].every((y) => y > 0)) return;
    out.t.push(t);
    out.o.push(q.open?.[i] > 0 ? q.open[i] : null);
    out.h.push(q.high[i]);
    out.l.push(q.low[i]);
    out.c.push(q.close[i]);
    out.v.push(q.volume?.[i] ?? 0);
  });
  if (f && out.t.length) await writeFile(f, JSON.stringify(out));
  return out;
}

/** Saída de uma entrada no fechamento da barra i (barras do pregão de um dia). Puro. */
export function exitAt(b, i, tp, sl) {
  const px = b.c[i];
  for (let k = i + 1; k < b.c.length; k++) {
    if (sl != null && b.l[k] <= px * (1 - sl)) return { r: -sl, k, why: "stop" };
    if (b.h[k] >= px * (1 + tp)) return { r: tp, k, why: "alvo" };
  }
  return { r: b.c.at(-1) / px - 1, k: b.c.length - 1, why: "fech" };
}

/** Sinais por barra do pregão de cada dia (motor do app refeito sem olhar o futuro). */
function signals(days) {
  const out = [];
  let sm = null;
  const prev = {};
  for (let d = 4; d < days.length; d++) {
    const cat = { t: [], o: [], h: [], l: [], c: [], v: [], s: [], g: 0 };
    for (let k = d - 4; k <= d; k++) for (const key of Object.keys(cat)) if (key !== "g") cat[key].push(...days[k][key]); // prettier-ignore
    const off = cat.t.length - days[d].t.length;
    const day = days[d];
    const reg = { t: [], h: [], l: [], c: [], min: [], ev: [] };
    let orbHi = -Infinity;
    for (let i = 0; i < day.t.length; i++) {
      if (day.s[i] !== "reg") continue;
      const min = Math.round((day.t[i] % 86400) / 60);
      const n = off + i + 1;
      const win = { g: 0 };
      for (const key of ["t", "o", "h", "l", "c", "v", "s"]) win[key] = cat[key].slice(0, n);
      const nowS = day.t[i] + 300;
      const frames = rsiFramesOf(win, null, nowS, { regular: true, ext: false });
      const read = frames ? rsiRead(frames) : { ok: false };
      if (read.ok && !read.stale) sm = stepState(sm, read, nowS * 1000).next;
      const sc = screenAt(read, frames, sm);
      const live = read.ok ? liveMove(read.price, frames?.m5?.closed?.c, read.ctx?.atr ?? null) : null; // prettier-ignore
      const rank = entryScore({ read, sm, entry: sc.entry, div: sc.div, live }).score;
      reg.t.push(day.t[i]);
      reg.h.push(day.h[i]);
      reg.l.push(day.l[i]);
      reg.c.push(day.c[i]);
      reg.min.push(min);
      const tr = trendRead(reg.c);
      if (min < 600) orbHi = Math.max(orbHi, day.h[i]);
      const now = {
        BUY: sc.todo?.tone === "buy",
        ENT: !!sc.entry,
        HOT: !!sc.div?.hot && (sc.div?.dir ?? 0) > 0,
        R70: rank != null && rank >= 70,
        TRD: tr?.regime === "tendência" && tr.t > 0,
        ORB: min >= 600 && day.c[i] > orbHi,
      };
      const ev = [];
      for (const s of SIGS) {
        if (now[s] && !prev[s] && min >= W0 && min <= W1) ev.push(s);
        prev[s] = now[s];
      }
      reg.ev.push(ev);
    }
    if (reg.c.length >= 60) out.push({ date: day.date, ...reg });
  }
  return out;
}

const key = (tp, sl) => `TP ${(tp * 100).toFixed(2)}% · SL ${sl == null ? "—" : (sl * 100).toFixed(2) + "%"}`; // prettier-ignore

async function main() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const now = nyClock(Date.now());
  const done = (date) => date < now.date || (date === now.date && now.min >= sessionInfo(date).postEnd + 5); // prettier-ignore
  const data = {};
  for (let k = 0; k < SYMS.length; k += 5)
    await Promise.all(
      SYMS.slice(k, k + 5).map(async (s) => {
        try {
          const days = extSessions(await fetchBars(s)).filter((d) => done(d.date) && d.s.filter((x) => x === "reg").length >= 60); // prettier-ignore
          if (days.length >= 10) data[s] = signals(days);
        } catch {
          /* sem dados */
        }
      }),
    );
  const syms = Object.keys(data);
  const dates = [...new Set(syms.flatMap((s) => data[s].map((d) => d.date)))].sort();
  const cut = dates[Math.floor((dates.length * 2) / 3)];
  const cells = SIGS.length * TPS.length * SLS.length;
  const res = [];
  for (const tp of TPS)
    for (const sl of SLS) {
      // sorteio por ativo
      const base = {};
      for (const s of syms) {
        let sum = 0;
        let n = 0;
        for (const b of data[s]) for (let i = 0; i < b.c.length; i++) if (b.min[i] >= W0 && b.min[i] <= W1) { sum += exitAt(b, i, tp, sl).r; n++; } // prettier-ignore
        base[s] = n ? sum / n : 0;
      }
      const baseAll = syms.reduce((a, s) => a + base[s], 0) / syms.length;
      for (const sig of SIGS) {
        const tr = { dev: [], val: [] };
        for (const s of syms)
          for (const b of data[s]) {
            let busy = -1;
            for (let i = 0; i < b.c.length; i++) {
              if (i <= busy || !b.ev[i].includes(sig)) continue;
              const x = exitAt(b, i, tp, sl);
              busy = x.k;
              (b.date < cut ? tr.dev : tr.val).push({ r: x.r, ex: x.r - base[s], why: x.why, min: (x.k - i) * 5 }); // prettier-ignore
            }
          }
        const part = (a) => {
          const ex = tTest(a.map((x) => x.ex));
          const net = tTest(a.map((x) => x.r));
          return {
            n: a.length,
            win: a.length ? a.filter((x) => x.r - COST > 0).length / a.length : null,
            alvo: a.length ? a.filter((x) => x.why === "alvo").length / a.length : null,
            net: a.length ? a.reduce((q, x) => q + x.r, 0) / a.length - COST : null,
            ex: ex.mean,
            pEx: Math.min(1, (ex.p ?? 1) * cells),
            pNet: Math.min(1, (net.p ?? 1) * cells),
            pSkill: Math.min(
              1,
              (tTest(
                a.map((x) => x.ex),
                0,
              ).p ?? 1) * cells,
            ), // excesso > 0 sem custo
            mins: a.length ? a.reduce((q, x) => q + x.min, 0) / a.length : null,
          };
        };
        const dev = part(tr.dev);
        const val = part(tr.val);
        const ok = (p) => p.n >= 30 && p.net > 0 && p.ex > COST && p.pEx < 0.05;
        res.push({ sig, exit: key(tp, sl), tp, sl, base: baseAll - COST, dev, val, all: part([...tr.dev, ...tr.val]), pass: ok(dev) && ok(val) }); // prettier-ignore
      }
    }
  const out = { ran_at: new Date().toISOString(), period: [dates[0], dates.at(-1)], days: dates.length, cut, assets: syms, cost: COST, cells, results: res }; // prettier-ignore
  await writeFile(new URL("../data/intraday-tp-study.json", import.meta.url), JSON.stringify(out));
  console.log(`${syms.length} ativos, ${dates.length} pregões (${dates[0]}–${dates.at(-1)}), custo ${(COST * 100).toFixed(3)}%`); // prettier-ignore
  const pct = (x) => (x == null ? "–" : (x * 100).toFixed(3) + "%");
  for (const r of res.sort((a, b) => (b.all.net ?? -9) - (a.all.net ?? -9)).slice(0, 30))
    console.log(`${r.pass ? "✔" : " "} ${r.sig} ${r.exit} n=${r.all.n} líq ${pct(r.all.net)} exc ${pct(r.all.ex)} acerto ${pct(r.all.win)} | dev ${pct(r.dev.net)} val ${pct(r.val.net)} | sorteio ${pct(r.base)}`); // prettier-ignore
}

if (import.meta.url === `file://${process.argv[1]}`) main();
