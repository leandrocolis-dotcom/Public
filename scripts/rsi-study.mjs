// Estudo do "IFR inteligente" (assets/rsi-*.js) — pedido do usuário em 10/12/2026 (v2 no mesmo dia). Modo sombra.
// Dados: barras de 5 min do Yahoo (range=60d, só pregão regular, com abertura `o` para o gap), 20 ETFs/ações dos EUA.
// Regras REGISTRADAS em 10/12/2026, ANTES de rodar (não ajustar parâmetros pelo resultado):
//   Passeio barra a barra sem olhar o futuro: em cada barra i usa só as barras até i (janela = últimas 6 sessões),
//   nowS = fim da barra i; frames m5/m15/m60 → rsiRead (pivôs só confirmados) → rsiStates + máquina de estados.
//   Eventos (transição 0 → ≥ 1; regime = troca de lado): os 18 avisos menos "conflito" (sem direção) — ob, os, ext,
//   accelLoss, divBear, divBull, divHidden, fs, exh, corr, regime + entradas CONFIRMADAS na máquina (norm, deter,
//   correcting, reversal, recovery, resume). Direção esperada: ob/divBear = queda; os/divBull = alta; ext/accelLoss =
//   contra o extremo; divHidden/fs = pelo tipo; exh/corr/deter/correcting/reversal = contra o lado dominante;
//   recovery/resume = a favor; norm = A FAVOR (hipótese: normalização não é reversão); regime = o novo lado.
//   Comparação de camadas (mesma pergunta "a perna contra o extremo começou?"), direções fixas:
//     A (IFR isolado): IFR 5m cruza 70 para baixo (queda) / 30 para cima (alta);
//     B (preço + IFR): A e o preço andou na mesma direção nas 3 barras (não normalização);
//     C (+ VWAP): B e o preço do lado certo da VWAP (abaixo na queda, acima na alta);
//     D (completo multitempo): máquina CONFIRMA correção/reversão contra a alta (ou recuperação/retomada a favor
//       da alta) e o espelho para a baixa.
//   Normalização × deterioração: retorno contra o lado dominante depois de cada uma (60 min).
//   Horizontes 15/30/60/120 min (3/6/12/24 barras, só dentro do pregão). Entrada no fechamento da barra do evento.
//   Por horizonte, nova entrada do mesmo ativo+evento só depois de sair da anterior (sem sobreposição).
//   Referência (sorteio) = retorno médio de TODAS as barras do mesmo ativo e horizonte. Excesso = dir × (r − ref).
//   Custo = tabela do BTG (assets/broker-costs.js, roundTrip) numa ordem de US$ 10.000, + spread 0,02% e slippage
//   0,01% por lado. Desenvolvimento = 2/3 iniciais dos pregões; validação = 1/3 final.
//   p = teste t unilateral de (excesso − custo) > 0, Bonferroni (nº de eventos × 4 horizontes).
//   Aprovado = em algum horizonte, na validação E no desenvolvimento: excesso > custo, p Bonferroni < 0,05, n ≥ 30.
//   Falso positivo = andou ≥ 0,5 ATR contra antes do horizonte E terminou contra. Sem probabilidades: só frequências.
//   Cortes (informativos, 60 min): SPY acima/abaixo da abertura, alavancados × não, ATR% alto × baixo.
// Uso: node scripts/rsi-study.mjs [--cache pasta]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { nyClock } from "../assets/sessions.js";
import { rsiFrame } from "../assets/rsi-calc.js";
import { rsiRead } from "../assets/rsi-scores.js";
import { rsiStates } from "../assets/rsi-alerts.js";
import { stepState } from "../assets/rsi-state.js";
import { roundTrip } from "../assets/broker-costs.js";

const ROOT = new URL("../", import.meta.url);
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");

export const SYMS = ["SPY", "QQQ", "IWM", "TQQQ", "SOXL", "NVDA", "AAPL", "MSFT", "AMZN", "META", "TSLA", "AMD", "XLK", "XLF", "XLE", "SMH", "ARKK", "GLD", "TLT", "SQQQ"]; // prettier-ignore
const LEVERED = new Set(["TQQQ", "SOXL", "SQQQ"]);
const NOTIONAL = 10_000; // ordem de referência em US$
const SPREAD = 0.0002; // spread inteiro (paga metade por lado)
const SLIP = 0.0001; // slippage por lado
const COST =
  roundTrip("long", NOTIONAL / 100, 100, { spread: SPREAD, slip: SLIP }).total / NOTIONAL; // fração
