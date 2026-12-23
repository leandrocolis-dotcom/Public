// Estudo da escadinha v3 e da Velocidade (23/12/2026, pedido do usuário: "há muitos falsos positivos; reestruture para
// refletir ativos subindo de forma quase que contínua na última hora e que ainda tenham momentum; crie uma métrica na
// tabela de IFR para ranquear os que estão subindo mais rápido"). Modo sombra: descreve, não aprova compra.
// REGISTRADO em 23/12/2026, ANTES de rodar (não ajustar pelo resultado):
//   Dados: Yahoo 1 min com pré/pós, ~29 dias, 40 ativos de intraday-tp-study + QQQ; o pregão do dia da coleta sai.
//   Regras comparadas nas MESMAS barras: v2 = produção de 15 a 23/12 (1, 5, 15 e 30 min subindo; desliga com 15 e 30
//   caindo); v3 = ESC_CFG de assets/escadinha.js (cabeçalho de lá). Aviso das duas = nasce com o QQQ a favor, 1 por
//   ativo por sessão. Períodos: "visto" = até 15/12 (já usado no estudo de latência) e "novo" = de 16/12 em diante.
//   H1 (o pedido): MARCA ERRADA = minuto com 🪜 aceso em que a última hora não é subida contínua com momentum, medida por
//      uma régua INDEPENDENTE da regra: eficiência de Kaufman da hora em passos de 5 min < 0,5, OU alta da hora ≤ custo
//      (0,193%), OU 15 min ≤ 0. PASSA se a taxa da v3 for menor que a da v2 nos dois períodos. Idem no minuto do aviso.
//   H2 (depois do aviso; informativo): colchete +2 × −1 ATR5 em 120 min (acerto, falso positivo em taxa e número,
//      excesso sobre o sorteio do mesmo ativo e trecho), % que 30 min depois ainda guarda ≥ 2/3 da alta da hora anterior
//      ao aviso, sobra da perna e minutos desde o fundo (custo de esperar a hora fechar). VANTAGEM só se o excesso for
//      > 0 com t ≥ 2 nos dois períodos.
//   H3 (Velocidade): a cada 30 min do pregão (10h30–15h de NY), ordena os ativos pela velocidade (assets/ifr-speed.js);
//      retorno dos 30 e 60 min seguintes dos 5 primeiros menos a média do universo, e correlação de postos; estatística
//      por pregão (média do dia = 1 observação). VANTAGEM só se > custo com t ≥ 2 nos dois períodos.
//   ADENDO 23/12/2026, depois da 1ª rodada: mínimo de barras na hora 40 → 20 e em 30 min 20 → 10, só para dar leitura a
//   ETF pouco negociado (LABU, ~34 barras por hora no pregão). Na 1ª rodada: marca errada 7%/6%, mesmo veredito.
//   Sensibilidade: cada corte da v3 um passo para cada lado (informativo; a regra NÃO muda por ela).
// Uso: node scripts/escadinha-hora-study.mjs [--cache pasta] → data/escadinha-hora-study.json + docs/ESTUDO-ESCADINHA-HORA.md
import { writeFile } from "node:fs/promises";
import { ESC_V3 as ESC_CFG, escTrack } from "../assets/escadinha.js";
import { SPD_V1, speedAt } from "../assets/ifr-speed.js";
import { atr5, bizClock, bracket, fetch1m, segOf, stairAt, to5m, zigzag } from "./escadinha-study.mjs"; // prettier-ignore
import { SYMS as UNI } from "./intraday-tp-study.mjs";
import { COST } from "./rsi-silent-study.mjs";

const SYMS = [...new Set([...UNI, "QQQ"])];
const NEW_FROM = "2026-12-16";
const END_MIN = { pre: 570, reg: 960, post: 1200 };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const tStat = (a) => {
  if (a.length < 3) return null;
  const m = mean(a);
  const sd = Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
  return sd > 0 ? m / (sd / Math.sqrt(a.length)) : null;
};

/** Último índice com t ≤ x a partir de i para trás. */
const back = (t, i, x) => {
  let j = i;
  while (j >= 0 && t[j] > x) j--;
  return j;
};

