// Estudo F5 — Alocação (aloc-v1) em décadas: Nasdaq 100 3x sintético desde 1985.
//
// Por quê: o estudo F1 (scripts/alloc-study.mjs) cobre só 2 anos de data/hist. Aqui o mesmo motor roda num
// "TQQQ sintético" montado com o Nasdaq 100 (^NDX) desde 1985, atravessando 2000–2002, 2008, 2020 e 2022.
//
// Série sintética (diária): r3 = 3 × r_NDX − (2 × (juro curto + 0,3%) + 0,95%) / 252. Juro curto = ^IRX (T-bill 13
// semanas). Abertura/máxima/mínima = 3 × o movimento do NDX desde o fechamento anterior (mínimo 1% do fechamento).
// Validação: correlação dos retornos diários e diferença anual contra o TQQQ real desde 2010.
//
// Janelas: começo a cada 6 meses; horizontes de 2 e 5 anos; e uma corrida única de 1986 até hoje.
// Divisão cronológica: janelas que começam antes de 2010 (só sintético) × a partir de 2010 (período do TQQQ).
//
// CRITÉRIOS REGISTRADOS ANTES DE RODAR (09/12/2026; não reajustar pelo resultado):
//  L1 — proteção: queda máxima do motor < comprar e segurar em ≥ 90% das janelas de 5 anos, nas DUAS metades.
//  L2 — eficiência: Calmar do motor > comprar e segurar em ≥ 60% das janelas de 5 anos, nas DUAS metades.
//  L3 — regra de volta (r = 4%): Calmar > motor sem volta em ≥ 60% das janelas de 5 anos, nas DUAS metades,
//       e queda máxima mediana < a de comprar e segurar.
//
// Uso: node scripts/alloc-long-study.mjs [--fetch]  (--fetch baixa NDX, TQQQ e IRX do Yahoo para data/long/)
// Saída: data/alloc-long-study.json e docs/ESTUDO-ALOCACAO-LONGO.md. Material educacional.
import fs from "node:fs";
import { parseHistCsv } from "../assets/ls-input.js";
import { evalPosition, freshAsset, freshCat, params, reentryOk, regimeOf, stageOrder } from "../assets/alloc-engine.js"; // prettier-ignore
import { exitCost } from "../assets/broker-costs.js";

const P = params();
const CAP = 10_000;
const TAIL = 300; // o motor só precisa da janela do ATR/MM50/MM200; o topo segue guardado no estado
const DIR = "data/long";

