// Previsão da direção do Nasdaq (QQQ) nos 60 min seguintes a partir do pêndulo e de variáveis de mercado.
// Pedido do usuário em 30/11/2026: "aumentar significativamente o acerto da direção nos 60 min seguintes".
// Dados: barras de 60 min do Yahoo com pré/pós de ~2 anos (o máximo do Yahoo; as de 5 min só têm 60 pregões) e
// diário de 5 anos, para todos os ativos do pêndulo. Cada barra vale no FIM dela (sem olhar o futuro).
// Pontos: fim de cada hora do pregão regular (10:30 a 14:30 ET), alvo = sinal do QQQ da hora seguinte.
// Modelo: regressão logística com penalidade L2 fixa (λ = 1, registrado antes), variáveis padronizadas no treino;
// validação andando para a frente (treina com todos os meses anteriores, prevê o mês seguinte; só fora da amostra).
// Regras de aprovação REGISTRADAS antes de rodar (30/11/2026), sobre os meses fora da amostra:
//   A) acerto geral ≥ melhor referência + 3 p.p. e bootstrap por pregão p < 0,05; OU
//   B) nos 20% de maior confiança: acerto ≥ 58%, ≥ 150 pontos e p < 0,05 contra a taxa de alta desses pontos.
// Referências: sempre alta, maioria do treino, momentum (sinal da última hora), reversão, sinal da nota do pêndulo.
// Família de regras simples (2ª rodada, REGISTRADA em 30/11/2026 antes de calcular, depois de a logística de 17
// variáveis perder para o sinal da nota): R1 sinal da nota; R2 só fora do Neutro (|nota| ≥ 20); R3 só nas faixas
// fortes (|nota| ≥ 60); R4 = R2 com a nota andando no mesmo sentido na última hora; R5 logística enxuta (nota,
// variação da nota, QQQ no dia, VIX, curva do VIX; λ = 10) nos 20% mais confiantes. Bonferroni: p < 0,01 em cada.
// Aprova uma regra se: cobre ≥ 15% das horas, acerta ≥ 56% e ≥ taxa de alta das mesmas horas + 3 p.p., bootstrap
// por pregão p < 0,01 contra "sempre alta" nas mesmas horas, e vale nas duas metades do período (acerto ≥ 54%).
// 3ª rodada (REGISTRADA em 30/11/2026 antes de calcular; literatura: o momentum intradiário é mais forte com
// volatilidade alta, Gao, Han, Li e Zhou 2018): R6 = R1 só em dias com VIX acima da mediana de 250 pregões;
// R7 = R2 só nesses dias. Família passa a ter 7 testes: Bonferroni p < 0,007.
// 4ª rodada (REGISTRADA em 30/11/2026 antes de calcular, em horas ainda não usadas): H8 = 1ª hora do pregão
// (abertura 9:30 → 10:30) na direção da nota do pêndulo às 9:30 (pré-mercado, futuros); H9 = 1ª hora contra o gap
// quando |gap| ≥ 1 desvio de um dia; H10 = momentum intradiário (Gao, Han, Li e Zhou 2018): às 14:30, direção do
// QQQ desde o fechamento anterior prevê 14:30 → 15:30. Família com 10 testes: Bonferroni p < 0,005.
// → data/pend-forecast-model.json (pesos para o app) + data/pend-forecast-study.json + docs/ESTUDO-PREVISAO-60MIN.md
// Uso: node scripts/pend-forecast-study.mjs [--cache <pasta>]. Material educacional; não é recomendação.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { REGIME_SYMS, regimeAt } from "../assets/regime-history.js";
import { nyClock } from "../assets/sessions.js";
import { FEATURES, featuresAt, fitLogit, predict, standardize } from "../assets/pend-forecast.js";

const ROOT = new URL("../", import.meta.url);
const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : null;
};
const CACHE = arg("--cache");
const EXTRA = ["QQQ", "SPY", "TLT", "HYG", "IEF", "SOXX", "^VIX", "^VIX3M"];
const SYMS = [...new Set([...REGIME_SYMS, ...EXTRA])];

