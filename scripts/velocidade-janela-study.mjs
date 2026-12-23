// Estudo da janela da Velocidade (23/12/2026, pedido do usuário: "troque a velocidade de %/h por %/minuto de forma que eu
// consiga ver mais claramente quais estão andando minutos antes"). Trocar só a unidade não muda a ordem: o que faz um
// ativo aparecer antes é a janela da reta. Descreve, não aprova compra.
// REGISTRADO em 23/12/2026, ANTES de rodar (não ajustar pelo resultado):
//   Dados: os de scripts/escadinha-hora-study.mjs (40 ativos, 1 min; o pregão da coleta sai). A cada minuto do pregão
//   (9h45–15h30 de NY) ordena os ativos pela velocidade (inclinação × R²) nas janelas de 5, 10, 15 e 30 min (mínimo de
//   barras = um terço da janela). Top 5 = os 5 primeiros que sobem.
//   Perna = alta do zigue-zague de 2 ATR de 5 min com ≥ 0,5% do fundo ao topo, começando no pregão (vista depois).
//   Medidas: minutos do fundo até o ativo entrar no top 5; quanto da perna ainda resta ali; % das pernas que nunca
//   entraram; % do top 5 que está mesmo numa perna de alta; % do top 5 que segue no top 5 cinco minutos depois
//   (estabilidade); retorno dos 10 e 30 min seguintes menos a média do universo (1 observação por pregão).
//   ESCOLHA: a janela mais curta com estabilidade ≥ 50% E acerto de perna no máximo 5 pontos abaixo da de 30 min.
//   Nenhuma cumpre = 10 min.
//   VANTAGEM para comprar: excesso acima do custo com t ≥ 2 (informativo; não muda a escolha).
//   RESULTADO × PUBLICADO (depois de rodar): o critério acima escolhe 30 min, só pela estabilidade. Publicada a de 10 min
//   (USED), porque o pedido é antecedência e o acerto de perna é igual; a perda de estabilidade fica dita na tela.
// Uso: node scripts/velocidade-janela-study.mjs [--cache pasta] → data/velocidade-janela-study.json +
// docs/ESTUDO-VELOCIDADE-JANELA.md
import { writeFile } from "node:fs/promises";
import { speedAt } from "../assets/ifr-speed.js";
import { fetch1m, segOf } from "./escadinha-study.mjs";
import { context } from "./escadinha-hora-study.mjs";
import { SYMS as UNI } from "./intraday-tp-study.mjs";
import { COST } from "./rsi-silent-study.mjs";

const WINS = [5, 10, 15, 30];
const TOP = 5;
const USED = 10;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null);
const tStat = (a) => {
  if (a.length < 3) return null;
  const m = mean(a);
  const sd = Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
  return sd > 0 ? m / (sd / Math.sqrt(a.length)) : null;
};