/** Régua independente da regra (H1): a janela (min) até i foi subida contínua com momentum? null sem ela cheia e seguida. */
export function goodHour(t, c, i, win = 60) {
  const p = [];
  for (let k = win / 5; k >= 0; k--) {
    const j = back(t, i, t[i] - k * 300);
    if (j < 0 || t[i] - k * 300 - t[j] > 600) return null;
    p.push(c[j]);
  }
  let path = 0;
  for (let k = 1; k < p.length; k++) path += Math.abs(p[k] - p[k - 1]);
  const net = p.at(-1) - p[0];
  return path > 0 && net / path >= 0.5 && p.at(-1) / p[0] - 1 > COST && p.at(-1) > p.at(-4);
}

/** v2 (produção 15–23/12) minuto a minuto: { on[], births: [i] } com 1 aviso por sessão e QQQ a favor. */
export function trackV2(b, qUp, segs) {
  const tau = bizClock(b.t, 60);
  const on = [];
  const alerts = [];
  const done = new Set();
  let s = false;
  for (let i = 0; i < b.t.length; i++) {
    const { up } = stairAt(b.c, tau, i);
    const was = s;
    s = was ? up.m15 || up.m30 : up.m1 && up.m5 && up.m15 && up.m30;
    on.push(s);
    const k = segs[i] && `${segs[i].date}|${segs[i].seg}`;
    if (s && !was && k && qUp.get(b.t[i]) && !done.has(k)) {
      done.add(k);
      alerts.push(i);
    }
  }
  return { on, alerts };
}

export function trackV3(b, q, cfg = ESC_CFG) {
  const end = b.t.at(-1) + 60;
  const tr = escTrack({ t: b.t, c: b.c }, { t: q.t, c: q.c }, end, null, cfg);
  return { on: tr.rows.map((r) => r.on), alerts: tr.births.filter((x) => x.mkt && x.ok).map((x) => x.i) }; // prettier-ignore
}

/** Mede um aviso no índice i. */
export function measureAlert(b, i, ctx, win = 60) {
  const { atr, j5, segs, zz, base } = ctx;
  const a = atr[j5[i]];
  const s = segs[i];
  if (!s || a == null) return null;
  const br = bracket(b, i, a, b.t[i] + (END_MIN[s.seg] - s.min) * 60);
  let lo = null;
  for (const z of zz) {
    if (z.i > i) break;
    if (z.type === "lo") lo = z;
  }
  const hi = lo && zz.find((z) => z.type === "hi" && z.i > lo.i);
  const leg = hi && !hi.open && b.c[hi.i] > b.c[lo.i] ? { sobra: (b.c[hi.i] - b.c[i]) / (b.c[hi.i] - b.c[lo.i]) - (hi.i < i ? 1 : 0), min: (b.t[i] - b.t[lo.i]) / 60 } : null; // prettier-ignore
  const j0 = back(b.t, i, b.t[i] - win * 60);
  const j30 = back(b.t, b.t.length - 1, b.t[i] + 1800);
  const gain = j0 >= 0 ? b.c[i] - b.c[j0] : 0;
  return {
    date: s.date,
    seg: s.seg,
    hit: br.hit,
    ex: br.ret - (base[`${s.date}|${s.seg}`] ?? br.ret),
    ret: br.ret,
    keep: gain > 0 ? b.c[j30] - b.c[j0] >= (2 / 3) * gain : false,
    good: goodHour(b.t, b.c, i, win),
    sobra: leg?.sobra ?? null,
    minLo: leg?.min ?? null,
  };
}

export function context(b) {
  const b5 = to5m(b);
  const atr = atr5(b5);
  const segs = b.t.map(segOf);
  const j5 = new Array(b.t.length).fill(-1);
  for (let j = 0; j < b5.t.length; j++) j5[b5.last[j]] = j;
  let cur = -1;
  for (let i = 0; i < b.t.length; i++) {
    if (j5[i] >= 0) cur = j5[i];
    j5[i] = cur;
  }
  const zz = zigzag(b.c, b.t.map((_, i) => (atr[j5[i]] != null ? 2 * atr[j5[i]] : null))); // prettier-ignore
  const acc = {};
  for (let i = 30; i < b.t.length; i += 5) {
    const s = segs[i];
    const a = atr[j5[i]];
    if (!s || a == null) continue;
    (acc[`${s.date}|${s.seg}`] ??= []).push(bracket(b, i, a, b.t[i] + (END_MIN[s.seg] - s.min) * 60).ret); // prettier-ignore
  }
  const base = Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, mean(v)]));
  return { atr, j5, segs, zz, base };
}

