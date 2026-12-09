// Estudo F1 da Carteira › Alocação (aloc-v1): estágios + stop de catástrofe × comprar e segurar, por ETF alavancado
// comprado da base data/hist (2 anos). Uso: node scripts/alloc-study.mjs → docs/ESTUDO-ALOCACAO.md + data/alloc-study.json
// LIMITES (escritos no relatório): só 2 anos e um regime; sem barras de 60 min na base, então S1/S2 usam fechamentos
// DIÁRIOS no lugar das barras de 60 min; gatilho no fechamento executa na abertura seguinte; stop de catástrofe
// executa no dia em que a mínima toca, ao menor entre abertura e stop (gap); sem recompra (F4 desligada).
import fs from "node:fs";
import { ETF_CATALOG } from "../assets/ls-etfs.js";
import { parseHistCsv } from "../assets/ls-input.js";
import { evalPosition, freshAsset, params, stageOrder } from "../assets/alloc-engine.js";
import { exitCost } from "../assets/broker-costs.js";

const P = params();
const START = 200; // MM200 do índice precisa de 200 pregões
const CAP = 10_000;
const load = (s) => (fs.existsSync(`data/hist/${s}.csv`) ? parseHistCsv(fs.readFileSync(`data/hist/${s}.csv`, "utf8")) : null); // prettier-ignore

function stats(eq) {
  let peak = eq[0];
  let mdd = 0;
  for (const v of eq) {
    peak = Math.max(peak, v);
    mdd = Math.max(mdd, 1 - v / peak);
  }
  const yrs = eq.length / 252;
  const cagr = (eq.at(-1) / eq[0]) ** (1 / yrs) - 1;
  return { ret: eq.at(-1) / eq[0] - 1, cagr, mdd, calmar: mdd > 0 ? cagr / mdd : null };
}

function simulate(sym, under) {
  const d = load(sym);
  const b = load(under);
  if (!d || !b || d.length < START + 60) return null;
  const bMap = new Map(b.map((r) => [r.date, r.c]));
  const p0 = d[START].c;
  let qty = Math.floor(CAP / p0);
  let cash = CAP - qty * p0;
  let st = freshAsset(qty, p0, 0, d[START].date);
  let pending = 0; // venda decidida no fechamento, executa na abertura seguinte
  let trades = 0;
  let costs = 0;
  const eq = [];
  const bh = [];
  const qBh = CAP / p0;
  for (let t = START; t < d.length; t++) {
    const bar = d[t];
    // 1) abertura: executa a venda pendente
    if (pending > 0 && qty > 0) {
      const q = Math.min(pending, qty);
      const c = exitCost(q, bar.o).total;
      cash += q * bar.o - c;
      costs += c;
      qty -= q;
      st = { ...st, reduced: (st.reduced ?? 0) + q, lastActDate: bar.date };
      trades++;
      pending = 0;
    }
    // 2) durante o dia: stop de catástrofe (nível do fechamento anterior)
    const cat = st.lv?.cat;
    if (qty > 0 && Number.isFinite(cat) && bar.l <= cat) {
      const fill = Math.min(bar.o, cat);
      const c = exitCost(qty, fill).total;
      cash += qty * fill - c;
      costs += c;
      st = { ...st, reduced: (st.reduced ?? 0) + qty, lastActDate: bar.date };
      qty = 0;
      trades++;
    }
    // 3) fechamento: avalia (S1/S2 com fechamentos diários no lugar das barras de 60 min)
    if (qty > 0) {
      const daily = d.slice(0, t + 1);
      const closes = daily.map((r) => r.c);
      const bench = { sym: under, closes: daily.map((r) => bMap.get(r.date)).filter((x) => x > 0) };
      const ev = evalPosition({ sym, qty, price: bar.c, daily, h60: closes.slice(-40), bench, inverse: false, st }, P, { now: 0 }); // prettier-ignore
      if (!ev.noData) {
        st = { ...st, peak: ev.peak, lv: ev.lv };
        const paused =
          st.lastActDate && daily.filter((r) => r.date > st.lastActDate).length < P.pauseDays;
        if (ev.stage && (ev.stage === 3 || !paused)) pending = stageOrder(ev.stage, st, qty, P);
      }
    }
    eq.push(cash + qty * bar.c);
    bh.push(qBh * bar.c);
  }
  return { sym, under, from: d[START].date, to: d.at(-1).date, days: eq.length, trades, costs, motor: stats(eq), hold: stats(bh), exited: qty === 0 }; // prettier-ignore
}

