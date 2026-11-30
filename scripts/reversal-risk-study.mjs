// Estudo do motor de risco de reversão (assets/reversal-risk.js): 60 pregões de barras de 5 min do Yahoo (com
// pré/pós) de índices e ETFs dos EUA. A cada 10 min do pregão (10:30–15:00 ET) com tendência na última hora, mede o
// risco e o que o preço fez nos 60 min seguintes. → data/reversal-risk-study.json + docs/ESTUDO-REVERSAO-PROFUNDA.md.
// Regras de aprovação REGISTRADAS antes de rodar (30/11/2026), no teste (último 1/3 dos pregões):
//   (a) virada em 60 min com risco alto/confirmado ≥ virada com risco baixo + 10 p.p.;
//   (b) bootstrap por pregão (2.000 sorteios) p < 0,05 para essa diferença;
//   (c) pelo menos 30 pontos alto/confirmado no teste.
// Virada = nos 60 min seguintes o preço devolve ≥ 50% do que andou na hora anterior (mínimo 0,15%).
// Modo sombra: aprovar não cria aviso nem ordem. Uso: node scripts/reversal-risk-study.mjs [SYM,…]
// Material educacional; não é recomendação de investimento.
import { writeFile } from "node:fs/promises";
import { RR, reversalRisk } from "../assets/reversal-risk.js";
import { nyClock } from "../assets/sessions.js";

const ROOT = new URL("../", import.meta.url);
const SYMS = (process.argv[2] ?? "SPY,QQQ,IWM,SOXX,SMH,XLK,TQQQ,SOXL").split(",");
const STEP = 2; // a cada 2 barras (10 min)

