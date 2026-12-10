// Estudo do "IFR inteligente" (assets/rsi-*.js) — pedido do usuário em 10/12/2026. Modo sombra.
// Dados: barras de 5 min do Yahoo (range=60d, só pregão regular), 20 ETFs/ações dos EUA (lista fixa abaixo).
// Regras REGISTRADAS em 10/12/2026, ANTES de rodar (não ajustar parâmetros pelo resultado):
//   Passeio barra a barra sem olhar o futuro: em cada barra i do pregão usa só as barras até i (janela = as últimas 6
//   sessões, começando em limite de pregão), nowS = fim da barra i; frames m5/m15/m60 → rsiRead → rsiStates.
//   Eventos: TRANSIÇÃO de cada estado de rsiStates (0 → ≥1; regime: troca para +1 ou −1), cruzamento de 50 do IFR 5 min
//   (alta e baixa) e combinação 5m>50 & 15m>50 recém-formada (e a espelhada). Primeira barra do pregão só inicializa.
//   Direção esperada: ob, momUpFade, divBear, exhUp, corr = queda; os, momDnFade, divBull, exhDn, recovery = alta;
//   trendLoss = contra o lado dominante; regime/cruzamentos/combos = o novo lado.
//   Horizontes 15/30/60/120 min (3/6/12/24 barras, só dentro do pregão). Entrada no fechamento da barra do evento.
//   Por horizonte, nova entrada do mesmo ativo+evento só depois de sair da anterior (sem sobreposição).
//   Referência (sorteio) = retorno médio de TODAS as barras do mesmo ativo e horizonte. Excesso = dir × (r − ref).
//   Custo 0,05% por lado (0,10% ida e volta). Desenvolvimento = 2/3 iniciais dos pregões; validação = 1/3 final.
//   p = teste t unilateral de (excesso − custo) > 0, corrigido por Bonferroni (nº de eventos × 4 horizontes).
//   Aprovado = em algum horizonte, na validação E no desenvolvimento: excesso > custo e p Bonferroni < 0,05, n ≥ 30.
//   Cortes (informativos, 60 min): regime do SPY no dia (acima/abaixo da abertura), classe (alavancados × não), ATR%.
// Uso: node scripts/rsi-study.mjs [--cache pasta]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { nyClock } from "../assets/sessions.js";
import { rsiFrame } from "../assets/rsi-calc.js";
import { rsiRead } from "../assets/rsi-scores.js";
import { rsiStates } from "../assets/rsi-alerts.js";

const ROOT = new URL("../", import.meta.url);
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");

export const SYMS = ["SPY", "QQQ", "IWM", "TQQQ", "SOXL", "NVDA", "AAPL", "MSFT", "AMZN", "META", "TSLA", "AMD", "XLK", "XLF", "XLE", "SMH", "ARKK", "GLD", "TLT", "SQQQ"]; // prettier-ignore
const LEVERED = new Set(["TQQQ", "SOXL", "SQQQ"]);
const COST = 0.001; // ida e volta (0,05% por lado)
const HORIZONS = [3, 6, 12, 24]; // barras de 5 min = 15/30/60/120 min
const WINDOW_DAYS = 6;
const WARM_DAYS = 4; // pregões só de aquecimento antes do 1º avaliado
const OPEN_MIN = 570;
const CLOSE_MIN = 960;
const EXPECT = { ob: -1, momUpFade: -1, divBear: -1, exhUp: -1, corr: -1, os: 1, momDnFade: 1, divBull: 1, exhDn: 1, recovery: 1 }; // prettier-ignore
const EVENTS = [...Object.keys(EXPECT), "trendLoss", "regimeUp", "regimeDn", "cross50Up", "cross50Dn", "combo50Up", "combo50Dn"]; // prettier-ignore