async function yahoo(sym, interval, range) {
  const file = CACHE ? `${CACHE}/${sym.replace(/[^A-Za-z0-9]/g, "_")}_${interval}.json` : null;
  if (file) {
    try {
      return JSON.parse(await readFile(file, "utf8"));
    } catch {
      /* baixa */
    }
  }
  const u = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${interval}&range=${range}&includePrePost=${interval !== "1d"}`; // prettier-ignore
  const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(`${sym} ${interval}: HTTP ${r.status}`);
  const res = (await r.json())?.chart?.result?.[0];
  const q = res?.indicators?.quote?.[0];
  if (!res?.timestamp || !q) throw new Error(`${sym} ${interval}: vazio`);
  const out = { t: [], o: [], h: [], l: [], c: [], v: [] };
  res.timestamp.forEach((t, i) => {
    if (!Number.isFinite(q.close[i])) return;
    out.t.push(t);
    out.o.push(q.open[i] ?? q.close[i]);
    out.h.push(q.high[i] ?? q.close[i]);
    out.l.push(q.low[i] ?? q.close[i]);
    out.c.push(q.close[i]);
    out.v.push(q.volume[i] ?? 0);
  });
  if (file) await writeFile(file, JSON.stringify(out));
  return out;
}

/** Barras de 60 min com o carimbo no FIM da barra (a de 15:30 do pregão dura 30 min). */
function toClose(b) {
  const t = b.t.map((x) => {
    const m = nyClock(x * 1000).min;
    return x + (m === 930 ? 1800 : 3600);
  });
  const s = b.t.map((x) => {
    const m = nyClock(x * 1000).min;
    return m < 570 ? "pre" : m < 960 ? "reg" : "post";
  });
  return { ...b, t, s };
}

/** Diário { dates, close } alinhado às datas do SPY (último valor conhecido em feriado de um mercado). */
function dailyTable(d) {
  const dates = d.SPY.t.map((t) => nyClock(t * 1000).date);
  const close = {};
  for (const [sym, b] of Object.entries(d)) {
    const map = new Map(b.t.map((t, i) => [nyClock(t * 1000).date, b.c[i]]));
    let last = null;
    close[sym] = dates.map((dt) => (map.has(dt) ? (last = map.get(dt)) : last));
  }
  return { dates, close };
}

const binom = (k, n, p) => {
  // p-valor unilateral aproximado (normal) de k acertos em n com taxa p
  const z = (k - n * p) / Math.sqrt(n * p * (1 - p));
  return 0.5 * (1 + erf(-z / Math.SQRT2));
};
function erf(x) {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a); // prettier-ignore
  return s * y;
}
/** Bootstrap por pregão: P(acerto do modelo − acerto da referência ≤ 0). */
function bootDiff(rows, key, B = 2000) {
  const days = [...new Set(rows.map((r) => r.day))];
  const by = new Map(days.map((d) => [d, rows.filter((r) => r.day === d)]));
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let le = 0;
  for (let b = 0; b < B; b++) {
    let dm = 0;
    let n = 0;
    for (let k = 0; k < days.length; k++) {
      for (const r of by.get(days[Math.floor(rnd() * days.length)])) {
        dm += (r.hit ? 1 : 0) - (r[key] ? 1 : 0);
        n++;
      }
    }
    if (dm / n <= 0) le++;
  }
  return Math.round((le / B) * 1000) / 1000;
}

async function main() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const H = {};
  const D = {};
  const miss = [];
  for (const s of SYMS) {
    try {
      H[s] = toClose(await yahoo(s, "60m", "730d"));
      D[s] = await yahoo(s, "1d", "5y");
    } catch {
      miss.push(s);
    }
  }
  const daily = dailyTable(D);
  const series = Object.fromEntries(
    Object.entries(H).map(([s, b]) => [s, { t: b.t, c: b.c, s: b.s }]),
  );
  // pontos: fim das horas do pregão 10:30–14:30 com a hora seguinte inteira no pregão
  const q = H.QQQ;
  const rows = [];
  let prevScore = null;
  for (let i = 0; i < q.t.length - 1; i++) {
    const t = q.t[i];
    const { min, date } = nyClock(t * 1000);
    if (q.s[i] !== "reg" || min < 630 || min > 870 || q.t[i + 1] - t !== 3600) continue;
    const rg = regimeAt(t, daily, series);
    const rg1 = regimeAt(t - 3600, daily, series);
    if (!rg) continue;
    const f = featuresAt({ t, daily, H, score: rg.score, scorePrev: rg1?.score ?? prevScore });
    prevScore = rg.score;
    if (!f) continue;
    const y = q.c[i + 1] > q.c[i] ? 1 : 0;
    rows.push({ t, day: date, month: date.slice(0, 7), x: f, y, ret: q.c[i + 1] / q.c[i] - 1 });
  }
  // 1ª hora do pregão (H8, H9): ponto às 9:30, entrada na abertura, saída no fim da 1ª barra regular
  const openRows = [];
  for (let j = 1; j < q.t.length; j++) {
    if (q.s[j] !== "reg" || q.s[j - 1] === "reg") continue; // 1ª barra regular do dia
    const t0 = q.t[j] - 3600;
    const { date } = nyClock(t0 * 1000);
    const rg = regimeAt(t0, daily, series);
    let idx = daily.dates.indexOf(date) - 1;
    if (idx < 0) idx = daily.dates.length - 1;
    const pc = daily.close.QQQ[idx];
    const r = [];
    for (let k = Math.max(1, idx - 59); k <= idx; k++)
      r.push(daily.close.QQQ[k] / daily.close.QQQ[k - 1] - 1);
    const m = r.reduce((x, y) => x + y, 0) / r.length;
    const sd = Math.sqrt(r.reduce((x, y) => x + (y - m) ** 2, 0) / (r.length - 1));
    if (!rg || !(pc > 0) || !(sd > 0) || !(q.o[j] > 0)) continue;
    openRows.push({ t: t0, day: date, month: date.slice(0, 7), score: rg.score, gapz: (q.o[j] / pc - 1) / sd, y: q.c[j] > q.o[j] ? 1 : 0 }); // prettier-ignore
  }
  const months = [...new Set(rows.map((r) => r.month))].sort();
  const oos = [];
  const START = 6; // 6 meses de treino antes do primeiro mês previsto
  let last = null;
  for (let k = START; k < months.length; k++) {
    const train = rows.filter((r) => r.month < months[k]);
    const test = rows.filter((r) => r.month === months[k]);
    const st = standardize(train.map((r) => r.x));
    const w = fitLogit(
      train.map((r) => st.z(r.x)),
      train.map((r) => r.y),
      { lambda: 1 },
    );
    const up = train.filter((r) => r.y).length / train.length;
    for (const r of test) {
      const p = predict(w, st.z(r.x));
      const pred = p >= 0.5 ? 1 : 0;
      const ix = (id) => FEATURES.indexOf(id);
      oos.push({
        ...r,
        p,
        conf: Math.abs(p - 0.5),
        hit: pred === r.y,
        bUp: r.y === 1,
        bMaj: (up >= 0.5 ? 1 : 0) === r.y,
        bMom: (r.x[ix("r1h")] > 0 ? 1 : 0) === r.y,
        bRev: (r.x[ix("r1h")] < 0 ? 1 : 0) === r.y,
        bPend: (r.x[ix("score")] > 0 ? 1 : 0) === r.y,
      });
    }
    last = { w, st, up };
  }
  // ---------- família de regras simples (todas as horas a partir do 1º mês previsto) ----------
  const ixf = (id) => FEATURES.indexOf(id);
  const SMALL = ["score", "dScore", "zDay", "vixZ", "term"].map(ixf);
  const pick = (x) => SMALL.map((j) => x[j]);
  const r5 = new Map();
  for (let k = START; k < months.length; k++) {
    const train = rows.filter((r) => r.month < months[k]);
    const st5 = standardize(train.map((r) => pick(r.x)));
    const w5 = fitLogit(
      train.map((r) => st5.z(pick(r.x))),
      train.map((r) => r.y),
      { lambda: 10 },
    );
    const tr = train
      .map((r) => Math.abs(predict(w5, st5.z(pick(r.x))) - 0.5))
      .sort((a, b) => b - a);
    const cut = tr[Math.floor(tr.length * 0.2)];
    for (const r of rows.filter((x) => x.month === months[k])) {
      const p = predict(w5, st5.z(pick(r.x)));
      if (Math.abs(p - 0.5) >= cut) r5.set(r.t, p >= 0.5 ? 1 : 0);
    }
  }
  const evalRows = rows.filter((r) => r.month >= months[START]);
  const sc = (r) => r.x[ixf("score")] * 100;
  const ds = (r) => r.x[ixf("dScore")] * 100;
  const RULES = {
    R1: (r) => (sc(r) === 0 ? null : sc(r) > 0 ? 1 : 0),
    R2: (r) => (Math.abs(sc(r)) >= 20 ? (sc(r) > 0 ? 1 : 0) : null),
    R3: (r) => (Math.abs(sc(r)) >= 60 ? (sc(r) > 0 ? 1 : 0) : null),
    R4: (r) =>
      Math.abs(sc(r)) >= 20 && Math.sign(ds(r)) === Math.sign(sc(r)) ? (sc(r) > 0 ? 1 : 0) : null,
    R5: (r) => (r5.has(r.t) ? r5.get(r.t) : null),
    R6: (r) => (r.x[ixf("vixLvl")] > 0 && sc(r) !== 0 ? (sc(r) > 0 ? 1 : 0) : null),
    R7: (r) => (r.x[ixf("vixLvl")] > 0 && Math.abs(sc(r)) >= 20 ? (sc(r) > 0 ? 1 : 0) : null),
  };
  // modelo enxuto final (R5) para o app: treinado com todas as horas; corte = 20% mais confiantes do próprio treino
  const stF = standardize(rows.map((r) => pick(r.x)));
  const wF = fitLogit(
    rows.map((r) => stF.z(pick(r.x))),
    rows.map((r) => r.y),
    { lambda: 10 },
  );
  const confF = rows
    .map((r) => Math.abs(predict(wF, stF.z(pick(r.x))) - 0.5))
    .sort((a, b) => b - a);
  const small = { features: SMALL.map((j) => FEATURES[j]), w: wF, mean: stF.mean, sd: stF.sd, cut: confF[Math.floor(confF.length * 0.2)] }; // prettier-ignore
  const PCUT = 0.05 / 10; // Bonferroni sobre as 10 regras registradas
  const half = evalRows[Math.floor(evalRows.length / 2)]?.day;
  const openEval = openRows.filter((r) => r.month >= months[START]);
  const SETS = { H8: openEval, H9: openEval };
  RULES.H8 = (r) => (r.score === 0 ? null : r.score > 0 ? 1 : 0);
  RULES.H9 = (r) => (Math.abs(r.gapz) >= 1 ? (r.gapz > 0 ? 0 : 1) : null);
  RULES.H10 = (r) => (nyClock(r.t * 1000).min === 870 && r.x[ixf("zDay")] !== 0 ? (r.x[ixf("zDay")] > 0 ? 1 : 0) : null); // prettier-ignore
  const family = Object.fromEntries(
    Object.entries(RULES).map(([id, f]) => {
      const set = SETS[id] ?? evalRows;
      const xs = set.map((r) => ({ ...r, pr: f(r) })).filter((r) => r.pr != null).map((r) => ({ ...r, hit: r.pr === r.y, bUp: r.y === 1 })); // prettier-ignore
      const up = xs.length ? xs.filter((r) => r.y).length / xs.length : 0;
      const a = xs.length ? xs.filter((r) => r.hit).length / xs.length : 0;
      const h1 = xs.filter((r) => r.day < half);
      const h2 = xs.filter((r) => r.day >= half);
      const acc2 = (ys) => (ys.length ? Math.round((1000 * ys.filter((r) => r.hit).length) / ys.length) / 10 : null); // prettier-ignore
      const p = bootDiff(xs, "bUp");
      const cov = xs.length / set.length;
      const pass = cov >= 0.15 && a >= 0.56 && a - Math.max(up, 1 - up) >= 0.03 && p < PCUT && acc2(h1) >= 54 && acc2(h2) >= 54; // prettier-ignore
      return [id, { n: xs.length, cov: Math.round(cov * 1000) / 10, acc: Math.round(a * 1000) / 10, up: Math.round(up * 1000) / 10, p, h1: acc2(h1), h2: acc2(h2), pass }]; // prettier-ignore
    }),
  );
  const acc = (xs, k = "hit") => (xs.length ? xs.filter((r) => r[k]).length / xs.length : null);
  const pct = (x) => (x == null ? null : Math.round(x * 1000) / 10);
  const base = Object.fromEntries(
    ["bUp", "bMaj", "bMom", "bRev", "bPend"].map((k) => [k, pct(acc(oos, k))]),
  );
  const bestKey = Object.entries(base).sort((a, b) => b[1] - a[1])[0][0];
  const model = pct(acc(oos));
  const pA = bootDiff(oos, bestKey);
  const sorted = [...oos].sort((a, b) => b.conf - a.conf);
  const top = sorted.slice(0, Math.floor(sorted.length * 0.2));
  const topAcc = acc(top);
  const topUp = acc(top, "bUp");
  const topBase = Math.max(topUp, 1 - topUp);
  const pB = binom(top.filter((r) => r.hit).length, top.length, topBase);
  const deciles = Array.from({ length: 5 }, (_, i) => {
    const xs = sorted.slice(
      Math.floor((i * sorted.length) / 5),
      Math.floor(((i + 1) * sorted.length) / 5),
    );
    return { q: i + 1, n: xs.length, acc: pct(acc(xs)), up: pct(acc(xs, "bUp")), minConf: Math.round(Math.min(...xs.map((r) => r.conf)) * 1000) / 1000 }; // prettier-ignore
  });
  const ruleA = model - base[bestKey] >= 3 && pA < 0.05;
  const ruleB = topAcc >= 0.58 && top.length >= 150 && pB < 0.05;
  // modelo final (todos os dados) para o app
  const st = standardize(rows.map((r) => r.x));
  const w = fitLogit(
    rows.map((r) => st.z(r.x)),
    rows.map((r) => r.y),
    { lambda: 1 },
  );
  const out = {
    generated: new Date().toISOString(),
    points: rows.length,
    oosPoints: oos.length,
    first: rows[0]?.day,
    last: rows.at(-1)?.day,
    oosFrom: months[START],
    missing: miss,
    features: FEATURES,
    model,
    base,
    bestKey,
    pA,
    top: {
      n: top.length,
      acc: pct(topAcc),
      up: pct(topUp),
      p: Math.round(pB * 1000) / 1000,
      cut: top.at(-1)?.conf,
    },
    deciles,
    rules: { A: ruleA, B: ruleB },
    family,
    small,
    familyWinner: Object.entries(family).find(([, v]) => v.pass)?.[0] ?? null,
    approved: ruleA || ruleB || Object.values(family).some((v) => v.pass),
    final: { w, mean: st.mean, sd: st.sd, topCut: top.at(-1)?.conf ?? null },
    coef: Object.fromEntries(FEATURES.map((f, i) => [f, Math.round(w[i + 1] * 1000) / 1000])),
  };
  await writeFile(new URL("data/pend-forecast-study.json", ROOT), JSON.stringify(out, null, 1));
  await writeFile(new URL("data/pend-forecast-model.json", ROOT), JSON.stringify({ generated: out.generated, approved: out.approved, small: out.small, family: out.family, base, from: out.oosFrom, to: out.last }, null, 1)); // prettier-ignore
  await writeFile(new URL("docs/ESTUDO-PREVISAO-60MIN.md", ROOT), renderDoc(out));
  console.log(JSON.stringify({ points: rows.length, oos: oos.length, model, base, pA, top: out.top, family, approved: out.approved, miss: miss.length })); // prettier-ignore
  void last;
}

const FAM = { R1: "R1 sinal da nota", R2: "R2 fora do Neutro (|nota| ≥ 20)", R3: "R3 faixas fortes (|nota| ≥ 60)", R4: "R4 = R2 + nota andando a favor", R5: "R5 logística enxuta, 20% mais confiantes", R6: "R6 = R1 com VIX acima da mediana", R7: "R7 = R2 com VIX acima da mediana", H8: "H8 1ª hora na direção da nota das 9:30", H9: "H9 1ª hora contra gap ≥ 1σ", H10: "H10 momentum do dia às 14:30" }; // prettier-ignore
const NAMES = { bUp: "Sempre alta", bMaj: "Maioria do treino", bMom: "Momentum (última hora)", bRev: "Reversão (última hora)", bPend: "Sinal da nota do pêndulo" }; // prettier-ignore
function renderDoc(o) {
  const ok = (b) => (b ? "sim" : "não");
  return [
    "# Estudo: direção do Nasdaq (QQQ) nos 60 min seguintes",
    "",
    `> \`node scripts/pend-forecast-study.mjs\` → \`data/pend-forecast-study.json\` + \`data/pend-forecast-model.json\`. Gerado em ${o.generated.slice(0, 16).replace("T", " ")} UTC.`,
    `> ${o.points} horas do pregão (${o.first} a ${o.last}); fora da amostra a partir de ${o.oosFrom}: ${o.oosPoints} horas. Barras de 60 min do Yahoo (pré/pós), diário de 5 anos.`,
    "> Regras e penalidade registradas em 30/11/2026, antes de rodar. Material educacional; não é recomendação de investimento.",
    "",
    `## Resultado: **${o.approved ? "aprovado" : "reprovado"}**`,
    "",
    `- A) acerto geral ≥ melhor referência + 3 p.p. com p < 0,05: **${ok(o.rules.A)}** (modelo ${o.model}% × ${NAMES[o.bestKey]} ${o.base[o.bestKey]}%, p = ${o.pA})`,
    `- B) 20% de maior confiança: acerto ≥ 58%, ≥ 150 pontos, p < 0,05: **${ok(o.rules.B)}** (${o.top.acc}% em ${o.top.n}; alta nesses pontos ${o.top.up}%; p = ${o.top.p})`,
    "",
    "## Regras simples (2ª e 3ª rodadas, registradas antes de calcular; 10 testes, Bonferroni p < 0,005; H8/H9 sobre a 1ª hora do pregão)",
    "",
    "| Regra | Horas | Cobertura | Acerto | Horas em alta | 1ª metade | 2ª metade | p | Passa |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |",
    ...Object.entries(o.family).map(([id, v]) => `| ${FAM[id]} | ${v.n} | ${v.cov}% | ${v.acc}% | ${v.up}% | ${v.h1}% | ${v.h2}% | ${v.p} | ${v.pass ? "sim" : "não"} |`), // prettier-ignore
    "",
    "## Logística de 17 variáveis (1ª rodada), fora da amostra",
    "",
    "| Regra | Acerto da direção em 60 min |",
    "| --- | ---: |",
    `| **Modelo** | **${o.model}%** |`,
    ...Object.entries(o.base).map(([k, v]) => `| ${NAMES[k]} | ${v}% |`),
    "",
    "## Por faixa de confiança (1 = mais confiante)",
    "",
    "| Faixa | Pontos | Acerto | Horas em alta | Confiança mínima |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...o.deciles.map((d) => `| ${d.q} | ${d.n} | ${d.acc}% | ${d.up}% | ${d.minConf} |`),
    "",
    "## Pesos do modelo final (variáveis padronizadas)",
    "",
    "| Variável | Peso |",
    "| --- | ---: |",
    ...Object.entries(o.coef).map(([k, v]) => `| ${k} | ${v} |`),
    "",
    "Pontos de hora em hora são correlacionados dentro do dia; por isso o p-valor do critério A é por bootstrap de pregões.",
    ...(o.missing.length ? ["", `Sem dados: ${o.missing.join(", ")}.`] : []),
    "",
  ].join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
