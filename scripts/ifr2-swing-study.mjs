// Estudo do swing de 2 a 5 pregões pelo IFR 2 diário (11/12/2026, research do IFR). Modo sombra.
// REGRAS REGISTRADAS ANTES DE RODAR (não mudar depois de ver o resultado):
//  - Universo: data/hist (ações/ETFs dos EUA, ~2 anos). Entra no dia se preço > US$ 5 e giro mediano de 21 dias
//    ≥ US$ 10 mi (liquidez, como Alvarez).
//  - Regra principal R1: IFR 2 (Wilder) do fechamento < 10 e fechamento > MM200 → compra no fechamento; saída no 1º
//    fechamento acima da MM5 ou no 5º pregão (swingTrades em assets/ifr-swing.js). Sem stop. Sem sobreposição.
//  - Secundária R2: idem com IFR 2 < 5. Duas regras → Bonferroni: p < 0,025.
//  - Custo BTG ida e volta numa posição de US$ 10 mil (assets/broker-costs.js, roundTrip) descontado de cada operação.
//  - Sorteio: para cada operação, 20 entradas sorteadas no MESMO ativo, em dias também acima da MM200, com o MESMO
//    número de pregões de posse; excesso = retorno − média do sorteio (custo igual dos dois lados, cancela).
//  - Significância por data (agrupa as operações do mesmo dia de entrada: quedas do mercado juntam muitos ativos).
//  - Desenvolvimento = 2/3 mais antigos das datas de entrada; validação = 1/3 mais recente.
//  - APROVADA se: validação com excesso > 0 e p (unicaudal) < 0,025, desenvolvimento com excesso > 0 e resultado
//    líquido médio > 0 na validação. Mínimo de 100 operações na validação.
// Saída: data/ifr2-swing-study.json + docs/ESTUDO-SWING-IFR2.md.
import fs from "node:fs";
import path from "node:path";
import { swingTrades, SWING_CFG } from "../assets/ifr-swing.js";
import { roundTrip } from "../assets/broker-costs.js";

const DIR = "data/hist";
const POS = 10_000;
const RAND = 20;
const RULES = { R1: 10, R2: 5 };

let seed = 12345;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const sd = (a) => {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1));
};
// normal unicaudal
const pOne = (t) => 0.5 * erfc(t / Math.SQRT2);
function erfc(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); // prettier-ignore
  return x >= 0 ? r : 2 - r;
}

function load(sym) {
  const rows = fs
    .readFileSync(path.join(DIR, `${sym}.csv`), "utf8")
    .trim()
    .split("\n")
    .slice(1);
  const d = [];
  const c = [];
  const v = [];
  for (const r of rows) {
    const [date, , , , cl, vol] = r.split(",");
    const x = Number(cl);
    if (!(x > 0)) continue;
    d.push(date);
    c.push(x);
    v.push(Number(vol) || 0);
  }
  return { d, c, v };
}

const idx = JSON.parse(fs.readFileSync(path.join(DIR, "_index.json"), "utf8")).symbols;
const syms = Object.entries(idx)
  .filter(([, x]) => (x.currency ?? "USD") === "USD")
  .map(([s]) => s)
  .filter((s) => fs.existsSync(path.join(DIR, `${s}.csv`)));

const trades = { R1: [], R2: [] };
for (const sym of syms) {
  const { d, c, v } = load(sym);
  if (c.length < SWING_CFG.sma + 30) continue;
  const above = [];
  for (let i = 0; i < c.length; i++) {
    if (i < SWING_CFG.sma) above.push(false);
    else above.push(c[i] > mean(c.slice(i - SWING_CFG.sma + 1, i + 1)));
  }
  const liquid = (i) => {
    if (c[i] <= 5 || i < 21) return false;
    const g = c
      .slice(i - 20, i + 1)
      .map((x, k) => x * v[i - 20 + k])
      .sort((a, b) => a - b);
    return g[10] >= 10e6;
  };
  for (const [rule, lt] of Object.entries(RULES)) {
    for (const t of swingTrades(c, SWING_CFG, lt)) {
      if (!liquid(t.i)) continue;
      const hold = t.j - t.i;
      const pool = [];
      for (let i = SWING_CFG.sma; i + hold < c.length; i++) if (above[i]) pool.push(i);
      if (pool.length < 10) continue;
      const rs = [];
      for (let k = 0; k < RAND; k++) {
        const i = pool[Math.floor(rnd() * pool.length)];
        rs.push(c[i + hold] / c[i] - 1);
      }
      const qty = Math.floor(POS / c[t.i]);
      if (qty < 1) continue;
      const cost = roundTrip("long", qty, c[t.i], { exit: c[t.j] }).total / (qty * c[t.i]);
      trades[rule].push({ sym, date: d[t.i], hold, ret: t.ret, net: t.ret - cost, cost, ex: t.ret - mean(rs) }); // prettier-ignore
    }
  }
}

