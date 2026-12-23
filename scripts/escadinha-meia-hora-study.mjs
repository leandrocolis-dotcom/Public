// Estudo da escadinha v4 (23/12/2026, pedido do usuário: "reduza o tempo de alta consistente da escadinha para meia
// hora"). Modo sombra: descreve, não aprova compra.
// REGISTRADO em 23/12/2026, ANTES de rodar (não ajustar pelo resultado):
//   Dados e medidas: os mesmos de scripts/escadinha-hora-study.mjs (40 ativos + QQQ, 1 min com pré/pós; o pregão da
//   coleta sai). Regras nas MESMAS barras: v2 (até 23/12), v3 = ESC_V3 (60 min) e v4 = ESC_CFG (30 min; só a janela e o
//   tamanho dos degraus mudam). A regra publicada é a v4 por pedido; o estudo mede o que se ganha e o que se perde.
//   E1 fidelidade: marca errada da v4 (30 min sem subida contínua, régua independente de Kaufman em 30 min) ≤ 15% do
//      tempo aceso nos dois períodos.
//   E2 antecedência: a v4 avisa com menos minutos desde o fundo E mais sobra da perna que a v3 nos dois períodos.
//   E3 qualidade: a taxa de falso positivo por aviso da v4 não piora mais de 3 pontos contra a v3 nos dois períodos.
//   E4 vantagem para comprar no aviso: excesso sobre o sorteio > 0 com t ≥ 2 nos dois períodos.
// Uso: node scripts/escadinha-meia-hora-study.mjs [--cache pasta] → data/escadinha-meia-hora-study.json +
// docs/ESTUDO-ESCADINHA-MEIA-HORA.md
import { writeFile } from "node:fs/promises";
import { ESC_CFG, ESC_V3 } from "../assets/escadinha.js";
import { bizClock, fetch1m, segOf, stairAt } from "./escadinha-study.mjs";
import { context, goodHour, inP, measureAlert, sumAlerts, trackV2, trackV3 } from "./escadinha-hora-study.mjs"; // prettier-ignore
import { SYMS as UNI } from "./intraday-tp-study.mjs";
import { COST } from "./rsi-silent-study.mjs";

const RULES = ["v2", "v3", "v4"];
const PER = Object.keys(inP);
const LABEL = { v2: "v2 (qualquer alta)", v3: "v3 (60 min)", v4: "**v4 (30 min)**" };

async function main() {
  const syms = [...new Set([...UNI, "QQQ"])];
  const data = {};
  for (const s of syms) data[s] = await fetch1m(s);
  const last = segOf(data.QQQ.t.at(-1))?.date;
  for (const s of syms) {
    const b = data[s];
    let n = b.t.length;
    while (n && (segOf(b.t[n - 1])?.date ?? last) >= last) n--;
    data[s] = Object.fromEntries(Object.entries(b).map(([k, a]) => [k, a.slice(0, n)]));
  }
  const q = data.QQQ;
  const qt = bizClock(q.t, 60);
  const qUp = new Map(q.t.map((t, i) => [t, stairAt(q.c, qt, i).up.m30]));
  const A = { v2: [], v3: [], v4: [] };
  const M = Object.fromEntries(RULES.map((k) => [k, Object.fromEntries(PER.map((p) => [p, { n: 0, w30: 0, b30: 0, w60: 0, b60: 0 }]))])); // prettier-ignore
  const days = new Set();
  for (const sym of UNI) {
    const b = data[sym];
    if (!b.t.length) continue;
    const ctx = context(b);
    ctx.segs.forEach((s) => s && days.add(s.date));
    const T = {
      v2: trackV2(b, qUp, ctx.segs),
      v3: trackV3(b, q, ESC_V3),
      v4: trackV3(b, q, ESC_CFG),
    };
    for (const [k, tr] of Object.entries(T)) {
      for (const i of tr.alerts) {
        const m = measureAlert(b, i, ctx, 30);
        if (m) A[k].push(m);
      }
      tr.on.forEach((on, i) => {
        const s = ctx.segs[i];
        if (!s || !on) return;
        const x = M[k][PER.find((p) => inP[p](s.date))];
        x.n++;
        for (const w of [30, 60]) {
          const g = goodHour(b.t, b.c, i, w);
          if (g == null) x[`b${w}`]++;
          else if (!g) x[`w${w}`]++;
        }
      });
    }
  }
  const sum = {};
  for (const p of PER) {
    sum[p] = {};
    for (const k of RULES) {
      const m = M[k][p];
      sum[p][k] = { ...sumAlerts(A[k].filter((x) => inP[p](x.date))), onMin: m.n, wrong30: m.w30 / Math.max(1, m.n - m.b30), wrong60: m.w60 / Math.max(1, m.n - m.b60) }; // prettier-ignore
    }
  }
  const all = Object.fromEntries(RULES.map((k) => [k, sumAlerts(A[k])]));
  const ev = (f) => PER.every((p) => f(sum[p].v4, sum[p].v3));
  const verdict = {
    e1: ev((x) => x.wrong30 <= 0.15),
    e2: ev((x, y) => x.minLo < y.minLo && x.sobra > y.sobra),
    e3: ev((x, y) => x.fp <= y.fp + 0.03),
    e4: ev((x) => x.ex > 0 && x.t >= 2),
  };
  const ds = [...days].sort();
  const json = { generatedAt: new Date().toISOString(), cost: COST, syms: UNI.length, days: { n: ds.length, from: ds[0], to: ds.at(-1) }, sum, all, verdict }; // prettier-ignore
  await writeFile("data/escadinha-meia-hora-study.json", `${JSON.stringify(json, null, 1)}\n`);
  const md = report(json);
  await writeFile("docs/ESTUDO-ESCADINHA-MEIA-HORA.md", md);
  console.log(md);
}

