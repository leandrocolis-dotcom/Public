// Estudo de sensibilidade à latência (13/12/2026, pedido do usuário: "um robô mais rápido melhora o resultado?").
// Modo sombra: não muda tela, aviso nem regra.
// Regras REGISTRADAS em 13/12/2026, ANTES de rodar (não ajustar pelo resultado):
//   Dados: Yahoo 5 min, 60 dias, pregão regular, os 40 ativos de intraday-tp-study (mesmo cache do candle-reversal-study).
//   Sinais (evento = passa de falso a verdadeiro na barra FECHADA i; o sinal só é conhecido em i):
//     TRD  tendência curta de alta (trendRead de assets/trend-id.js: |t| ≥ 2, VR ≥ 1,1, t > 0, 36 barras do dia) — o único
//          sinal com habilidade em docs/ESTUDO-ENTRADA-ALVO.md;
//     ORB  fechamento rompe a máxima dos 30 min iniciais (1º rompimento do dia; referência clássica).
//   Entrada com atraso k ∈ {0, 1, 2, 3} barras (0, 5, 10, 15 min) = preço de fechamento da barra i + k; saída FIXA no
//   fechamento da barra i + 6 (30 min depois do sinal). Só entradas entre 9h50 e 15h00 com a saída no mesmo dia.
//   Sorteio do atraso k = média de TODAS as barras da mesma janela com a mesma regra de saída, por ativo.
//   Excesso(k) = retorno do evento − sorteio(k). Custo ida e volta = COST do rsi-silent-study.
//   Leitura: inclinação do excesso por minuto de atraso (regressão sobre os 4 pontos) e a perda extrapolada para 15 s
//   (latência atual do app) e 1 s (robô dedicado): perda(15 s → 1 s) = inclinação × (14 s ÷ 60), SUPONDO decaimento
//   linear dentro da barra (limite: sem barras de 1 min não se mede abaixo de 5 min).
//   Pergunta decisiva: o excesso em k = 0 supera o custo? Se não, latência menor não cria vantagem (nada a acelerar).
// Uso: node scripts/latency-study.mjs [--cache pasta]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { nyClock } from "../assets/sessions.js";
import { trendRead } from "../assets/trend-id.js";
import { COST, tTest } from "./rsi-silent-study.mjs";
import { SYMS } from "./intraday-tp-study.mjs";

const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");
const HZ = 6;
const KS = [0, 1, 2, 3];
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

async function fetchBars(sym) {
  const f = CACHE ? `${CACHE}/${sym}_candle5m_60d.json` : null;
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
  const out = { t: [], o: [], h: [], l: [], c: [] };
  (x?.timestamp ?? []).forEach((t, i) => {
    if (![q.open[i], q.high[i], q.low[i], q.close[i]].every((y) => y > 0)) return;
    const { min } = nyClock(t * 1000);
    if (min < 570 || min >= 960) return;
    out.t.push(t);
    out.o.push(q.open[i]);
    out.h.push(q.high[i]);
    out.l.push(q.low[i]);
    out.c.push(q.close[i]);
  });
  if (f && out.t.length) await writeFile(f, JSON.stringify(out));
  return out;
}

/** Retorno de entrar em i + k (fechamento) e sair em i + HZ; null se cruzar o dia. */
export const retAt = (b, meta, i, k) =>
  i + HZ < b.c.length && meta[i + HZ].date === meta[i].date ? b.c[i + HZ] / b.c[i + k] - 1 : null;

/** Regressão simples y = a + b x (b = inclinação). */
export function slope(xs, ys) {
  const mx = mean(xs);
  const my = mean(ys);
  let n = 0;
  let d = 0;
  xs.forEach((x, i) => {
    n += (x - mx) * (ys[i] - my);
    d += (x - mx) ** 2;
  });
  return d > 0 ? n / d : null;
}

export async function run() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const ev = { TRD: KS.map(() => []), ORB: KS.map(() => []) };
  for (const sym of SYMS) {
    const b = await fetchBars(sym);
    if (b.t.length < 500) continue;
    const meta = b.t.map((t) => nyClock(t * 1000));
    const base = KS.map(() => []);
    const evs = { TRD: [], ORB: [] };
    let prevTrd = false;
    let orbDone = null;
    let orbHi = -Infinity;
    let day = null;
    for (let i = 0; i < b.c.length - HZ; i++) {
      const m = meta[i];
      if (m.date !== day) {
        day = m.date;
        prevTrd = false;
        orbHi = -Infinity;
        orbDone = null;
      }
      if (m.min < 600) orbHi = Math.max(orbHi, b.h[i]); // 9h30–9h55 = 6 barras
      const dayStart = i - meta.slice(0, i + 1).filter((x) => x.date === m.date).length + 1;
      let trd = false;
      const idx = i - dayStart + 1;
      if (idx >= 37) {
        const r = trendRead(b.c.slice(i - 36, i + 1));
        trd = !!r && r.dir > 0;
      }
      const inWin = m.min >= 590 && m.min <= 900;
      const rets = KS.map((k) => (inWin ? retAt(b, meta, i, k) : null));
      if (rets[0] != null) KS.forEach((k, j) => rets[j] != null && base[j].push(rets[j]));
      if (inWin && rets[0] != null) {
        if (trd && !prevTrd) evs.TRD.push({ i, rets });
        if (m.min >= 600 && orbDone !== m.date && b.c[i] > orbHi && Number.isFinite(orbHi)) {
          orbDone = m.date;
          evs.ORB.push({ i, rets });
        }
      }
      prevTrd = trd;
    }
    const bm = base.map(mean);
    for (const s of ["TRD", "ORB"]) for (const e of evs[s]) KS.forEach((k, j) => e.rets[j] != null && ev[s][j].push(e.rets[j] - bm[j])); // prettier-ignore
  }
  const out = {};
  for (const s of ["TRD", "ORB"]) {
    const rows = KS.map((k, j) => ({ delayMin: k * 5, ...tTest(ev[s][j], COST) }));
    const sl = slope(
      rows.map((r) => r.delayMin),
      rows.map((r) => r.mean),
    );
    out[s] = { rows, slopePerMin: sl, lossVs15s: sl != null ? -sl * (14 / 60) : null };
  }
  return { generated: new Date().toISOString().slice(0, 10), cost: COST, hz: HZ, out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await run();
  await writeFile(
    new URL("../data/latency-study.json", import.meta.url),
    JSON.stringify(res, null, 1),
  );
  const pc = (x) => (x == null ? "–" : (x * 100).toFixed(3) + "%");
  console.log(`custo ida e volta ${pc(res.cost)}`);
  for (const [s, o] of Object.entries(res.out)) {
    console.log(s);
    for (const r of o.rows) console.log(`  atraso ${String(r.delayMin).padStart(2)} min  n=${r.n}  excesso ${pc(r.mean)}  p(excesso>custo)=${r.p?.toFixed(3)}`); // prettier-ignore
    console.log(
      `  inclinação ${pc(o.slopePerMin)}/min · ganho de ir de 15 s a 1 s ≈ ${pc(o.lossVs15s)} por operação`,
    );
  }
}