const rows = Object.entries(ETF_CATALOG)
  .filter(([, c]) => c.type === 1)
  .map(([s, c]) => simulate(s, c.under))
  .filter(Boolean);
const pct = (x) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : "–");
const n2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : "–");
const better = rows.filter((r) => r.motor.mdd < r.hold.mdd).length;
const calmarWin = rows.filter((r) => (r.motor.calmar ?? -9) > (r.hold.calmar ?? -9)).length;
const med = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const ddCut = med(rows.map((r) => r.hold.mdd - r.motor.mdd));
fs.writeFileSync("data/alloc-study.json", JSON.stringify({ at: new Date().toISOString().slice(0, 10), ver: "aloc-v1", rows }, null, 1)); // prettier-ignore
const md = `# Estudo F1 — Alocação (aloc-v1) × comprar e segurar

Gerado por \`scripts/alloc-study.mjs\` em ${new Date().toISOString().slice(0, 10)}. ETFs alavancados comprados da base \`data/hist\` (${rows.length} ETFs, de ${rows[0]?.from} a ${rows[0]?.to}, US$ ${CAP.toLocaleString("en-US")} cada), parâmetros padrão.

**Leia antes:** só ~${Math.round((rows[0]?.days ?? 0) / 21)} meses e um regime de mercado; a base não tem barras de 60 min, então S1/S2 usam fechamentos diários; o gatilho de fechamento vende na abertura seguinte; o stop de catástrofe executa no menor entre a abertura e o stop (gap); sem recompra depois de sair. É uma indicação, **não aprovação**. O estudo com décadas (3x sintético do índice conferido com o TQQQ real) segue pendente: precisa de série longa do índice, que a base não tem.

## Resumo
- Queda máxima menor que a de comprar e segurar em **${better} de ${rows.length}** ETFs (mediana da redução: ${pct(ddCut)}).
- Calmar (retorno anual ÷ queda máxima) melhor em **${calmarWin} de ${rows.length}**.
- O motor reduz o risco de cauda ao custo de sair cedo: em alta forte ele fica de fora (sem recompra, F4 desligada).
- **Leitura crítica:** todos os ${rows.filter((r) => r.exited).length} ETFs terminaram zerados, quase sempre em 1 ou 2 operações. Sem a recompra (F4), o aloc-v1 funciona como uma **saída de mão única**: protege muito bem da queda, mas depois de sair não volta. Antes de confiar nele como estratégia de alocação contínua, falta testar uma regra de volta (F4) com pregões novos.

## Por ETF
| ETF | Índice | Operações | Custos | Retorno motor | Retorno segurar | Queda máx. motor | Queda máx. segurar | Calmar motor | Calmar segurar | Terminou fora? |
|---|---|---|---|---|---|---|---|---|---|---|
${rows.map((r) => `| ${r.sym} | ${r.under} | ${r.trades} | US$ ${r.costs.toFixed(2)} | ${pct(r.motor.ret)} | ${pct(r.hold.ret)} | ${pct(r.motor.mdd)} | ${pct(r.hold.mdd)} | ${n2(r.motor.calmar)} | ${n2(r.hold.calmar)} | ${r.exited ? "sim" : "não"} |`).join("\n")}

Material educacional; não constitui recomendação de investimento.
`;
fs.writeFileSync("docs/ESTUDO-ALOCACAO.md", md);
console.log(md.split("## Por ETF")[0]);
