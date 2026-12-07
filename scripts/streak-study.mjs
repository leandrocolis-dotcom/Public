// Estudo da escada de alta (Watchlist): as estrelas preveem o que o preço faz DEPOIS?
// 60 pregões de barras de 5 min do Yahoo (pré, pregão e pós) de um universo líquido dos EUA. A cada 15 min de
// negócio, mede cada sinal com as barras até ali (sem olhar o futuro) e o retorno seguinte em 30 min, 1 h e 2 h
// de negócio, em excesso sobre a média do universo no mesmo instante (habilidade de ESCOLHER, não o mercado).
// Teste por pregão (média do dia → t entre dias), treino = 2/3 iniciais, teste = 1/3 final. Custos: 0,05% ida e
// volta no pregão, 0,20% no pré/pós. Saída: data/streak-study.json + docs/ESTUDO-ESCADA.md.
// Uso: node scripts/streak-study.mjs
import { readFile, writeFile } from "node:fs/promises";
import { fetchIntraday } from "../api/intraday.js";
import { streakOf } from "../assets/streak.js";

const UNI = ("SPY QQQ IWM DIA XLK XLF XLE XLV XLY XLP XLI XLB XLU XLC SMH SOXX ARKK TQQQ SOXL UPRO TNA SQQQ " +
  "AAPL MSFT NVDA AMZN META GOOGL TSLA AVGO AMD NFLX CRM ORCL ADBE INTC MU QCOM PLTR COIN MSTR UBER SHOP " +
  "JPM BAC GS XOM CVX LLY UNH JNJ WMT COST HD NKE DIS BA CAT GE SMCI ARM").split(" "); // prettier-ignore
const STEP = 3; // avalia a cada 3 barras (15 min)
const HZ = { m30: 6, h1: 12, h2: 24 }; // horizontes à frente, em barras de 5 min
const HALL = ["m30", "h1", "h2", "fech", "d1"]; // + até o fechamento do dia e do dia seguinte
const GAP = 1800;
let DT = null;
const COST = { reg: 0.0005, pre: 0.002, post: 0.002 };

// tendência diária na véspera (data/hist): acima da MM50 e retorno de 20 pregões acima do SPY
async function dailyTrend(syms) {
  const read = async (s) => {
    try {
      const rows = (await readFile(`data/hist/${s}.csv`, "utf8")).trim().split("\n").slice(1);
      return rows
        .map((l) => l.split(","))
        .map((c) => [c[0], Number(c[4])])
        .filter((x) => x[1] > 0);
    } catch {
      return null;
    }
  };
  const spy = await read("SPY");
  const spyAt = new Map(spy.map((x, k) => [x[0], k]));
  const out = {};
  for (const s of syms) {
    const h = await read(s);
    if (!h) continue;
    const m = {};
    for (let k = 50; k < h.length; k++) {
      // estado vale para o pregão SEGUINTE a h[k] (só dados até a véspera)
      const ma = h.slice(k - 49, k + 1).reduce((a, x) => a + x[1], 0) / 50;
      const j = spyAt.get(h[k][0]);
      if (j == null || j < 20) continue;
      const rs = h[k][1] / h[k - 20][1] - spy[j][1] / spy[j - 20][1];
      const next = h[k + 1]?.[0] ?? "9999";
      m[next] = { up: h[k][1] > ma && rs > 0, dn: h[k][1] < ma && rs < 0 };
    }
    out[s] = m;
  }
  return out;
}

async function load() {
  const out = {};
  for (let i = 0; i < UNI.length; i += 8) {
    await Promise.all(
      UNI.slice(i, i + 8).map(async (s) => {
        try {
          const o = await fetchIntraday(s, true, "60d", "5m", { timeout: 25000 });
          out[s] = o.bars;
        } catch {
          /* sem dados: fica fora */
        }
      }),
    );
  }
  return out;
}

// grade de tempo = barras do SPY; cada ativo com o último fechamento até 15 min antes (barra fina do pré/pós)
function align(raw) {
  const T = raw.SPY.t;
  const S = raw.SPY.s;
  const px = {};
  const vol = {};
  for (const [sym, b] of Object.entries(raw)) {
    const a = new Array(T.length).fill(null);
    const vv = new Array(T.length).fill(0);
    const at = new Map(b.t.map((t, k) => [t, b.v?.[k] ?? 0]));
    for (let i = 0; i < T.length; i++) vv[i] = at.get(T[i]) ?? 0;
    vol[sym] = vv;
    let j = 0;
    let last = null;
    let lastT = -Infinity;
    for (let i = 0; i < T.length; i++) {
      while (j < b.t.length && b.t[j] <= T[i]) {
        if (b.c[j] > 0) [last, lastT] = [b.c[j], b.t[j]];
        j++;
      }
      a[i] = last != null && T[i] - lastT <= 900 ? last : null;
    }
    px[sym] = a;
  }
  return { T, S, px, vol };
}