const pc = (x, d = 0) => (x == null ? "–" : `${(x * 100).toFixed(d).replace(".", ",")}%`);
const nt = (x) => (x == null ? "–" : x.toFixed(1).replace(".", ","));

function report(j) {
  const row = (p, k) => {
    const x = j.sum[p][k];
    return `| ${LABEL[k]}, ${p} | ${x.onMin} | ${pc(x.wrong30)} | ${pc(x.wrong60)} | ${x.n} | ${pc(x.hit)} | ${pc(x.fp)} (${x.fpN}) | ${pc(x.keep)} | ${pc(x.ex, 2)} (t ${nt(x.t)}) | ${pc(x.sobra)} | ${x.minLo?.toFixed(0) ?? "–"} |`; // prettier-ignore
  };
  const tot = (k) => {
    const x = j.all[k];
    return `| ${LABEL[k]} | ${x.n} | ${pc(x.hit)} | ${pc(x.fp)} (${x.fpN}) | ${pc(x.keep)} | ${pc(x.ex, 2)} (t ${nt(x.t)}) | ${pc(x.sobra)} | ${x.minLo?.toFixed(0) ?? "–"} |`; // prettier-ignore
  };
  const v = (ok) => (ok ? "passa" : "não passa");
  return `# Estudo: escadinha v4 (30 min contínuos) contra a v3 (60 min)

Gerado por \`scripts/escadinha-meia-hora-study.mjs\` em ${j.generatedAt.slice(0, 10)}. ${j.syms} ativos, ${j.days.n} pregões de barras de 1 min com pré e pós (${j.days.from} a ${j.days.to}). "Visto" = até 15/12; "novo" = de 16/12 em diante. Custo BTG ida e volta ${pc(j.cost, 3)}. Regras registradas no cabeçalho do script antes de rodar. Material educacional, não é recomendação.

"Marca errada" = 🪜 aceso sem subida contínua com momentum nos últimos 30 (ou 60) min, por uma régua que não é a da regra (eficiência de Kaufman ≥ 0,5 em passos de 5 min, alta acima do custo, 15 min subindo). "Falso positivo" = depois do aviso caiu 1 ATR de 5 min antes de subir 2.

## Por período

| Regra | minutos acesos | marca errada em 30 min | marca errada em 60 min | avisos | acerto | falso positivo (nº) | guarda ≥ 2/3 da alta de 30 min | excesso s/ sorteio | sobra da perna | min desde o fundo |
|---|---|---|---|---|---|---|---|---|---|---|
${PER.flatMap((p) => RULES.map((k) => row(p, k))).join("\n")}

## Todo o período

| Regra | avisos | acerto | falso positivo (nº) | guarda ≥ 2/3 da alta de 30 min | excesso | sobra | min desde o fundo |
|---|---|---|---|---|---|---|---|
${RULES.map(tot).join("\n")}

## Veredito (critérios registrados)

- E1, a 🪜 reflete 30 min de subida contínua (marca errada ≤ 15%): **${v(j.verdict.e1)}**.
- E2, avisa mais cedo e com mais perna pela frente que a v3: **${v(j.verdict.e2)}**.
- E3, falso positivo por aviso não piora mais de 3 pontos: **${v(j.verdict.e3)}**.
- E4, vantagem para comprar no aviso: **${v(j.verdict.e4)}**.
`; // prettier-ignore
}

if (import.meta.url === `file://${process.argv[1]}`) main();