async function fetchBars(sym) {
  const f = CACHE ? `${CACHE}/${sym}_rsi5m.json` : null;
  if (f) {
    try {
      return JSON.parse(await readFile(f, "utf8"));
    } catch {
      /* baixa */
    }
  }
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=5m&range=60d`, { headers: { "User-Agent": "Mozilla/5.0" } }); // prettier-ignore
  const x = (await r.json())?.chart?.result?.[0];
  const q = x?.indicators?.quote?.[0];
  const out = { t: [], h: [], l: [], c: [], v: [] };
  (x?.timestamp ?? []).forEach((t, i) => {
    if (![q.high[i], q.low[i], q.close[i]].every((y) => y > 0)) return;
    out.t.push(t);
    out.h.push(q.high[i]);
    out.l.push(q.low[i]);
    out.c.push(q.close[i]);
    out.v.push(q.volume[i] ?? 0);
  });
  if (f && out.t.length) await writeFile(f, JSON.stringify(out));
  return out;
}

/** Só o pregão regular, com t em "relógio de NY" (t + gmtoffset) para o motor trabalhar com g = 0. */
export function sessions(b) {
  const out = [];
  let cur = null;
  for (let i = 0; i < b.t.length; i++) {
    const { date, min } = nyClock(b.t[i] * 1000);
    if (min < OPEN_MIN || min >= CLOSE_MIN) continue;
    const g = Math.round(Date.parse(`${date}T00:00:00Z`) / 1000 + min * 60 - b.t[i]); // t + g = relógio local
    if (cur?.date !== date) out.push((cur = { date, t: [], h: [], l: [], c: [], v: [] }));
    cur.t.push(b.t[i] + g);
    cur.h.push(b.h[i]);
    cur.l.push(b.l[i]);
    cur.c.push(b.c[i]);
    cur.v.push(b.v[i]);
  }
  return out.filter((d) => d.t.length >= 70); // pregão encurtado/incompleto fora
}

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
const erfc = (x) => {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); // prettier-ignore
  return x >= 0 ? r : 2 - r;
};
const pOne = (x) => 0.5 * erfc(x / Math.SQRT2); // P(Z > x)

/** Teste t unilateral de mean(xs) > cost (aprox. normal; n grande). */
function tTest(xs, cost = COST) {
  const n = xs.length;
  if (n < 5) return { n, mean: mean(xs), p: null };
  const m = mean(xs);
  const sd = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1));
  const t = sd > 0 ? (m - cost) / (sd / Math.sqrt(n)) : 0;
  return { n, mean: m, p: pOne(t) };
}

const wholeFrames = (win, nowS) => ({
  m5: rsiFrame(win, "m5", nowS),
  m15: rsiFrame(win, "m15", nowS),
  m60: rsiFrame(win, "m60", nowS),
});

/** Anda uma ação e devolve { events: [...], allBars: [...] } com tudo que o evento precisa para as medidas. */
export function walk(sym, ss, spyDir) {
  const events = [];
  const refs = []; // retornos de todas as barras por horizonte
  const atrAll = [];
  for (let d = WARM_DAYS; d < ss.length; d++) {
    const lo = Math.max(0, d - WINDOW_DAYS + 1);
    const cat = { t: [], h: [], l: [], c: [], v: [], g: 0 };
    for (let k = lo; k <= d; k++)
      for (const key of ["t", "h", "l", "c", "v"]) cat[key].push(...ss[k][key]);
    const off = ss.slice(lo, d).reduce((s, x) => s + x.t.length, 0); // índice no cat da barra 0 do dia d
    const day = ss[d];
    let prev = null;
    for (let i = 0; i < day.t.length; i++) {
      const n = off + i + 1;
      const win = { t: cat.t.slice(0, n), h: cat.h.slice(0, n), l: cat.l.slice(0, n), c: cat.c.slice(0, n), v: cat.v.slice(0, n), g: 0 }; // prettier-ignore
      const nowS = day.t[i] + 300;
      const fr = wholeFrames(win, nowS);
      const read = rsiRead(fr);
      const st = rsiStates(read);
      const r5 = fr.m5.closed?.r ?? [];
      const r15 = fr.m15.closed?.r ?? [];
      const cur = {
        st,
        a5: r5.at(-1),
        b5: r5.at(-2),
        both: fr.m15.ok && !fr.m15.stale && r5.at(-1) > 50 && r15.at(-1) > 50,
        bothDn: fr.m15.ok && !fr.m15.stale && r5.at(-1) < 50 && r15.at(-1) < 50,
        side: read.ok ? read.side : 0,
      };
      // medidas de entrada
      const px = day.c[i];
      let atr = null;
      if (i >= 14) {
        let s = 0;
        for (let k = i - 13; k <= i; k++) s += day.h[k] - day.l[k];
        atr = s / 14;
      }
      const rets = {};
      for (const hz of HORIZONS) {
        if (i + hz >= day.t.length) continue;
        const r = day.c[i + hz] / px - 1;
        const hh = Math.max(...day.h.slice(i + 1, i + hz + 1));
        const ll = Math.min(...day.l.slice(i + 1, i + hz + 1));
        rets[hz] = { r, up: hh / px - 1, dn: ll / px - 1 };
        (refs[hz] ??= []).push(r);
      }
      if (atr != null) atrAll.push(atr / px);
      if (prev && Object.keys(rets).length) {
        const fire = [];
        if (st && prev.st) {
          for (const ev of Object.keys(EXPECT)) if (st[ev] >= 1 && !(prev.st[ev] >= 1)) fire.push([ev, EXPECT[ev]]); // prettier-ignore
          if (st.trendLoss >= 1 && !(prev.st.trendLoss >= 1) && cur.side)
            fire.push(["trendLoss", -cur.side]);
          if (st.regime === 1 && prev.st.regime !== 1) fire.push(["regimeUp", 1]);
          if (st.regime === -1 && prev.st.regime !== -1) fire.push(["regimeDn", -1]);
        }
        if (cur.b5 < 50 && cur.a5 >= 50) fire.push(["cross50Up", 1]);
        if (cur.b5 > 50 && cur.a5 <= 50) fire.push(["cross50Dn", -1]);
        if (cur.both && !prev.both) fire.push(["combo50Up", 1]);
        if (cur.bothDn && !prev.bothDn) fire.push(["combo50Dn", -1]);
        for (const [ev, dir] of fire) {
          events.push({ sym, day: day.date, i, ev, dir, rets, atrPct: atr != null ? atr / px : null, atr, px, spy: spyDir(day.date, day.t[i]) }); // prettier-ignore
        }
      }
      prev = cur;
    }
  }
  return { events, refs: refs.map((a) => mean(a ?? [])), atrMed: median(atrAll) };
}

async function main() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const raw = {};
  for (let k = 0; k < SYMS.length; k += 5) {
    await Promise.all(
      SYMS.slice(k, k + 5).map(async (s) => {
        try { raw[s] = sessions(await fetchBars(s)); } catch { /* sem dados */ } // prettier-ignore
      }),
    );
  }
  const got = Object.keys(raw).filter((s) => raw[s].length > WARM_DAYS + 5);
  if (!got.length) throw new Error("sem dados do Yahoo");
  // regime do SPY no dia: preço da barra vs abertura do pregão (relógio local)
  const spy = new Map((raw.SPY ?? []).map((d) => [d.date, d]));
  const spyDir = (date, t) => {
    const d = spy.get(date);
    if (!d) return null;
    const j = d.t.indexOf(t);
    return j < 0 ? null : d.c[j] >= d.c[0] ? 1 : -1;
  };
  const days = [...new Set(got.flatMap((s) => raw[s].slice(WARM_DAYS).map((d) => d.date)))].sort();
  const split = days[Math.floor((days.length * 2) / 3)]; // validação: dias >= split
  const all = [];
  const refBy = {};
  const atrMed = {};
  for (const s of got) {
    const w = walk(s, raw[s], spyDir);
    all.push(...w.events);
    refBy[s] = w.refs;
    atrMed[s] = w.atrMed;
  }
  // medidas por evento
  const M = EVENTS.length * HORIZONS.length;
  const horizonsKey = (hz) => `${hz * 5}m`;
  const results = {};
  for (const ev of EVENTS) {
    results[ev] = {};
    for (const hz of HORIZONS) {
      const busy = {};
      const rows = [];
      for (const e of all
        .filter((x) => x.ev === ev)
        .sort((a, b) =>
          a.day + String(a.i).padStart(3, "0") < b.day + String(b.i).padStart(3, "0") ? -1 : 1,
        )) {
        // prettier-ignore
        const m = e.rets[hz];
        if (!m) continue;
        const key = `${e.sym}|${e.day}`;
        if (e.i < (busy[key] ?? -1)) continue;
        busy[key] = e.i + hz;
        const ref = refBy[e.sym][hz] ?? 0;
        const fav = e.dir > 0 ? m.up : -m.dn;
        const adv = e.dir > 0 ? m.dn : -m.up;
        rows.push({
          day: e.day,
          sym: e.sym,
          g: e.dir * m.r,
          x: e.dir * (m.r - ref),
          mfe: fav,
          mae: adv,
          corr: e.atr != null && m.dn <= -0.5 * (e.atr / e.px),
          lev: LEVERED.has(e.sym),
          vol:
            e.atrPct != null && atrMed[e.sym] != null
              ? e.atrPct > atrMed[e.sym]
                ? "alta"
                : "baixa"
              : null,
          spy: e.spy, // prettier-ignore
        });
      }
      const part = (rs) => {
        const t = tTest(rs.map((r) => r.x));
        const pb = t.p == null ? null : Math.min(1, t.p * M);
        return {
          n: rs.length,
          gross: mean(rs.map((r) => r.g)),
          median: median(rs.map((r) => r.g)),
          hit: rs.length ? rs.filter((r) => r.g > 0).length / rs.length : null,
          mae: mean(rs.map((r) => r.mae)),
          mfe: mean(rs.map((r) => r.mfe)),
          corrRate: rs.length ? rs.filter((r) => r.corr).length / rs.length : null,
          excess: t.mean,
          p: t.p,
          pBonf: pb,
          pass: rs.length >= 30 && t.mean > COST && pb != null && pb < 0.05,
        };
      };
      const dev = rows.filter((r) => r.day < split);
      const val = rows.filter((r) => r.day >= split);
      const cut = (f) => ({
        n: rows.filter(f).length,
        excess: mean(rows.filter(f).map((r) => r.x)),
      });
      results[ev][horizonsKey(hz)] = {
        all: part(rows),
        dev: part(dev),
        val: part(val),
        cuts: hz === 12 ? {
          spyUp: cut((r) => r.spy === 1), spyDown: cut((r) => r.spy === -1),
          levered: cut((r) => r.lev), plain: cut((r) => !r.lev),
          volHigh: cut((r) => r.vol === "alta"), volLow: cut((r) => r.vol === "baixa"),
        } : undefined, // prettier-ignore
      };
    }
    const hs = Object.values(results[ev]);
    results[ev].approved = hs.some((h) => h.dev.pass && h.val.pass);
  }
  // sorteio geral: taxa de correção e de acerto no horizonte, por ativo
  const out = {
    ran_at: new Date().toISOString(),
    source: "Yahoo Finance v8/chart (range=60d, interval=5m), só pregão regular",
    period: [days[0], days.at(-1)],
    split,
    days: days.length,
    assets: got,
    cost: COST,
    tests: M,
    events: all.length,
    results,
  };
  await writeFile(new URL("data/rsi-study.json", ROOT), JSON.stringify(out, null, 1));
  await writeFile(new URL("docs/ESTUDO-IFR-INTELIGENTE.md", ROOT), doc(out));
  console.log(
    `ok: ${all.length} eventos, ${days.length} pregões, ${got.length} ativos, ${days[0]}..${days.at(-1)}`,
  );
}

const pc = (x, d = 2) =>
  x == null ? "–" : `${(x * 100).toFixed(d).replace("-", "−").replace(".", ",")}%`;
const pv = (x) => (x == null ? "–" : x < 0.001 ? "<0,001" : x.toFixed(3).replace(".", ","));

function doc(o) {
  const L = [];
  L.push("# Estudo do IFR inteligente (modo sombra)", "");
  L.push(`Gerado em ${o.ran_at.slice(0, 10)} por \`scripts/rsi-study.mjs\` (dados em \`data/rsi-study.json\`). Não gera ordem, tela nem aviso novos.`, ""); // prettier-ignore
  L.push(`- Fonte: ${o.source}.`);
  L.push(`- Período avaliado: ${o.period[0]} a ${o.period[1]} (${o.days} pregões; os 4 primeiros de cada ativo só aquecem o motor). Desenvolvimento: antes de ${o.split}; validação: de ${o.split} em diante (1/3 final).`); // prettier-ignore
  L.push(`- Ativos (${o.assets.length}): ${o.assets.join(", ")}.`);
  L.push(`- Eventos: ${o.events} (transição de cada estado de \`rsiStates\`, cruzamento de 50 e combinação 5m/15m > 50). Sem look-ahead: cada barra só vê as anteriores; entrada no fechamento da barra.`); // prettier-ignore
  L.push(`- Custo ${pc(o.cost)} ida e volta (0,05% por lado). Excesso = retorno na direção esperada menos o retorno médio de TODAS as barras do mesmo ativo e horizonte (sorteio).`); // prettier-ignore
  L.push(`- p = teste t unilateral de (excesso − custo) > 0, Bonferroni por ${o.tests} testes (eventos × 4 horizontes). **Aprovado** = em algum horizonte, no desenvolvimento E na validação: excesso > custo, p corrigido < 0,05 e n ≥ 30. Parâmetros não foram ajustados pelo resultado.`, ""); // prettier-ignore
  L.push(
    "## Resultado na validação (horizonte de 60 min; demais horizontes em `data/rsi-study.json`)",
    "",
  );
  L.push(
    "| Evento | Dir. | n | Ret. médio | Mediana | Acerto | MAE | MFE | Correção ≥0,5 ATR | Excesso | p (Bonf.) | Veredito |",
  );
  L.push("|---|---|---|---|---|---|---|---|---|---|---|---|");
  const dirOf = {
    regimeUp: "↑",
    regimeDn: "↓",
    cross50Up: "↑",
    cross50Dn: "↓",
    combo50Up: "↑",
    combo50Dn: "↓",
    trendLoss: "↕",
  };
  for (const ev of EVENTS) {
    const r = o.results[ev]["60m"].val;
    const dir = dirOf[ev] ?? (EXPECT[ev] > 0 ? "↑" : "↓");
    L.push(`| ${ev} | ${dir} | ${r.n} | ${pc(r.gross)} | ${pc(r.median)} | ${pc(r.hit, 1)} | ${pc(r.mae)} | ${pc(r.mfe)} | ${pc(r.corrRate, 1)} | ${pc(r.excess)} | ${pv(r.pBonf)} | ${o.results[ev].approved ? "aprovado" : "reprovado"} |`); // prettier-ignore
  }
  L.push(
    "",
    "Retorno, MAE e MFE já na direção esperada do evento (positivo = a favor). Excesso antes do custo.",
    "",
  );
  L.push("## Todos os horizontes (validação): excesso e n", "");
  L.push(
    "| Evento | 15 min | 30 min | 60 min | 120 min | Aprovado nos dois períodos |",
    "|---|---|---|---|---|---|",
  );
  for (const ev of EVENTS) {
    const c = ["15m", "30m", "60m", "120m"].map((k) => { const r = o.results[ev][k].val; return `${pc(r.excess)} (n ${r.n})`; }); // prettier-ignore
    const ok = ["15m", "30m", "60m", "120m"]
      .filter((k) => o.results[ev][k].dev.pass && o.results[ev][k].val.pass)
      .join(", ");
    L.push(`| ${ev} | ${c.join(" | ")} | ${ok || "–"} |`);
  }
  L.push("", "## Cortes (60 min, todo o período, excesso médio e n)", "");
  L.push("| Evento | SPY acima da abertura | SPY abaixo | Alavancados | Não alavancados | ATR% alto | ATR% baixo |", "|---|---|---|---|---|---|---|"); // prettier-ignore
  for (const ev of EVENTS) {
    const c = o.results[ev]["60m"].cuts;
    const f = (x) => `${pc(x.excess)} (${x.n})`;
    L.push(
      `| ${ev} | ${f(c.spyUp)} | ${f(c.spyDown)} | ${f(c.levered)} | ${f(c.plain)} | ${f(c.volHigh)} | ${f(c.volLow)} |`,
    );
  }
  const ap = EVENTS.filter((e) => o.results[e].approved);
  L.push("", "## Leitura", "");
  L.push(ap.length ? `Aprovados: ${ap.join(", ")}. Mesmo assim, só 60 pregões em 20 ativos: confirmar com pregões novos antes de qualquer uso.` : "Nenhum evento passou nos critérios registrados (excesso acima do custo e p corrigido < 0,05 nos dois períodos). O IFR inteligente segue como leitura descritiva em modo sombra: não usar como gatilho de entrada ou saída."); // prettier-ignore
  L.push("", "Limitações: 60 pregões (máximo grátis do Yahoo), um regime de mercado, eventos correlacionados entre ativos no mesmo dia (o p subestima a incerteza), janela de 6 pregões no cálculo do IFR (o gráfico ao vivo usa mais histórico).", ""); // prettier-ignore
  return L.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) main();