function stats(ts) {
  const byDate = new Map();
  for (const t of ts) (byDate.get(t.date) ?? byDate.set(t.date, []).get(t.date)).push(t.ex);
  const dm = [...byDate.values()].map(mean);
  const m = mean(dm);
  const t = m / (sd(dm) / Math.sqrt(dm.length));
  return {
    n: ts.length,
    dates: dm.length,
    ret: mean(ts.map((x) => x.ret)),
    net: mean(ts.map((x) => x.net)),
    cost: mean(ts.map((x) => x.cost)),
    win: ts.filter((x) => x.net > 0).length / Math.max(1, ts.length),
    hold: mean(ts.map((x) => x.hold)),
    exTrade: mean(ts.map((x) => x.ex)),
    exDate: m,
    t,
    p: pOne(t),
  };
}

const out = {
  rules: "ver cabeçalho do script",
  at: new Date().toISOString().slice(0, 10),
  res: {},
};
for (const [rule, ts] of Object.entries(trades)) {
  const dates = [...new Set(ts.map((x) => x.date))].sort();
  const cut = dates[Math.floor((dates.length * 2) / 3)];
  const dev = stats(ts.filter((x) => x.date < cut));
  const val = stats(ts.filter((x) => x.date >= cut));
  const ok = val.n >= 100 && val.exDate > 0 && val.p < 0.025 && dev.exDate > 0 && val.net > 0;
  out.res[rule] = { cut, all: stats(ts), dev, val, approved: ok, period: [dates[0], dates.at(-1)] };
}
fs.writeFileSync("data/ifr2-swing-study.json", JSON.stringify(out, null, 1));

const P = (x) => `${(x * 100).toFixed(2).replace("-", "−")}%`;
const row = (k, s) => `| ${k} | ${s.n} | ${s.dates} | ${s.hold.toFixed(1)} | ${P(s.ret)} | ${P(s.cost)} | ${P(s.net)} | ${(s.win * 100).toFixed(0)}% | ${P(s.exDate)} | ${s.t.toFixed(2)} | ${s.p.toFixed(4)} |`; // prettier-ignore
const L = [
  "# Estudo: swing de 2 a 5 pregões pelo IFR 2 diário",
  "",
  `Gerado por \`scripts/ifr2-swing-study.mjs\` em ${out.at}. Regras registradas no cabeçalho do script ANTES de rodar (research do IFR, 11/12/2026). Modo sombra: não gera ordem.`,
  "",
  "Regra: IFR 2 diário < 10 (R1) ou < 5 (R2) com fechamento acima da MM200 → compra no fechamento; sai no 1º fechamento acima da MM5 ou no 5º pregão; sem stop; só ativos com preço > US$ 5 e giro ≥ US$ 10 mi. Excesso = contra 20 entradas sorteadas no mesmo ativo, acima da MM200, com a mesma posse; significância por data de entrada. Custo BTG numa posição de US$ 10 mil.",
  "",
];
for (const [rule, r] of Object.entries(out.res)) {
  L.push(
    `## ${rule} (IFR 2 < ${RULES[rule]}) — ${r.approved ? "**APROVADA**" : "**reprovada**"}`,
    "",
  );
  L.push(`Período ${r.period[0]} a ${r.period[1]}; validação a partir de ${r.cut}.`, "");
  L.push("| Amostra | Operações | Datas | Pregões | Bruto/op. | Custo | Líquido/op. | Acerto líq. | Excesso s/ sorteio | t | p |", "|---|---|---|---|---|---|---|---|---|---|---|"); // prettier-ignore
  L.push(row("Tudo", r.all), row("Desenvolvimento", r.dev), row("Validação", r.val), "");
}
L.push(
  "## Como ler",
  "",
  "- Aprovada = validação com excesso > 0 e p < 0,025 (Bonferroni de 2 regras), desenvolvimento também > 0 e líquido médio > 0 na validação (mínimo 100 operações).",
  "- Reprovada não apaga a coluna Swing da tela: ela fica em modo sombra para acompanhar pregões novos. Não reajustar os limites pelo resultado.",
  "- Limitação: ~2 anos de base (a MM200 consome 200 pregões, sobram ~1,2 ano de sinais); ativos de hoje (viés de sobrevivência).",
);
fs.writeFileSync("docs/ESTUDO-SWING-IFR2.md", `${L.join("\n")}\n`);
console.log(JSON.stringify(out.res, (k, v) => (typeof v === "number" ? Number(v.toPrecision(4)) : v), 1)); // prettier-ignore