const sd = (xs) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1));
};

// sinais na barra i (só passado). w = janela da escada em barras: 1, 3, 6, 12, 24
const LAGS = [1, 3, 6, 12, 24];
function signals(p, spy, T, i, v) {
  if (i < 80) return null;
  const seg = (k) => p.slice(i - k, i + 1);
  if (seg(24).some((x) => x == null) || spy.slice(i - 24, i + 1).some((x) => x == null))
    return null;
  // A: estrelas atuais (mesma conta da tela, streakOf com tempo de negócio)
  const st = streakOf({ t: T.slice(i - 40, i + 1).map((t) => t - 300), c: p.slice(i - 40, i + 1).map((x) => x ?? 0) }); // prettier-ignore
  const ch = LAGS.map((k) => p[i] / p[i - k] - 1);
  const rel = LAGS.map((k, n) => ch[n] - (spy[i] / spy[i - k] - 1));
  // C: degraus = trechos que NÃO se sobrepõem (2h→1h, 1h→30, 30→15, 15→5, 5→agora) positivos
  const edges = [24, 12, 6, 3, 1, 0];
  let steps = 0;
  for (let n = 0; n < 5; n++) steps += p[i - edges[n + 1]] > p[i - edges[n]] ? 1 : 0;
  // vol de 5 min dos últimos 80 pregões-barra → alta "de verdade" só acima de 0,5σ da janela
  const r5 = [];
  for (let k = i - 79; k <= i; k++) if (p[k] && p[k - 1]) r5.push(Math.log(p[k] / p[k - 1]));
  const s5 = sd(r5) || 1e-4;
  const starsSig = LAGS.filter((k, n) => ch[n] > 0.5 * s5 * Math.sqrt(k)).length;
  // D: eficiência (deslocamento ÷ caminho) em 2 h, com sinal
  let path = 0;
  for (let k = i - 23; k <= i; k++) path += Math.abs(p[k] - p[k - 1]);
  const er = path > 0 ? (p[i] - p[i - 24]) / path : 0;
  // volume relativo: última 1 h ÷ média de 1 h nas mesmas sessões dos 5 pregões anteriores (~mesmo horário)
  let vNow = 0;
  for (let k = i - 11; k <= i; k++) vNow += v[k];
  const past = [];
  for (let d = 1; d <= 5; d++) {
    const j = i - d * 192;
    if (j < 12) break;
    let x = 0;
    for (let k = j - 11; k <= j; k++) x += v[k];
    if (x > 0) past.push(x);
  }
  const rvol =
    past.length >= 3 && vNow > 0 ? vNow / (past.reduce((a, b) => a + b, 0) / past.length) : null;
  return {
    rvol,
    stars: st?.stars ?? 0,
    starsRel: rel.filter((x) => x > 0).length,
    steps,
    starsSig,
    er,
    z2h: Math.log(p[i] / p[i - 24]) / (s5 * Math.sqrt(24)),
  };
}