export const inP = { visto: (d) => d < NEW_FROM, novo: (d) => d >= NEW_FROM };

export function sumAlerts(xs) {
  const n = xs.length;
  if (!n) return { n: 0 };
  const g = xs.filter((x) => x.good != null);
  return {
    n,
    wrong: g.length ? g.filter((x) => !x.good).length / g.length : null,
    hit: xs.filter((x) => x.hit === "tp").length / n,
    fp: xs.filter((x) => x.hit === "sl").length / n,
    fpN: xs.filter((x) => x.hit === "sl").length,
    net: mean(xs.map((x) => x.ret)),
    ex: mean(xs.map((x) => x.ex)),
    t: tStat(xs.map((x) => x.ex)),
    keep: xs.filter((x) => x.keep).length / n,
    sobra: median(xs.map((x) => x.sobra).filter((x) => x != null)),
    minLo: median(xs.map((x) => x.minLo).filter((x) => x != null)),
  };
}

const rankOf = (a) => {
  const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
  const r = [];
  idx.forEach(([, i], k) => (r[i] = k));
  return r;
};
const corr = (a, b) => {
  const ma = mean(a);
  const mb = mean(b);
  let ab = 0;
  let aa = 0;
  let bb = 0;
  a.forEach((x, i) => {
    ab += (x - ma) * (b[i] - mb);
    aa += (x - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  });
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
};

/** H3: velocidade no minuto × retorno seguinte, por pregão. */
function speedStudy(data) {
  const at = {}; // sym → Map(t → i)
  for (const s of UNI) at[s] = new Map(data[s].t.map((t, i) => [t, i]));
  const byDay = {};
  for (const t of data.QQQ.t) {
    const s = segOf(t);
    if (!s || s.seg !== "reg" || s.min < 630 || s.min > 900 || s.min % 30) continue;
    const rows = [];
    for (const sym of UNI) {
      const b = data[sym];
      const i = at[sym].get(t);
      const k30 = at[sym].get(t + 1800);
      const k60 = at[sym].get(t + 3600);
      if (i == null || k30 == null) continue;
      const v = speedAt(b.t, b.c, i, SPD_V1);
      if (v) rows.push({ v: v.v, f30: b.c[k30] / b.c[i] - 1, f60: k60 != null ? b.c[k60] / b.c[i] - 1 : null }); // prettier-ignore
    }
    if (rows.length < 20) continue;
    const top = [...rows].sort((a, b) => b.v - a.v).slice(0, 5);
    const d = (byDay[s.date] ??= { e30: [], e60: [], ic: [] });
    d.e30.push(mean(top.map((x) => x.f30)) - mean(rows.map((x) => x.f30)));
    const r60 = rows.filter((x) => x.f60 != null);
    const t60 = top.filter((x) => x.f60 != null);
    if (t60.length === 5) d.e60.push(mean(t60.map((x) => x.f60)) - mean(r60.map((x) => x.f60)));
    d.ic.push(corr(rankOf(rows.map((x) => x.v)), rankOf(rows.map((x) => x.f30))));
  }
  const out = {};
  for (const [p, ok] of Object.entries(inP)) {
    const ds = Object.entries(byDay).filter(([d]) => ok(d)).map(([, x]) => x); // prettier-ignore
    const col = (k) => ds.filter((x) => x[k].length).map((x) => mean(x[k]));
    out[p] = Object.fromEntries(["e30", "e60", "ic"].map((k) => [k, { m: mean(col(k)), t: tStat(col(k)) }])); // prettier-ignore
    out[p].days = ds.length;
  }
  return out;
}

const VARS = {
  "R² ≥ 0,70": { on: { r2: 0.7 } },
  "R² ≥ 0,90": { on: { r2: 0.9 } },
  "≥ 4 de 6 degraus": { on: { ups: 4 } },
  "6 de 6 degraus": { on: { ups: 6 } },
  "recuo ≤ 25%": { on: { dd: 0.25 } },
  "recuo ≤ 50%": { on: { dd: 0.5 } },
  "devolveu ≤ 10%": { on: { give: 0.1 } },
  "devolveu ≤ 30%": { on: { give: 0.3 } },
  "ritmo 15 min ≥ 25%": { on: { pace: 0.25 } },
  "ritmo 15 min ≥ 100%": { on: { pace: 1 } },
  "alta ≥ 0,1%": { on: { gain: 0.001 } },
  "alta ≥ 0,4%": { on: { gain: 0.004 } },
};

async function main() {
  const data = {};
  for (const s of SYMS) data[s] = await fetch1m(s);
  // o pregão da coleta está incompleto: sai inteiro
  const last = segOf(data.QQQ.t.at(-1))?.date;
  for (const s of SYMS) {
    const b = data[s];
    let n = b.t.length;
    while (n && (segOf(b.t[n - 1])?.date ?? last) >= last) n--;
    data[s] = Object.fromEntries(Object.entries(b).map(([k, a]) => [k, a.slice(0, n)]));
  }
  const q = data.QQQ;
  const qt = bizClock(q.t, 60);
  const qUp = new Map(q.t.map((t, i) => [t, stairAt(q.c, qt, i).up.m30]));
  const A = { v2: [], v3: [] };
  const M = { v2: {}, v3: {} }; // minutos ligados: período → { n, wrong }
  const V = Object.fromEntries(Object.keys(VARS).map((k) => [k, []]));
  const days = new Set();
  let minutes = 0;
  for (const sym of UNI) {
    const b = data[sym];
    if (!b.t.length) continue;
    const ctx = context(b);
    const T = { v2: trackV2(b, qUp, ctx.segs), v3: trackV3(b, q) };
    for (const [k, tr] of Object.entries(T)) {
      for (const i of tr.alerts) {
        const m = measureAlert(b, i, ctx);
        if (m) A[k].push(m);
      }
      tr.on.forEach((on, i) => {
        const s = ctx.segs[i];
        if (!s) return;
        if (k === "v2") {
          days.add(s.date);
          minutes++;
        }
        if (!on) return;
        const p = inP.novo(s.date) ? "novo" : "visto";
        const x = (M[k][p] ??= { n: 0, wrong: 0, blind: 0 });
        x.n++;
        const g = goodHour(b.t, b.c, i);
        if (g == null) x.blind++;
        else if (!g) x.wrong++;
      });
    }
    for (const [k, v] of Object.entries(VARS)) {
      const cfg = { ...ESC_CFG, on: { ...ESC_CFG.on, ...v.on } };
      for (const i of trackV3(b, q, cfg).alerts) {
        const m = measureAlert(b, i, ctx);
        if (m) V[k].push(m);
      }
    }
    process.stdout.write(`${sym} `);
  }
  console.log();
  const sum = {};
  for (const [p, ok] of Object.entries(inP)) {
    sum[p] = {};
    for (const k of ["v2", "v3"]) {
      const m = M[k][p] ?? { n: 0, wrong: 0, blind: 0 };
      sum[p][k] = { ...sumAlerts(A[k].filter((x) => ok(x.date))), onMin: m.n, onWrong: m.wrong / Math.max(1, m.n - m.blind), blind: m.blind }; // prettier-ignore
    }
  }
  const vars = Object.fromEntries(Object.entries(V).map(([k, xs]) => [k, sumAlerts(xs)]));
  const speed = speedStudy(data);
  const h1 = ["visto", "novo"].every((p) => sum[p].v3.onWrong < sum[p].v2.onWrong && sum[p].v3.wrong < sum[p].v2.wrong); // prettier-ignore
  const h2 = ["visto", "novo"].every((p) => sum[p].v3.ex > 0 && sum[p].v3.t >= 2);
  const h3 = ["visto", "novo"].every((p) => speed[p].e30.m > COST && speed[p].e30.t >= 2);
  const ds = [...days].sort();
  const json = { generatedAt: new Date().toISOString(), cost: COST, syms: UNI.length, days: { n: ds.length, from: ds[0], to: ds.at(-1), newFrom: NEW_FROM }, minutes, sum, vars, all: { v2: sumAlerts(A.v2), v3: sumAlerts(A.v3) }, speed, verdict: { h1, h2, h3 } }; // prettier-ignore
  await writeFile("data/escadinha-hora-study.json", `${JSON.stringify(json, null, 1)}\n`);
  await writeFile("docs/ESTUDO-ESCADINHA-HORA.md", report(json));
  console.log(report(json));
}

const pc = (x, d = 0) => (x == null ? "–" : `${(x * 100).toFixed(d).replace(".", ",")}%`);
const nt = (x) => (x == null ? "–" : x.toFixed(1).replace(".", ","));

function report(j) {
  const row = (label, p, k) => {
    const x = j.sum[p][k];
    return `| ${label} | ${x.onMin} | ${pc(x.onWrong)} | ${x.n} | ${pc(x.wrong)} | ${pc(x.hit)} | ${pc(x.fp)} (${x.fpN}) | ${pc(x.keep)} | ${pc(x.ex, 2)} (t ${nt(x.t)}) | ${pc(x.sobra)} | ${x.minLo?.toFixed(0) ?? "–"} |`; // prettier-ignore
  };
  const sp = (p) => {
    const x = j.speed[p];
    return `| ${p} (${x.days} pregões) | ${pc(x.e30.m, 3)} (t ${nt(x.e30.t)}) | ${pc(x.e60.m, 3)} (t ${nt(x.e60.t)}) | ${x.ic.m?.toFixed(3).replace(".", ",") ?? "–"} (t ${nt(x.ic.t)}) |`; // prettier-ignore
  };
  const v = (k, x) => `| ${k} | ${x.n} | ${pc(x.wrong)} | ${pc(x.hit)} | ${pc(x.fp)} (${x.fpN}) | ${pc(x.ex, 2)} (t ${nt(x.t)}) | ${pc(x.sobra)} |`; // prettier-ignore
  return `# Estudo: escadinha v3 (hora contínua + momentum) e Velocidade

Gerado por \`scripts/escadinha-hora-study.mjs\` em ${j.generatedAt.slice(0, 10)}. ${j.syms} ativos, ${j.days.n} pregões de barras de 1 min com pré e pós (${j.days.from} a ${j.days.to}). "Visto" = até 15/12 (já usado no estudo de latência); "novo" = de ${j.days.newFrom} em diante. Custo BTG ida e volta ${pc(j.cost, 3)}. Regras registradas no cabeçalho do script antes de rodar. Material educacional, não é recomendação.

## v2 (até 23/12) × v3

"Marca errada" = 🪜 aceso sem que a última hora tenha sido subida contínua com momentum, por uma régua que não é a da regra (eficiência de Kaufman ≥ 0,5 em passos de 5 min, alta acima do custo, 15 min subindo). "Falso positivo" = depois do aviso caiu 1 ATR de 5 min antes de subir 2.

| Regra | minutos acesos | marca errada (aceso) | avisos | marca errada (no aviso) | acerto | falso positivo (nº) | guarda ≥ 2/3 da alta em 30 min | excesso s/ sorteio | sobra da perna | min desde o fundo |
|---|---|---|---|---|---|---|---|---|---|---|
${row("v2, visto", "visto", "v2")}
${row("**v3, visto**", "visto", "v3")}
${row("v2, novo", "novo", "v2")}
${row("**v3, novo**", "novo", "v3")}

## Velocidade: os 5 mais rápidos contra a média dos ativos

| Período | 30 min seguintes | 60 min seguintes | correlação de postos (30 min) |
|---|---|---|---|
${sp("visto")}
${sp("novo")}

## Sensibilidade da v3 (todo o período; informativo, a regra não muda por ela)

| Variação | avisos | marca errada (no aviso) | acerto | falso positivo (nº) | excesso | sobra |
|---|---|---|---|---|---|---|
${v("**v3 publicada**", j.all.v3)}
${Object.entries(j.vars).map(([k, x]) => v(k, x)).join("\n")}

## Veredito (critérios registrados)

- H1, a 🪜 reflete subida contínua com momentum melhor que a v2: **${j.verdict.h1 ? "passa" : "não passa"}**.
- H2, vantagem para comprar no aviso: **${j.verdict.h2 ? "passa" : "não passa"}**.
- H3, vantagem para comprar os mais rápidos: **${j.verdict.h3 ? "passa" : "não passa"}**.
`; // prettier-ignore
}

if (import.meta.url === `file://${process.argv[1]}`) main();