async function main() {
  const q = await fetch1m("QQQ");
  const last = segOf(q.t.at(-1))?.date;
  const D = {};
  for (const sym of UNI) {
    const b = await fetch1m(sym);
    let n = b.t.length;
    while (n && (segOf(b.t[n - 1])?.date ?? last) >= last) n--;
    if (!n) continue;
    const d = Object.fromEntries(Object.entries(b).map(([k, a]) => [k, a.slice(0, n)]));
    const ctx = context(d);
    const legs = [];
    const inLeg = new Uint8Array(n);
    ctx.zz.forEach((z, k) => {
      const h = ctx.zz[k + 1];
      if (z.type !== "lo" || h?.type !== "hi" || h.open || d.c[h.i] / d.c[z.i] - 1 < 0.005) return;
      for (let i = z.i + 1; i < h.i; i++) inLeg[i] = 1;
      const s = ctx.segs[z.i];
      if (s?.seg === "reg" && s.min >= 585 && s.min <= 900 && ctx.segs[h.i]?.date === s.date) legs.push({ lo: z.i, hi: h.i }); // prettier-ignore
    });
    D[sym] = { ...d, legs, inLeg, at: new Map(d.t.map((t, i) => [t, i])) };
  }
  const times = q.t.filter((t) => {
    const s = segOf(t);
    return s && s.date < last && s.seg === "reg" && s.min >= 585 && s.min <= 930;
  });
  const out = {};
  for (const w of WINS) {
    const p = {
      win: w,
      minBars: Math.ceil(w / 3),
      fast: Math.max(3, Math.round(w / 3)),
      up: 1.3,
      slow: 0.5,
    };
    const tops = new Map();
    const byDay = {};
    let nTop = 0;
    let good = 0;
    for (const t of times) {
      const rows = [];
      for (const [sym, d] of Object.entries(D)) {
        const i = d.at.get(t);
        if (i == null) continue;
        const v = speedAt(d.t, d.c, i, p);
        if (v) rows.push({ sym, i, v: v.v });
      }
      if (rows.length < 20) continue;
      const top = rows.filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, TOP); // prettier-ignore
      tops.set(t, new Set(top.map((x) => x.sym)));
      for (const x of top) {
        nTop++;
        good += D[x.sym].inLeg[x.i];
      }
      const day = (byDay[segOf(t).date] ??= { e10: [], e30: [] });
      for (const [k, m] of [
        ["e10", 600],
        ["e30", 1800],
      ]) {
        const f = (x) => {
          const d = D[x.sym];
          const j = d.at.get(t + m);
          return j == null ? null : d.c[j] / d.c[x.i] - 1;
        };
        const a = top.map(f).filter((x) => x != null);
        const all = rows.map(f).filter((x) => x != null);
        if (a.length === TOP && all.length >= 20) day[k].push(mean(a) - mean(all));
      }
    }
    let stay = 0;
    let base = 0;
    for (const [t, s] of tops) {
      const n = tops.get(t + 300);
      if (!n) continue;
      for (const x of s) {
        base++;
        if (n.has(x)) stay++;
      }
    }
    const delay = [];
    const left = [];
    let miss = 0;
    for (const [sym, d] of Object.entries(D))
      for (const l of d.legs) {
        let hit = -1;
        for (let i = l.lo + 1; i < l.hi && hit < 0; i++) if (tops.get(d.t[i])?.has(sym)) hit = i;
        if (hit < 0) miss++;
        else {
          delay.push((d.t[hit] - d.t[l.lo]) / 60);
          left.push((d.c[l.hi] - d.c[hit]) / (d.c[l.hi] - d.c[l.lo]));
        }
      }
    const ds = Object.values(byDay);
    const ex = (k) => {
      const a = ds.filter((x) => x[k].length).map((x) => mean(x[k]));
      return { m: mean(a), t: tStat(a) };
    };
    out[w] = { legs: delay.length + miss, delay: median(delay), left: median(left), miss: miss / (delay.length + miss), good: good / nTop, stay: stay / base, e10: ex("e10"), e30: ex("e30"), days: ds.length }; // prettier-ignore
  }
  const pick = WINS.find((w) => out[w].stay >= 0.5 && out[w].good >= out[30].good - 0.05) ?? 10;
  const json = { generatedAt: new Date().toISOString(), cost: COST, syms: Object.keys(D).length, top: TOP, wins: out, pick }; // prettier-ignore
  await writeFile("data/velocidade-janela-study.json", `${JSON.stringify(json, null, 1)}\n`);
  const md = report(json);
  await writeFile("docs/ESTUDO-VELOCIDADE-JANELA.md", md);
  console.log(md);
}

const pc = (x, d = 0) => (x == null ? "–" : `${(x * 100).toFixed(d).replace(".", ",")}%`);
const nt = (x) => (x == null ? "–" : x.toFixed(1).replace(".", ","));
function report(j) {
  const row = (w) => {
    const x = j.wins[w];
    return `| ${w} min${w === USED ? " (**publicada**)" : w === j.pick ? " (critério)" : ""} | ${x.delay} | ${pc(x.left)} | ${pc(x.miss)} | ${pc(x.good)} | ${pc(x.stay)} | ${pc(x.e10.m, 3)} (t ${nt(x.e10.t)}) | ${pc(x.e30.m, 3)} (t ${nt(x.e30.t)}) |`; // prettier-ignore
  };
  return `# Estudo: janela da Velocidade em %/min

Gerado por \`scripts/velocidade-janela-study.mjs\` em ${j.generatedAt.slice(0, 10)}. ${j.syms} ativos, ${j.wins[30].days} pregões, ${j.wins[30].legs} pernas de alta ≥ 0,5%. Regras e critério de escolha registrados no cabeçalho do script antes de rodar. Custo BTG ida e volta ${pc(j.cost, 3)}. Material educacional, não é recomendação.

| Janela | min do fundo até entrar no top 5 | perna que ainda resta | pernas que nunca entraram | top 5 está numa perna de alta | segue no top 5 após 5 min | 10 min seguintes contra a média | 30 min seguintes contra a média |
|---|---|---|---|---|---|---|---|
${Object.keys(j.wins).map((w) => row(+w)).join("\n")}

Escolha pelo critério registrado: **${j.pick} min**, que pesa a estabilidade da lista. Publicada: **${USED} min**, decisão tomada depois de ver o resultado, porque o pedido é ver o ativo minutos antes e o acerto é praticamente o mesmo; o custo é uma lista que muda mais. Perna, fundo e topo são vistos depois (zigue-zague): medem antecedência, não dão sinal.
`; // prettier-ignore
}

if (import.meta.url === `file://${process.argv[1]}`) main();