function study({ T, S, px, vol }) {
  const syms = Object.keys(px);
  const spy = px.SPY;
  const rows = []; // { day, ses, sym, sig, fwd: { m30, h1, h2 } (excesso sobre a média do universo) }
  const dayOf = (t) =>
    new Date(t * 1000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  for (let i = 80; i < T.length; i += STEP) {
    const ses = S[i];
    const fwdRaw = {};
    for (const [h, k] of Object.entries(HZ)) {
      if (i + k >= T.length) continue;
      let ok = true;
      for (let q = i + 1; q <= i + k; q++) if (T[q] - T[q - 1] > GAP) ok = false; // não atravessa o vão
      if (!ok) continue;
      fwdRaw[h] = {};
      for (const s of syms)
        if (px[s][i] && px[s][i + k]) fwdRaw[h][s] = px[s][i + k] / px[s][i] - 1;
    }
    // até o fechamento do pregão (16h) do mesmo dia e até o fechamento do dia seguinte
    const day = dayOf(T[i]);
    let cl = -1;
    let nx = -1;
    for (let q = i + 1; q < T.length; q++) {
      const dq = dayOf(T[q]);
      if (S[q] !== "reg") continue;
      if (dq === day) cl = q;
      else if (cl >= 0 || dq > day) {
        const d2 = dq;
        let z = q;
        while (z + 1 < T.length && dayOf(T[z + 1]) === d2) z++;
        while (z > q && S[z] !== "reg") z--;
        nx = z;
        break;
      }
    }
    for (const [h, k] of [
      ["fech", cl],
      ["d1", nx],
    ]) {
      if (k <= i) continue;
      fwdRaw[h] = {};
      for (const s of syms) if (px[s][i] && px[s][k]) fwdRaw[h][s] = px[s][k] / px[s][i] - 1;
    }
    if (!Object.keys(fwdRaw).length) continue;
    const mean = {};
    for (const [h, m] of Object.entries(fwdRaw)) {
      const v = Object.values(m);
      mean[h] = v.length >= 20 ? v.reduce((a, b) => a + b, 0) / v.length : null;
    }
    for (const s of syms) {
      const sig = signals(px[s], spy, T, i, vol[s]);
      if (!sig) continue;
      const fwd = {};
      for (const h of Object.keys(fwdRaw))
        if (fwdRaw[h][s] != null && mean[h] != null)
          fwd[h] = { ex: fwdRaw[h][s] - mean[h], raw: fwdRaw[h][s] };
      const dt = DT?.[s]?.[dayOf(T[i])];
      sig.dUp = dt?.up ?? null;
      sig.dDn = dt?.dn ?? null;
      if (Object.keys(fwd).length) rows.push({ day: dayOf(T[i]), ses, sym: s, sig, fwd });
    }
  }
  return rows;
}

// média por pregão → média e t entre pregões (amostras do mesmo dia não são independentes)
function stat(rows, h, key = "ex") {
  const byDay = {};
  for (const r of rows) if (r.fwd[h]) (byDay[r.day] ??= []).push(r.fwd[h][key]);
  const d = Object.values(byDay).map((v) => v.reduce((a, b) => a + b, 0) / v.length);
  if (d.length < 5) return { n: rows.length, days: d.length, mean: null, t: null, hit: null };
  const m = d.reduce((a, b) => a + b, 0) / d.length;
  const all = rows.filter((r) => r.fwd[h]).map((r) => r.fwd[h][key]);
  return { n: all.length, days: d.length, mean: m, t: m / (sd(d) / Math.sqrt(d.length)), hit: all.filter((x) => x > 0).length / all.length }; // prettier-ignore
}

const RULES = {
  "Estrelas atuais = 5★": (s) => s.stars === 5,
  "Estrelas atuais ≥ 4★": (s) => s.stars >= 4,
  "Estrelas atuais ≤ 1★": (s) => s.stars <= 1,
  "Estrelas contra o SPY = 5★": (s) => s.starsRel === 5,
  "Degraus (trechos sem sobreposição) = 5": (s) => s.steps === 5,
  "Degraus ≥ 4": (s) => s.steps >= 4,
  "Estrelas com alta > 0,5σ ≥ 4": (s) => s.starsSig >= 4,
  "Eficiência 2 h ≥ 0,4 e alta > 1σ": (s) => s.er >= 0.4 && s.z2h > 1,
  "Combinado: contra SPY 5★ + degraus ≥ 4 + eficiência ≥ 0,3": (s) => s.starsRel === 5 && s.steps >= 4 && s.er >= 0.3,
  "Queda forte (z 2 h < −2) — reversão?": (s) => s.z2h < -2,
  "Diário em alta (todos os horários)": (s) => s.dUp === true,
  "Diário em queda (todos os horários)": (s) => s.dDn === true,
  "Diário em alta + intraday 5★": (s) => s.dUp === true && s.stars === 5,
  "Diário em alta + recuo intraday (≤ 1★)": (s) => s.dUp === true && s.stars <= 1,
  "Diário em queda + intraday 5★ (repique)": (s) => s.dDn === true && s.stars === 5,
  "5★ + volume ≥ 2x": (s) => s.stars === 5 && s.rvol >= 2,
  "Degraus ≥ 4 + eficiência ≥ 0,4 + volume ≥ 1,5x": (s) => s.steps >= 4 && s.er >= 0.4 && s.rvol >= 1.5,
  "Alta > 2σ em 2 h + volume ≥ 2x (rompimento)": (s) => s.z2h > 2 && s.rvol >= 2,
}; // prettier-ignore

async function main() {
  const raw = await load();
  if (!raw.SPY) throw new Error("sem SPY");
  const data = align(raw);
  DT = await dailyTrend(Object.keys(raw));
  const rows = study(data);
  const days = [...new Set(rows.map((r) => r.day))].sort();
  const cut = days[Math.floor((days.length * 2) / 3)];
  const part = { treino: rows.filter((r) => r.day < cut), teste: rows.filter((r) => r.day >= cut) };
  const out = { at: new Date().toISOString(), syms: Object.keys(raw).length, days: days.length, from: days[0], to: days.at(-1), cut, rules: {} }; // prettier-ignore
  for (const [name, f] of Object.entries(RULES)) {
    const r = {};
    for (const [pn, rs] of Object.entries(part)) {
      const sel = rs.filter((x) => f(x.sig));
      r[pn] = {};
      for (const h of HALL) r[pn][h] = stat(sel, h);
      r[pn].sess = {};
      for (const ses of ["pre", "reg", "post"]) r[pn].sess[ses] = stat(sel.filter((x) => x.ses === ses), "h1"); // prettier-ignore
    }
    out.rules[name] = r;
  }
  // estrelas 0–5: retorno seguinte em 1 h (todo o período), para ver se a escada é monotônica
  out.ladder = {};
  for (const k of ["stars", "starsRel", "steps"]) {
    out.ladder[k] = {};
    for (let n = 0; n <= 5; n++)
      out.ladder[k][n] = stat(
        rows.filter((r) => r.sig[k] === n),
        "h1",
      );
  }
  await writeFile("data/streak-study.json", JSON.stringify(out, null, 1) + "\n");
  const bp = (x) => (x == null ? "–" : (x * 1e4).toFixed(1));
  const tt = (x) => (x == null ? "–" : x.toFixed(1));
  const pc = (x) => (x == null ? "–" : (x * 100).toFixed(0) + "%");
  let md = `# Estudo da escada de alta (Watchlist)\n\nGerado por \`scripts/streak-study.mjs\` em ${out.at.slice(0, 10)}. ${out.syms} ativos líquidos dos EUA, ${out.days} pregões de barras de 5 min com pré e pós (${out.from} a ${out.to}); treino até ${cut}, teste depois. Retorno seguinte em **excesso sobre a média do universo** no mesmo instante, em pontos-base (0,01%), sem custo; t por pregão. Material educacional, não é recomendação.\n\n`;
  md += `## Escada 0–5 (todo o período, 1 h à frente)\n\n| Nível | Estrelas atuais | t | Contra o SPY | t | Degraus | t |\n|---|---|---|---|---|---|---|\n`;
  for (let n = 0; n <= 5; n++) {
    const L = out.ladder;
    md += `| ${n} | ${bp(L.stars[n].mean)} (n ${L.stars[n].n}) | ${tt(L.stars[n].t)} | ${bp(L.starsRel[n].mean)} | ${tt(L.starsRel[n].t)} | ${bp(L.steps[n].mean)} | ${tt(L.steps[n].t)} |\n`;
  }
  md += `\n## Regras (treino × teste)\n\n| Regra | Base | n | 30 min | 1 h | t 1 h | acerto 1 h | 2 h | t 2 h | até 16h | t | dia seguinte | t |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const [name, r] of Object.entries(out.rules))
    for (const pn of ["treino", "teste"]) {
      const x = r[pn];
      md += `| ${name} | ${pn} | ${x.h1.n} | ${bp(x.m30.mean)} | ${bp(x.h1.mean)} | ${tt(x.h1.t)} | ${pc(x.h1.hit)} | ${bp(x.h2.mean)} | ${tt(x.h2.t)} | ${bp(x.fech.mean)} | ${tt(x.fech.t)} | ${bp(x.d1.mean)} | ${tt(x.d1.t)} |\n`;
    }
  md += `\n## Por sessão (1 h à frente, teste)\n\n| Regra | Pré | t | Pregão | t | Pós | t |\n|---|---|---|---|---|---|---|\n`;
  for (const [name, r] of Object.entries(out.rules)) {
    const s = r.teste.sess;
    md += `| ${name} | ${bp(s.pre.mean)} (n ${s.pre.n}) | ${tt(s.pre.t)} | ${bp(s.reg.mean)} (n ${s.reg.n}) | ${tt(s.reg.t)} | ${bp(s.post.mean)} (n ${s.post.n}) | ${tt(s.post.t)} |\n`;
  }
  md += `\nCusto de referência (ida e volta): ${COST.reg * 1e4} pb no pregão, ${COST.pre * 1e4} pb no pré/pós. Uma regra só paga se o ganho em excesso passa do custo **no teste**.\n`;
  await writeFile("docs/ESTUDO-ESCADA.md", md);
  console.log(md);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