const HORIZONS = [3, 6, 12, 24]; // barras de 5 min = 15/30/60/120 min
const WINDOW_DAYS = 6;
const WARM_DAYS = 4; // pregões só de aquecimento antes do 1º avaliado
const OPEN_MIN = 570;
const CLOSE_MIN = 960;
const LEVEL_EV = [
  "ob",
  "os",
  "ext",
  "accelLoss",
  "divBear",
  "divBull",
  "divHidden",
  "fs",
  "exh",
  "corr",
];
const SM_EV = { NORMALIZACAO: "norm", DETERIORACAO: "deter", CORRECAO: "correcting", REVERSAO: "reversal", RECUPERACAO: "recovery", RETOMADA: "resume" }; // prettier-ignore
const SM_DIR = { norm: 1, deter: -1, correcting: -1, reversal: -1, recovery: 1, resume: 1 }; // × lado dominante
const LAYERS = ["A_dn", "A_up", "B_dn", "B_up", "C_dn", "C_up", "D_dn", "D_up"];
const EVENTS = [...LEVEL_EV, "regimeUp", "regimeDn", ...Object.values(SM_EV), ...LAYERS];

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
  const out = { t: [], o: [], h: [], l: [], c: [], v: [] };
  (x?.timestamp ?? []).forEach((t, i) => {
    if (![q.high[i], q.low[i], q.close[i]].every((y) => y > 0)) return;
    out.t.push(t);
    out.o.push(q.open?.[i] > 0 ? q.open[i] : null);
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
    if (cur?.date !== date) out.push((cur = { date, t: [], o: [], h: [], l: [], c: [], v: [] }));
    cur.t.push(b.t[i] + g);
    cur.o.push(b.o?.[i] ?? null);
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

/** Eventos disparados na barra: [nome, direção]. prev/cur = { st, sm, read }. */
export function firedAt(prev, cur) {
  const out = [];
  const { st, read } = cur;
  if (st && prev.st) {
    for (const ev of LEVEL_EV) {
      if (!(st[ev] >= 1) || prev.st[ev] >= 1) continue;
      const r5 = read.values?.m5?.v;
      const ex = r5 >= 50 ? 1 : -1;
      const dir = { ob: -1, os: 1, ext: -ex, accelLoss: -ex, divBear: -1, divBull: 1, divHidden: read.div?.type === "hbull" ? 1 : -1, fs: read.fs?.kind === "bull" ? 1 : -1, exh: -(read.exh?.side ?? 0), corr: -(read.exh?.side ?? 0) }[ev]; // prettier-ignore
      if (dir) out.push([ev, dir]);
    }
    if (st.regime === 1 && prev.st.regime !== 1) out.push(["regimeUp", 1]);
    if (st.regime === -1 && prev.st.regime !== -1) out.push(["regimeDn", -1]);
  }
  if (cur.change && SM_EV[cur.change.to] && read.side) {
    const ev = SM_EV[cur.change.to];
    out.push([ev, SM_DIR[ev] * read.side]);
    const down = (ev === "correcting" || ev === "reversal") ? read.side > 0 : (ev === "recovery" || ev === "resume") ? read.side < 0 : null; // prettier-ignore
    if (down != null) out.push([down ? "D_dn" : "D_up", down ? -1 : 1]);
  }
  // camadas A/B/C
  const a5 = read.values?.m5?.v;
  const b5 = prev.read?.values?.m5?.v;
  if (Number.isFinite(a5) && Number.isFinite(b5)) {
    const px = read.pr?.px;
    const vs = read.ctx?.vwap?.side;
    if (b5 >= 70 && a5 < 70) {
      out.push(["A_dn", -1]);
      if (px === -1) { out.push(["B_dn", -1]); if (vs === -1) out.push(["C_dn", -1]); } // prettier-ignore
    }
    if (b5 <= 30 && a5 > 30) {
      out.push(["A_up", 1]);
      if (px === 1) { out.push(["B_up", 1]); if (vs === 1) out.push(["C_up", 1]); } // prettier-ignore
    }
  }
  return out;
}

/** Anda uma ação e devolve { events, refs, atrMed }. */
export function walk(sym, ss, spyDir) {
  const events = [];
  const refs = [];
  const atrAll = [];
  let sm = null;
  for (let d = WARM_DAYS; d < ss.length; d++) {
    const lo = Math.max(0, d - WINDOW_DAYS + 1);
    const cat = { t: [], o: [], h: [], l: [], c: [], v: [], g: 0 };
    for (let k = lo; k <= d; k++)
      for (const key of ["t", "o", "h", "l", "c", "v"]) cat[key].push(...ss[k][key]);
    const off = ss.slice(lo, d).reduce((s, x) => s + x.t.length, 0);
    const day = ss[d];
    let prev = null;
    for (let i = 0; i < day.t.length; i++) {
      const n = off + i + 1;
      const win = { t: cat.t.slice(0, n), o: cat.o.slice(0, n), h: cat.h.slice(0, n), l: cat.l.slice(0, n), c: cat.c.slice(0, n), v: cat.v.slice(0, n), g: 0 }; // prettier-ignore
      const nowS = day.t[i] + 300;
      const read = rsiRead(wholeFrames(win, nowS));
      const st = rsiStates(read);
      const step = stepState(sm, read, nowS * 1000);
      sm = step.next;
      const cur = { st, read, change: step.change };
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
      if (prev && read.ok && Object.keys(rets).length) {
        for (const [ev, dir] of firedAt(prev, cur)) {
          events.push({ sym, day: day.date, i, ev, dir, side: read.side, rets, atrPct: atr != null ? atr / px : null, atr, px, spy: spyDir(day.date, day.t[i]) }); // prettier-ignore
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
          hasAtr: e.atr != null,
          fp: e.atr != null && adv <= -0.5 * (e.atr / e.px) && e.dir * m.r < 0,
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
      // correção/falso positivo só onde há ATR (a partir da 15ª barra do pregão)
      const rate = (rs, k) => { const a = rs.filter((r) => r.hasAtr); return a.length ? a.filter((r) => r[k]).length / a.length : null; }; // prettier-ignore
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
          corrRate: rate(rs, "corr"),
          fpRate: rate(rs, "fp"),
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
  // normalização × deterioração: retorno CONTRA o lado dominante (−lado × r), 30 e 60 min, todo o período
  const against = (ev, hz) => {
    const xs = all.filter((e) => e.ev === ev && e.side && e.rets[hz]).map((e) => -e.side * (e.rets[hz].r - (refBy[e.sym][hz] ?? 0))); // prettier-ignore
    return { n: xs.length, mean: mean(xs), hit: xs.length ? xs.filter((x) => x > 0).length / xs.length : null }; // prettier-ignore
  };
  const normVsDeter = Object.fromEntries(["norm", "deter"].map((ev) => [ev, { "30m": against(ev, 6), "60m": against(ev, 12) }])); // prettier-ignore
  const out = {
    ran_at: new Date().toISOString(),
    source: "Yahoo Finance v8/chart (range=60d, interval=5m), só pregão regular",
    period: [days[0], days.at(-1)],
    split,
    days: days.length,
    assets: got,
    cost: COST,
    costModel: { notional: NOTIONAL, spread: SPREAD, slip: SLIP, broker: "btg" },
    tests: M,
    normVsDeter,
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

const DIR_TXT = { ob: "↓", os: "↑", ext: "contra o extremo", accelLoss: "contra o extremo", divBear: "↓", divBull: "↑", divHidden: "pelo tipo", fs: "pelo tipo", exh: "contra o lado", corr: "contra o lado", regimeUp: "↑", regimeDn: "↓", norm: "a favor do lado", deter: "contra o lado", correcting: "contra o lado", reversal: "contra o lado", recovery: "a favor do lado", resume: "a favor do lado", A_dn: "↓", A_up: "↑", B_dn: "↓", B_up: "↑", C_dn: "↓", C_up: "↑", D_dn: "↓", D_up: "↑" }; // prettier-ignore
const LAYER_TXT = {
  A: "IFR isolado",
  B: "preço + IFR",
  C: "+ VWAP",
  D: "completo multitempo (máquina)",
};

function doc(o) {
  const L = [];
  L.push("# Estudo do IFR inteligente (modo sombra)", "");
  L.push(`Gerado em ${o.ran_at.slice(0, 10)} por \`scripts/rsi-study.mjs\` (dados em \`data/rsi-study.json\`). Não gera ordem, tela nem aviso novos.`, ""); // prettier-ignore
  L.push("## Regras registradas antes dos números (10/12/2026)", "");
  L.push(
    "- Passeio barra a barra sem look-ahead: cada barra de 5 min só vê as anteriores; pivôs de divergência e failure swing só depois de 2 barras fechadas; entrada no fechamento da barra do evento.",
  );
  L.push(
    "- Eventos = transição (0 → ≥ 1) dos avisos por nível (`rsiStates`) e entradas CONFIRMADAS da máquina de estados (`stepState`, 2 barras). Conflito entre tempos fica fora (sem direção).",
  );
  L.push(
    "- Direção esperada fixa por evento (tabela abaixo). Normalização foi testada A FAVOR do lado dominante: a hipótese é que ela NÃO antecipa reversão.",
  );
  L.push(`- Camadas comparadas na mesma pergunta ("a perna contra o extremo começou?"): A ${LAYER_TXT.A} (IFR 5m cruza 70 para baixo / 30 para cima); B ${LAYER_TXT.B} (A + preço andando na mesma direção em 3 barras); C ${LAYER_TXT.C} (B + preço do lado certo da VWAP); D ${LAYER_TXT.D} (máquina confirma correção/reversão contra a alta, ou recuperação/retomada a favor da alta, e o espelho).`); // prettier-ignore
  L.push(`- Custo = tabela do BTG (\`assets/broker-costs.js\`, \`roundTrip\`) numa ordem de US$ ${o.costModel.notional.toLocaleString("pt-BR")}, + spread ${pc(o.costModel.spread)} e slippage ${pc(o.costModel.slip)} por lado = **${pc(o.cost, 3)} ida e volta**.`); // prettier-ignore
  L.push(
    "- Excesso = retorno na direção esperada menos o retorno médio de TODAS as barras do mesmo ativo e horizonte (sorteio). Sem sobreposição: nova entrada do mesmo ativo+evento só depois de sair da anterior.",
  );
  L.push(`- Desenvolvimento = 2/3 iniciais dos pregões, validação = 1/3 final (fora da amostra). p = teste t unilateral de (excesso − custo) > 0, Bonferroni por ${o.tests} testes. **Aprovado** = em algum horizonte, no desenvolvimento E na validação: excesso > custo, p corrigido < 0,05 e n ≥ 30.`); // prettier-ignore
  L.push("- Falso positivo = andou ≥ 0,5 ATR contra antes do horizonte E terminou contra. Correção = mínima ≥ 0,5 ATR abaixo da entrada. Só frequências observadas; nenhuma probabilidade calibrada.", ""); // prettier-ignore
  L.push("## Dados", "");
  L.push(`- Fonte: ${o.source}.`);
  L.push(`- Período: ${o.period[0]} a ${o.period[1]} (${o.days} pregões; os 4 primeiros de cada ativo só aquecem o motor). Validação de ${o.split} em diante.`); // prettier-ignore
  L.push(`- Ativos (${o.assets.length}): ${o.assets.join(", ")}.`);
  L.push(`- Eventos: ${o.events}.`, "");
  L.push("## Validação, 60 min", "");
  L.push("| Evento | Dir. | n | Ret. médio | Mediana | Acerto | MAE | MFE | Correção | Falso positivo | Excesso | p (Bonf.) | Veredito |"); // prettier-ignore
  L.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const ev of EVENTS) {
    const r = o.results[ev]["60m"].val;
    L.push(`| ${ev} | ${DIR_TXT[ev] ?? ""} | ${r.n} | ${pc(r.gross)} | ${pc(r.median)} | ${pc(r.hit, 1)} | ${pc(r.mae)} | ${pc(r.mfe)} | ${pc(r.corrRate, 1)} | ${pc(r.fpRate, 1)} | ${pc(r.excess)} | ${pv(r.pBonf)} | ${o.results[ev].approved ? "aprovado" : "reprovado"} |`); // prettier-ignore
  }
  L.push("", "Retorno, MAE e MFE já na direção esperada (positivo = a favor). Excesso antes do custo.", ""); // prettier-ignore
  L.push("## Camadas: IFR isolado × preço + IFR × + VWAP × completo (validação, excesso e n)", "");
  L.push("| Camada | Lado | 15 min | 30 min | 60 min | 120 min | Acerto 60 min | Falso positivo 60 min |", "|---|---|---|---|---|---|---|---|"); // prettier-ignore
  for (const ev of LAYERS) {
    const c = ["15m", "30m", "60m", "120m"].map((k) => { const r = o.results[ev][k].val; return `${pc(r.excess)} (${r.n})`; }); // prettier-ignore
    const r60 = o.results[ev]["60m"].val;
    L.push(`| ${ev[0]} ${LAYER_TXT[ev[0]]} | ${ev.endsWith("dn") ? "queda" : "alta"} | ${c.join(" | ")} | ${pc(r60.hit, 1)} | ${pc(r60.fpRate, 1)} |`); // prettier-ignore
  }
  L.push("", "## Normalização × deterioração (todo o período, retorno contra o lado dominante, já descontado o sorteio)", ""); // prettier-ignore
  L.push("| Estado confirmado | n (60 min) | Contra o lado em 30 min | Contra o lado em 60 min | % das vezes contra (60 min) |", "|---|---|---|---|---|"); // prettier-ignore
  for (const ev of ["norm", "deter"]) {
    const x = o.normVsDeter[ev];
    L.push(`| ${ev === "norm" ? "Normalização" : "Deterioração"} | ${x["60m"].n} | ${pc(x["30m"].mean, 3)} | ${pc(x["60m"].mean, 3)} | ${pc(x["60m"].hit, 1)} |`); // prettier-ignore
  }
  L.push("", "## Todos os horizontes (validação): excesso e n", "");
  L.push("| Evento | 15 min | 30 min | 60 min | 120 min | Aprovado nos dois períodos |", "|---|---|---|---|---|---|"); // prettier-ignore
  for (const ev of EVENTS) {
    const c = ["15m", "30m", "60m", "120m"].map((k) => { const r = o.results[ev][k].val; return `${pc(r.excess)} (n ${r.n})`; }); // prettier-ignore
    const ok = ["15m", "30m", "60m", "120m"].filter((k) => o.results[ev][k].dev.pass && o.results[ev][k].val.pass).join(", "); // prettier-ignore
    L.push(`| ${ev} | ${c.join(" | ")} | ${ok || "–"} |`);
  }
  L.push("", "## Cortes (60 min, todo o período, excesso médio e n)", "");
  L.push("| Evento | SPY acima da abertura | SPY abaixo | Alavancados | Não alavancados | ATR% alto | ATR% baixo |", "|---|---|---|---|---|---|---|"); // prettier-ignore
  for (const ev of EVENTS) {
    const c = o.results[ev]["60m"].cuts;
    const f = (x) => `${pc(x.excess)} (${x.n})`;
    L.push(`| ${ev} | ${f(c.spyUp)} | ${f(c.spyDown)} | ${f(c.levered)} | ${f(c.plain)} | ${f(c.volHigh)} | ${f(c.volLow)} |`); // prettier-ignore
  }
  const ap = EVENTS.filter((e) => o.results[e].approved);
  L.push("", "## Leitura", "");
  L.push(ap.length ? `Aprovados: ${ap.join(", ")}. Mesmo assim, só ~60 pregões em 20 ativos: confirmar com pregões novos antes de qualquer uso; segue em modo observacional.` : "Nenhum evento passou nos critérios registrados (excesso acima do custo e p corrigido < 0,05 nos dois períodos). O IFR inteligente segue como leitura descritiva em modo sombra/observacional: não usar como gatilho de entrada ou saída."); // prettier-ignore
  L.push("", "Rodada anterior (v1, mesmo dia, 17 eventos, custo fixo 0,10%): nenhum aprovado.", "");
  L.push("Limitações: ~60 pregões (máximo grátis do Yahoo em 5 min), um regime de mercado, eventos correlacionados entre ativos no mesmo dia (o p subestima a incerteza), janela de 6 pregões no cálculo do IFR (o app usa 5), 1 min fora do estudo (só complemento), custo em ordem de US$ 10.000 (ordem menor custa mais em %).", ""); // prettier-ignore
  return L.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) main();