async function bars5m(sym) {
  const u = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=5m&range=60d&includePrePost=true`; // prettier-ignore
  const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error(`${sym}: HTTP ${r.status}`);
  const res = (await r.json())?.chart?.result?.[0];
  const q = res?.indicators?.quote?.[0];
  if (!res?.timestamp || !q) throw new Error(`${sym}: sem barras`);
  const out = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
  res.timestamp.forEach((t, i) => {
    if (![q.open[i], q.high[i], q.low[i], q.close[i]].every((x) => Number.isFinite(x))) return;
    const m = nyClock(t * 1000).min;
    out.t.push(t);
    out.o.push(q.open[i]);
    out.h.push(q.high[i]);
    out.l.push(q.low[i]);
    out.c.push(q.close[i]);
    out.v.push(q.volume[i] ?? 0);
    out.s.push(m < 570 ? "pre" : m < 960 ? "reg" : "post");
  });
  return out;
}

/** Fatia de um dia (para o motor não varrer 60 pregões a cada ponto). */
function byDay(b) {
  const days = new Map();
  b.t.forEach((t, i) => {
    const d = nyClock(t * 1000).date;
    if (!days.has(d)) days.set(d, []);
    days.get(d).push(i);
  });
  return [...days].map(([date, ix]) => {
    const pick = (k) => ix.map((i) => b[k][i]);
    return { date, bars: { t: pick("t"), o: pick("o"), h: pick("h"), l: pick("l"), c: pick("c"), v: pick("v"), s: pick("s") } }; // prettier-ignore
  });
}

function points(sym, b) {
  const out = [];
  for (const { date, bars } of byDay(b)) {
    for (let i = 0; i < bars.t.length; i += STEP) {
      const ms = bars.t[i] * 1000;
      const m = nyClock(ms).min;
      if (bars.s[i] !== "reg" || m < 630 || m > 900) continue; // 10:30–15:00: hora inteira antes e 60 min depois
      const r = reversalRisk(bars, ms);
      if (!r?.dir) continue;
      const c0 = bars.c[i];
      const back = bars.c[Math.max(0, i - RR.n)];
      const moved = Math.abs(c0 - back) / back;
      const fwd = bars.c.slice(i + 1, i + 13).filter(Number.isFinite);
      if (fwd.length < 10) continue;
      const worst = r.dir > 0 ? Math.min(...fwd) : Math.max(...fwd);
      const giveBack = (r.dir * (c0 - worst)) / c0; // quanto andou CONTRA a tendência, em fração do preço
      const need = Math.max(0.5 * moved, 0.0015);
      const at30 = fwd[5] ?? fwd.at(-1);
      out.push({
        sym,
        date,
        level: r.level,
        score: r.score,
        parts: Object.fromEntries(r.parts.map((x) => [x.id, x.s])),
        rev: giveBack >= need,
        ret30: (-r.dir * (at30 - c0)) / c0, // retorno CONTRA a tendência (positivo = virou)
        ret60: (-r.dir * (fwd.at(-1) - c0)) / c0,
      });
    }
  }
  return out;
}

const pct = (x) => (x == null ? null : Math.round(x * 1000) / 10);
const bp = (x) => (x == null ? null : Math.round(x * 1e5) / 10);
function stats(xs) {
  if (!xs.length) return { n: 0, rev: null, ret30: null, ret60: null };
  const m = (k) => xs.reduce((a, x) => a + x[k], 0) / xs.length;
  return { n: xs.length, rev: pct(xs.filter((x) => x.rev).length / xs.length), ret30: bp(m("ret30")), ret60: bp(m("ret60")) }; // prettier-ignore
}
const hi = (x) => x.level === "alto" || x.level === "confirmado";

/** Bootstrap por pregão da diferença P(virada | alto+) − P(virada | baixo). */
function bootstrap(xs, B = 2000) {
  const days = [...new Set(xs.map((x) => x.date))];
  const by = new Map(days.map((d) => [d, xs.filter((x) => x.date === d)]));
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let le = 0;
  for (let k = 0; k < B; k++) {
    const pick = Array.from({ length: days.length }, () =>
      by.get(days[Math.floor(rnd() * days.length)]),
    ).flat();
    const a = pick.filter(hi);
    const z = pick.filter((x) => x.level === "baixo");
    if (!a.length || !z.length) continue;
    const d = a.filter((x) => x.rev).length / a.length - z.filter((x) => x.rev).length / z.length;
    if (d <= 0) le++;
  }
  return Math.round((le / B) * 1000) / 1000;
}

function summarize(xs) {
  const lv = Object.fromEntries(["baixo", "medio", "alto", "confirmado"].map((L) => [L, stats(xs.filter((x) => x.level === L))])); // prettier-ignore
  const comp = Object.fromEntries(
    Object.keys(RR.weights).map((id) => {
      const has = xs.filter((x) => id in x.parts);
      return [id, { on: stats(has.filter((x) => x.parts[id] >= 0.5)), off: stats(has.filter((x) => x.parts[id] < 0.5)) }]; // prettier-ignore
    }),
  );
  return { all: stats(xs), high: stats(xs.filter(hi)), levels: lv, comp };
}

async function main() {
  const all = [];
  const errors = [];
  for (const s of SYMS) {
    try {
      all.push(...points(s, await bars5m(s)));
    } catch (e) {
      errors.push(String(e.message ?? e));
    }
  }
  const days = [...new Set(all.map((x) => x.date))].sort();
  const cut = days[Math.floor((days.length * 2) / 3)];
  const train = all.filter((x) => x.date < cut);
  const test = all.filter((x) => x.date >= cut);
  const T = summarize(test);
  const gain = T.high.rev != null && T.levels.baixo.rev != null ? Math.round((T.high.rev - T.levels.baixo.rev) * 10) / 10 : null; // prettier-ignore
  const p = bootstrap(test);
  const rules = { a: gain != null && gain >= 10, b: p < 0.05, c: T.high.n >= 30 };
  const out = {
    generated: new Date().toISOString(),
    syms: SYMS,
    errors,
    days: days.length,
    first: days[0],
    last: days.at(-1),
    cut,
    params: RR,
    train: summarize(train),
    test: T,
    gain,
    p,
    rules,
    approved: rules.a && rules.b && rules.c,
  };
  await writeFile(new URL("data/reversal-risk-study.json", ROOT), JSON.stringify(out, null, 1));
  await writeFile(new URL("docs/ESTUDO-REVERSAO-PROFUNDA.md", ROOT), renderDoc(out));
  console.log(
    JSON.stringify({ n: all.length, days: days.length, gain, p, approved: out.approved, errors }),
  );
}

const f = (x, suf = "") => (x == null ? "—" : `${x}${suf}`);
const NAMES = { baixo: "Baixo", medio: "Médio", alto: "Alto", confirmado: "Virada confirmada" };
const LBL = { sweep: "Varrida de liquidez", vwap: "Perdeu a VWAP", flow: "Pressão divergente (CVD estimado)", absorb: "Absorção", struct: "Quebra de estrutura", erDrop: "Eficiência caindo", noProg: "Volatilidade sem avanço" }; // prettier-ignore
function renderDoc(o) {
  const lvRow = (L, s) =>
    `| ${NAMES[L]} | ${s.n} | ${f(s.rev, "%")} | ${f(s.ret30, " bp")} | ${f(s.ret60, " bp")} |`;
  const tbl = (S) => [
    "| Nível | Pontos | Virou em 60 min | Ret. 30 min contra a tendência | Ret. 60 min |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...Object.entries(S.levels).map(([L, s]) => lvRow(L, s)),
    `| **Todos com tendência** | ${S.all.n} | ${f(S.all.rev, "%")} | ${f(S.all.ret30, " bp")} | ${f(S.all.ret60, " bp")} |`,
  ];
  const ok = (b) => (b ? "sim" : "não");
  return [
    "# Estudo: motor de risco de reversão profunda",
    "",
    `> \`node scripts/reversal-risk-study.mjs\` → \`data/reversal-risk-study.json\`. Gerado em ${o.generated.slice(0, 16).replace("T", " ")} UTC.`,
    `> ${o.syms.join(", ")} · ${o.days} pregões (${o.first} a ${o.last}) · barras de 5 min do Yahoo · ponto a cada 10 min, 10:30–15:00 ET, só com tendência na última hora.`,
    `> Treino antes de ${o.cut}, teste a partir dele. Pesos e regras registrados em 30/11/2026, antes de rodar. Modo sombra.`,
    "> Material educacional; não é recomendação de investimento.",
    "",
    `## Resultado: **${o.approved ? "aprovado" : "reprovado"}**`,
    "",
    `- (a) virada com risco alto/confirmado ≥ risco baixo + 10 p.p.: **${ok(o.rules.a)}** (${f(o.gain, " p.p.")})`,
    `- (b) bootstrap por pregão p < 0,05: **${ok(o.rules.b)}** (p = ${o.p})`,
    `- (c) ≥ 30 pontos alto/confirmado no teste: **${ok(o.rules.c)}** (${o.test.high.n})`,
    "",
    "Virada = nos 60 min seguintes o preço devolve ≥ 50% do que andou na hora anterior (mínimo 0,15%). Retornos em pontos-base, positivos = a favor da virada.",
    "",
    "## Teste (último 1/3)",
    "",
    ...tbl(o.test),
    "",
    "## Treino (2/3 iniciais, só para conferir estabilidade)",
    "",
    ...tbl(o.train),
    "",
    "## Cada componente no teste (ligado = força ≥ 0,5)",
    "",
    "| Componente | Ligado: pontos | Ligado: virou | Desligado: virou |",
    "| --- | ---: | ---: | ---: |",
    ...Object.entries(o.test.comp).map(
      ([id, c]) => `| ${LBL[id]} | ${c.on.n} | ${f(c.on.rev, "%")} | ${f(c.off.rev, "%")} |`,
    ),
    "",
    "## Limites dos dados",
    "",
    "- Sem fita de negócios: a pressão é estimada pela posição do fechamento na barra × volume (não é CVD de verdade).",
    "- Pré e pós-mercado vêm sem volume no Yahoo: lá o motor roda só com preço (varrida, VWAP, estrutura, eficiência, amplitude).",
    "- 60 pregões é o máximo de barras de 5 min do Yahoo; amostra curta, pontos de 10 em 10 min são correlacionados (por isso o bootstrap é por pregão).",
    ...(o.errors.length ? ["", `Falhas na coleta: ${o.errors.join("; ")}`] : []),
    "",
  ].join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) main();