async function fetchYahoo(sym, file) {
  const u = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?period1=0&period2=1900000000&interval=1d&events=div%7Csplit`; // prettier-ignore
  const j = await (await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } })).json();
  const r = j.chart.result[0];
  const q = r.indicators.quote[0];
  const adj = r.indicators.adjclose?.[0]?.adjclose;
  const rows = [];
  r.timestamp.forEach((t, i) => {
    const c = q.close[i];
    if (!(c > 0)) return;
    const k = adj?.[i] ? adj[i] / c : 1;
    const day = new Date((t + r.meta.gmtoffset) * 1000).toISOString().slice(0, 10);
    const f = (x) => ((x || c) * k).toFixed(4);
    rows.push(`${day},${f(q.open[i])},${f(q.high[i])},${f(q.low[i])},${f(c)}`);
  });
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(`${DIR}/${file}.csv`, `date,o,h,l,c\n${rows.join("\n")}\n`);
}

if (process.argv.includes("--fetch")) {
  for (const [s, f] of [
    ["^NDX", "NDX"],
    ["TQQQ", "TQQQ"],
    ["^IRX", "IRX"],
  ])
    await fetchYahoo(s, f);
}

const load = (f) => parseHistCsv(fs.readFileSync(`${DIR}/${f}.csv`, "utf8"));
const NDX = load("NDX");
const TQQQ = load("TQQQ");
const irx = new Map(load("IRX").map((r) => [r.date, r.c / 100]));

// ---- TQQQ sintético
const SPREAD = 0.003;
const FEE = 0.0095;
function synth(idx) {
  const out = [{ ...idx[0], o: 100, h: 100, l: 100, c: 100 }];
  let rf = 0.05;
  for (let i = 1; i < idx.length; i++) {
    const a = idx[i - 1];
    const b = idx[i];
    rf = irx.get(b.date) ?? rf;
    const drag = (2 * (rf + SPREAD) + FEE) / 252;
    const pc = out[i - 1].c;
    const m = (x) => Math.max(pc * 0.01, pc * (1 + 3 * (x / a.c - 1) - drag));
    out.push({ date: b.date, o: m(b.o), h: m(b.h), l: m(b.l), c: m(b.c) });
  }
  return out;
}
const S3 = synth(NDX);

// ---- validação contra o TQQQ real
function validate() {
  const sMap = new Map(S3.map((r, i) => [r.date, i]));
  const rs = [];
  const rt = [];
  for (let i = 1; i < TQQQ.length; i++) {
    const a = sMap.get(TQQQ[i - 1].date);
    const b = sMap.get(TQQQ[i].date);
    if (a == null || b == null || b !== a + 1) continue;
    rs.push(S3[b].c / S3[a].c - 1);
    rt.push(TQQQ[i].c / TQQQ[i - 1].c - 1);
  }
  const mean = (x) => x.reduce((s, v) => s + v, 0) / x.length;
  const ms = mean(rs);
  const mt = mean(rt);
  let cov = 0;
  let vs = 0;
  let vt = 0;
  rs.forEach((x, i) => {
    cov += (x - ms) * (rt[i] - mt);
    vs += (x - ms) ** 2;
    vt += (rt[i] - mt) ** 2;
  });
  const growth = (r) => r.reduce((g, x) => g * (1 + x), 1);
  const yrs = rs.length / 252;
  const cS = growth(rs) ** (1 / yrs) - 1;
  const cT = growth(rt) ** (1 / yrs) - 1;
  return { days: rs.length, from: TQQQ[1].date, corr: cov / Math.sqrt(vs * vt), cagrSynth: cS, cagrReal: cT, gap: cS - cT }; // prettier-ignore
}

// ---- simulação (mesma lógica do F1, com cauda curta)
function stats(eq) {
  let peak = eq[0];
  let mdd = 0;
  for (const v of eq) {
    peak = Math.max(peak, v);
    mdd = Math.max(mdd, 1 - v / peak);
  }
  const yrs = eq.length / 252;
  const cagr = Math.max(eq.at(-1), 1e-9) ** (1 / yrs) / eq[0] ** (1 / yrs) - 1;
  return { ret: eq.at(-1) / eq[0] - 1, cagr, mdd, calmar: mdd > 0 ? cagr / mdd : null };
}

function simulate(d0, b, start, end, { volta = false, r = 0.04 } = {}) {
  // reescala a janela para começar em 50 (custo do BTG depende do valor, não do preço)
  const k = 50 / d0[start].c;
  const d = d0.map((x, i) => (i < start - TAIL - 1 || i > end ? x : { date: x.date, o: x.o * k, h: x.h * k, l: x.l * k, c: x.c * k })); // prettier-ignore
  const p0 = d[start].c;
  let qty = Math.floor(CAP / p0);
  if (qty < 1) return null;
  let cash = CAP - qty * p0;
  let st = freshAsset(qty, p0, 0, d[start].date);
  let pending = 0;
  let buying = 0;
  let regPrev = null;
  const q0 = qty;
  let trades = 0;
  let inMkt = 0;
  const eq = [];
  const bh = [];
  const qBh = CAP / p0;
  let since = 0; // pregões desde a última operação
  for (let t = start; t <= end; t++) {
    const bar = d[t];
    since++;
    if (pending > 0 && qty > 0) {
      const q = Math.min(pending, qty);
      cash += q * bar.o - exitCost(q, bar.o).total;
      qty -= q;
      st = { ...st, reduced: (st.reduced ?? 0) + q, lastActDate: bar.date };
      trades++;
      since = 0;
      pending = 0;
    }
    if (buying > 0) {
      const q = Math.min(buying, Math.floor(cash / (bar.o * 1.001)));
      if (q > 0) {
        cash -= q * bar.o + exitCost(-q, bar.o).total;
        qty += q;
        st = { ...st, reduced: Math.max(0, (st.reduced ?? 0) - q), lastActDate: bar.date, peak: bar.o, lv: {}, refDate: bar.date }; // prettier-ignore
        trades++;
        since = 0;
      }
      buying = 0;
    }
    const cat = st.lv?.cat;
    if (qty > 0 && Number.isFinite(cat) && bar.l <= cat) {
      const fill = Math.min(bar.o, cat);
      cash += qty * fill - exitCost(qty, fill).total;
      st = { ...st, reduced: (st.reduced ?? 0) + qty, lastActDate: bar.date };
      qty = 0;
      trades++;
      since = 0;
    }
    const daily = d.slice(Math.max(0, t - TAIL), t + 1);
    const closes = daily.map((x) => x.c);
    const bench = { sym: "NDX", closes: b.slice(Math.max(0, t - TAIL), t + 1).map((x) => x.c) };
    if (qty > 0 || (volta && st.reduced > 0)) {
      const ev = evalPosition({ sym: "TQQQ", qty, price: bar.c, daily, h60: closes.slice(-40), bench, inverse: false, st }, P, { now: 0 }); // prettier-ignore
      if (!ev.noData && qty > 0) {
        st = { ...st, peak: ev.peak, lv: ev.lv };
        if (ev.stage && (ev.stage === 3 || since >= P.pauseDays))
          pending = stageOrder(ev.stage, st, qty, P);
      }
      if (volta && st.reduced > 0 && !ev.noData && !pending) {
        const reg = regimeOf(bench.closes, regPrev, P.hyst);
        regPrev = reg;
        ev.st = st;
        ev.paused = !!st.lastActDate && since < P.pauseDays;
        if (reentryOk(ev, reg)) {
          const eqNow = cash + qty * bar.c;
          const riskQ = (r * eqNow) / Math.max(1e-9, bar.c - freshCat(bar.c, ev.atr, P));
          buying = Math.floor(Math.min(st.reduced, riskQ, q0 - qty, cash / bar.c));
        }
      }
    }
    if (qty > 0) inMkt++;
    eq.push(cash + qty * bar.c);
    bh.push(qBh * bar.c);
  }
  return { from: d[start].date, to: d[end].date, trades, inMkt: inMkt / eq.length, motor: stats(eq), hold: stats(bh) }; // prettier-ignore
}

// ---- janelas
const FIRST = 260;
const idxOf = (date) => S3.findIndex((r) => r.date >= date);
const starts = [];
for (let y = 1986; y <= 2025; y++) {
  for (const m of ["01", "07"]) {
    const i = idxOf(`${y}-${m}-01`);
    if (i >= FIRST) starts.push(i);
  }
}
const H = { "2a": 504, "5a": 1260 };
const runs = {};
for (const [k, n] of Object.entries(H)) {
  runs[k] = starts
    .filter((s) => s + n < S3.length)
    .map((s) => {
      const base = simulate(S3, NDX, s, s + n);
      const v = simulate(S3, NDX, s, s + n, { volta: true });
      return base && v
        ? { ...base, volta: v.motor, voltaTrades: v.trades, voltaIn: v.inMkt }
        : null;
    })
    .filter(Boolean);
}
const full = simulate(S3, NDX, FIRST, S3.length - 1);
const fullV = simulate(S3, NDX, FIRST, S3.length - 1, { volta: true });

// ---- episódios
const EP = [
  ["Bolha da internet", "2000-03-01", "2002-12-31"],
  ["Crise de 2008", "2007-10-01", "2009-06-30"],
  ["Covid", "2020-02-01", "2020-12-31"],
  ["Juros 2022", "2021-11-01", "2023-06-30"],
];
const episodes = EP.map(([name, a, z]) => {
  const s = idxOf(a);
  const e = idxOf(z);
  const r = simulate(S3, NDX, s, e);
  const v = simulate(S3, NDX, s, e, { volta: true });
  return { name, ...r, volta: v.motor, voltaTrades: v.trades };
});

// ---- critérios
const half = (rows) => [
  rows.filter((r) => r.from < "2010-01-01"),
  rows.filter((r) => r.from >= "2010-01-01"),
];
const share = (rows, f) => (rows.length ? rows.filter(f).length / rows.length : null);
const med = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
const cal = (x) => x?.calmar ?? -9;
const five = runs["5a"];
const halves = half(five).map((rows) => ({
  n: rows.length,
  L1: share(rows, (r) => r.motor.mdd < r.hold.mdd),
  L2: share(rows, (r) => cal(r.motor) > cal(r.hold)),
  L3: share(rows, (r) => cal(r.volta) > cal(r.motor)),
  voltaVsHold: share(rows, (r) => cal(r.volta) > cal(r.hold)),
  mddMotor: med(rows.map((r) => r.motor.mdd)),
  mddVolta: med(rows.map((r) => r.volta.mdd)),
  mddHold: med(rows.map((r) => r.hold.mdd)),
  cagrMotor: med(rows.map((r) => r.motor.cagr)),
  cagrVolta: med(rows.map((r) => r.volta.cagr)),
  cagrHold: med(rows.map((r) => r.hold.cagr)),
  inMkt: med(rows.map((r) => r.inMkt)),
  inMktVolta: med(rows.map((r) => r.voltaIn)),
}));
const verdict = {
  L1: halves.every((h) => h.L1 >= 0.9),
  L2: halves.every((h) => h.L2 >= 0.6),
  L3: halves.every((h) => h.L3 >= 0.6 && h.mddVolta < h.mddHold),
};
const val = validate();

fs.writeFileSync(
  "data/alloc-long-study.json",
  `${JSON.stringify({ at: new Date().toISOString().slice(0, 10), validation: val, halves, verdict, full: { motor: full, volta: fullV }, episodes, windows: runs }, null, 1)}\n`, // prettier-ignore
);

// ---- relatório
const pct = (x) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : "–");
const ok = (b) => (b ? "**APROVADA**" : "**REPROVADA**");
const hRow = (label, h) =>
  `| ${label} | ${h.n} | ${pct(h.L1)} | ${pct(h.L2)} | ${pct(h.L3)} | ${pct(h.voltaVsHold)} | ${pct(h.mddHold)} | ${pct(h.mddMotor)} | ${pct(h.mddVolta)} | ${pct(h.cagrHold)} | ${pct(h.cagrMotor)} | ${pct(h.cagrVolta)} | ${pct(h.inMkt)} | ${pct(h.inMktVolta)} |`; // prettier-ignore
const two = runs["2a"];
const md = `# Estudo F5 — Alocação (aloc-v1) em décadas: Nasdaq 100 3x sintético desde 1985

Gerado por \`scripts/alloc-long-study.mjs\` em ${new Date().toISOString().slice(0, 10)}. Material educacional; não constitui recomendação de investimento.

## Por quê
O estudo F1 (\`docs/ESTUDO-ALOCACAO.md\`) usa só 2 anos. Aqui o mesmo motor (aloc-v1, parâmetros padrão) roda num **TQQQ sintético** montado com o Nasdaq 100 desde 1985, atravessando a bolha da internet, 2008, a Covid e 2022.

## Série sintética e validação
- Retorno diário = 3 × Nasdaq 100 − (2 × (T-bill 13 semanas + 0,3%) + 0,95%) ÷ 252; abertura/máxima/mínima = 3 × o movimento do índice desde o fechamento anterior.
- Contra o TQQQ real (${val.days} pregões desde ${val.from}): correlação diária **${val.corr.toFixed(4)}**; retorno anual sintético ${pct(val.cagrSynth)} × real ${pct(val.cagrReal)} (diferença ${pct(val.gap)} ao ano; o índice de preço não tem dividendos).
- Limites: o motor roda no fechamento diário (S1/S2 usam fechamentos diários no lugar das barras de 60 min); custos da tabela do BTG; stop de catástrofe executa no nível ou na abertura, o que for pior. Antes de 2010 não existia ETF 3x: é o que o motor TERIA feito com um instrumento assim.

## Critérios registrados antes de rodar
- **L1 proteção**: queda máxima do motor < comprar e segurar em ≥ 90% das janelas de 5 anos, nas duas metades → ${ok(verdict.L1)}
- **L2 eficiência**: Calmar do motor > comprar e segurar em ≥ 60% das janelas de 5 anos, nas duas metades → ${ok(verdict.L2)}
- **L3 regra de volta (4%)**: Calmar > motor sem volta em ≥ 60% das janelas, nas duas metades, e queda máx. mediana < a de segurar → ${ok(verdict.L3)}

## Janelas de 5 anos (começo a cada 6 meses; medianas)
| Metade | Janelas | L1 motor protege | L2 Calmar motor > segurar | L3 volta > sem volta | Calmar com volta > segurar | Queda máx. segurar | Queda máx. motor | Queda máx. com volta | Retorno anual segurar | Motor | Com volta | Tempo no mercado (motor) | Com volta |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
${hRow("1986–2009 (só sintético)", halves[0])}
${hRow("2010–2021 (período do TQQQ)", halves[1])}

Janelas de 2 anos (${two.length}): motor protege em ${pct(share(two, (r) => r.motor.mdd < r.hold.mdd))}; Calmar melhor que segurar em ${pct(share(two, (r) => cal(r.motor) > cal(r.hold)))}; com volta melhor que sem volta em ${pct(share(two, (r) => cal(r.volta) > cal(r.motor)))}.

## Corrida única ${full.from} → ${full.to}
| | Retorno total | Retorno anual | Queda máx. | Operações | Tempo no mercado |
|---|---|---|---|---|---|
| Comprar e segurar | ${pct(full.hold.ret)} | ${pct(full.hold.cagr)} | ${pct(full.hold.mdd)} | 0 | 100% |
| Motor | ${pct(full.motor.ret)} | ${pct(full.motor.cagr)} | ${pct(full.motor.mdd)} | ${full.trades} | ${pct(full.inMkt)} |
| Motor + volta (4%) | ${pct(fullV.motor.ret)} | ${pct(fullV.motor.cagr)} | ${pct(fullV.motor.mdd)} | ${fullV.trades} | ${pct(fullV.inMkt)} |

## Episódios
| Episódio | Período | Queda segurar | Queda motor | Retorno segurar | Retorno motor | Retorno com volta |
|---|---|---|---|---|---|---|
${episodes.map((e) => `| ${e.name} | ${e.from} → ${e.to} | ${pct(e.hold.mdd)} | ${pct(e.motor.mdd)} | ${pct(e.hold.ret)} | ${pct(e.motor.ret)} | ${pct(e.volta.ret)} |`).join("\n")}

## Leitura
${readout()}
`;
function readout() {
  const L = [];
  L.push(
    verdict.L1
      ? "- **Proteção confirmada em décadas**: o motor corta a queda máxima em praticamente todas as janelas, inclusive na bolha da internet, que zeraria um 3x segurado."
      : "- A proteção não se confirmou em todas as janelas; ver a tabela.",
  );
  L.push(
    verdict.L2
      ? "- O motor também melhora a relação retorno/queda (Calmar) na maioria das janelas."
      : "- **O custo da proteção é alto**: depois de sair, o motor fica fora (sem regra de volta) e perde as altas seguintes; o Calmar não supera o de segurar na maioria das janelas.",
  );
  L.push(
    verdict.L3
      ? "- A regra de volta (4%) passa no critério L3 (melhor que o motor parado em caixa, com queda bem menor que segurar), mas **não bate comprar e segurar em Calmar** na maioria das janelas (coluna ao lado) e contradiz o F1 de 2 anos. Ligar é decisão do usuário: troca retorno por queda menor."
      : "- A regra de volta segue **reprovada** como está: entra e sai demais (custo e serrote) e não melhora o Calmar de forma consistente. Fica desligada.",
  );
  L.push(
    "- **Por que o motor quase não fica no mercado** (mediana de 1–3% do tempo nas janelas de 5 anos): num 3x, a média de 50 dias (S2), o S3 e o stop em 5 ATR ficam dentro do ruído normal; a primeira correção comum do Nasdaq já leva à saída total. A proteção vem de estar em caixa, não de escolher bem a hora de sair. Na tela, isso significa que avisos S2/S3 em ETF 3x serão frequentes.",
  );
  L.push(
    "- Não reajustar parâmetros pelo resultado; variações novas exigem registro antes de rodar.",
  );
  return L.join("\n");
}
fs.writeFileSync("docs/ESTUDO-ALOCACAO-LONGO.md", md);
console.log(JSON.stringify({ validation: val, verdict, halves }, null, 1));
