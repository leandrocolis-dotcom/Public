// Estudo "padrões de candle como confirmação de reversão" (13/12/2026, pedido do usuário: usar a skill ta-lib para
// o motor identificar padrões e reversões). Modo sombra: não muda tela, aviso nem regra.
// Regras REGISTRADAS em 13/12/2026, ANTES de rodar (não ajustar pelo resultado):
//   Dados: Yahoo v8 chart, 5 min, range 60d, os 40 ativos de intraday-tp-study; só barras do pregão regular (9h30–16h NY).
//   Padrões (definições simples no espírito do TA-Lib; corpo médio = média dos 10 corpos anteriores; barra = a que FECHOU):
//     Altistas: HAMMER (corpo ≤ 0,5× médio... ver código), ENGULF↑, MORNSTAR (estrela da manhã), PIERCING.
//     Baixistas: SHOOT (estrela cadente), ENGULF↓, EVESTAR (estrela da noite), DARKCLOUD.
//   Variantes: A = padrão sozinho; B = padrão + contexto de extremo (altista: fechamento ≤ mínimo dos 12 fechamentos
//   anteriores e IFR 14 de 5 min ≤ 35; baixista: espelho com ≥ 65). 8 padrões × 2 variantes = 16 sinais.
//   Resultado: retorno do fechamento do sinal até o fechamento 6 barras depois (30 min), na direção da reversão
//   prevista (altista +, baixista −). Entrada só entre 9h50 e 15h00; sinais do mesmo padrão/ativo a menos de 6 barras
//   do anterior são ignorados. Sorteio = média do retorno direcional de TODAS as barras 9h50–15h00 do mesmo ativo.
//   Excesso = r − sorteio do ativo. Custo ida e volta = COST do rsi-silent-study (BTG, US$ 10.000).
//   p = t unilateral de (excesso − custo) > 0; Bonferroni por 16. Desenvolvimento = 2/3 iniciais dos pregões, validação
//   = 1/3. APROVADO = dev E validação com excesso − custo > 0, p Bonferroni < 0,05 e n ≥ 30 em cada.
//   CORREÇÃO (mesmo dia, antes de ver qualquer resultado da variante B): na 1ª rodada o contexto B usava o FECHAMENTO da
//   barra do sinal, que um engolfo/estrela da manhã/perfurante nunca satisfaz por construção (5 de 8 variantes B ficaram
//   com n = 0: erro de especificação, não de resultado). Contexto B corrigido: altista = mínima das 3 últimas barras ≤
//   mínima das 12 anteriores E IFR 14 mínimo das 3 últimas ≤ 35; baixista = espelho (máxima, IFR máximo ≥ 65). As
//   variantes A e todo o resto ficam iguais; a 1ª rodada de A (nada aprovado) está em docs/ESTUDO-CANDLES-REVERSAO.md.
//   Limite assumido: não refaz o radar de virada barra a barra; testa se o candle, no extremo, prevê reversão por si
//   (condição NECESSÁRIA para servir de filtro do radar).
// Uso: node scripts/candle-reversal-study.mjs [--cache pasta]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { nyClock } from "../assets/sessions.js";
import { rsi } from "../assets/chart-ta.js";
import { COST, tTest } from "./rsi-silent-study.mjs";
import { SYMS } from "./intraday-tp-study.mjs";

const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");
export const HZ = 6;
export const PATS = [
  "HAMMER",
  "ENGULF_UP",
  "MORNSTAR",
  "PIERCING",
  "SHOOT",
  "ENGULF_DN",
  "EVESTAR",
  "DARKCLOUD",
];
const BULL = new Set(["HAMMER", "ENGULF_UP", "MORNSTAR", "PIERCING"]);

const body = (b, i) => Math.abs(b.c[i] - b.o[i]);
const rng = (b, i) => b.h[i] - b.l[i];
const up = (b, i) => b.c[i] > b.o[i];
const dn = (b, i) => b.c[i] < b.o[i];
const avgBody = (b, i) => {
  let s = 0;
  for (let k = i - 10; k < i; k++) s += body(b, k);
  return s / 10;
};

/** Padrões que FECHARAM na barra i (puro; precisa de i ≥ 12). */
export function patternsAt(b, i) {
  const out = [];
  const ab = avgBody(b, i);
  if (!(ab > 0) || !(rng(b, i) > 0)) return out;
  const bd = body(b, i);
  const lo = Math.min(b.o[i], b.c[i]) - b.l[i];
  const hi = b.h[i] - Math.max(b.o[i], b.c[i]);
  const mid1 = (b.o[i - 1] + b.c[i - 1]) / 2;
  const long1 = body(b, i - 1) > ab;
  if (bd <= ab && lo >= 2 * bd && hi <= 0.1 * rng(b, i) && bd > 0) out.push("HAMMER");
  if (bd <= ab && hi >= 2 * bd && lo <= 0.1 * rng(b, i) && bd > 0) out.push("SHOOT");
  if (dn(b, i - 1) && up(b, i) && b.c[i] >= b.o[i - 1] && b.o[i] <= b.c[i - 1] && bd > body(b, i - 1)) out.push("ENGULF_UP"); // prettier-ignore
  if (up(b, i - 1) && dn(b, i) && b.c[i] <= b.o[i - 1] && b.o[i] >= b.c[i - 1] && bd > body(b, i - 1)) out.push("ENGULF_DN"); // prettier-ignore
  if (dn(b, i - 1) && long1 && up(b, i) && b.o[i] < b.l[i - 1] && b.c[i] > mid1 && b.c[i] < b.o[i - 1]) out.push("PIERCING"); // prettier-ignore
  if (up(b, i - 1) && long1 && dn(b, i) && b.o[i] > b.h[i - 1] && b.c[i] < mid1 && b.c[i] > b.o[i - 1]) out.push("DARKCLOUD"); // prettier-ignore
  const star = body(b, i - 1) <= 0.5 * ab;
  const long2 = body(b, i - 2) > ab;
  const mid2 = (b.o[i - 2] + b.c[i - 2]) / 2;
  if (dn(b, i - 2) && long2 && star && up(b, i) && b.c[i] > mid2) out.push("MORNSTAR");
  if (up(b, i - 2) && long2 && star && dn(b, i) && b.c[i] < mid2) out.push("EVESTAR");
  return out;
}

async function fetchBars(sym) {
  const f = CACHE ? `${CACHE}/${sym}_candle5m_60d.json` : null;
  if (f) {
    try {
      return JSON.parse(await readFile(f, "utf8"));
    } catch {
      /* baixa */
    }
  }
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=5m&range=60d&includePrePost=true`, { headers: { "User-Agent": "Mozilla/5.0" } }); // prettier-ignore
  const x = (await r.json())?.chart?.result?.[0];
  const q = x?.indicators?.quote?.[0];
  const out = { t: [], o: [], h: [], l: [], c: [] };
  (x?.timestamp ?? []).forEach((t, i) => {
    if (![q.open[i], q.high[i], q.low[i], q.close[i]].every((y) => y > 0)) return;
    const { min } = nyClock(t * 1000);
    if (min < 570 || min >= 960) return; // só o pregão regular
    out.t.push(t);
    out.o.push(q.open[i]);
    out.h.push(q.high[i]);
    out.l.push(q.low[i]);
    out.c.push(q.close[i]);
  });
  if (f && out.t.length) await writeFile(f, JSON.stringify(out));
  return out;
}

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

export async function run() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const ev = []; // { sig, sym, date, r, base }
  let nBars = 0;
  for (const sym of SYMS) {
    const b = await fetchBars(sym);
    if (b.t.length < 500) continue;
    const meta = b.t.map((t) => nyClock(t * 1000));
    const ifr = rsi(b.c, 14);
    const sgn = { up: 1, dn: -1 };
    const baseUp = [];
    const sigs = [];
    const last = {};
    for (let i = 14; i < b.c.length - HZ; i++) {
      const m = meta[i];
      if (meta[i + HZ].date !== m.date || m.min < 590 || m.min > 900) continue;
      nBars++;
      const r = b.c[i + HZ] / b.c[i] - 1;
      baseUp.push(r);
      for (const p of patternsAt(b, i)) {
        const bull = BULL.has(p);
        const dir = bull ? sgn.up : sgn.dn;
        let minPrev = Infinity;
        let maxPrev = -Infinity;
        for (let k = i - 14; k < i - 2; k++) {
          minPrev = Math.min(minPrev, b.l[k]);
          maxPrev = Math.max(maxPrev, b.h[k]);
        }
        const l3 = Math.min(b.l[i], b.l[i - 1], b.l[i - 2]);
        const h3 = Math.max(b.h[i], b.h[i - 1], b.h[i - 2]);
        const r3 = [ifr[i], ifr[i - 1], ifr[i - 2]].filter((x) => x != null);
        const ctx = r3.length > 0 && (bull ? l3 <= minPrev && Math.min(...r3) <= 35 : h3 >= maxPrev && Math.max(...r3) >= 65); // prettier-ignore
        for (const v of ["A", "B"]) {
          if (v === "B" && !ctx) continue;
          const key = `${p}|${v}`;
          if (last[key] != null && i - last[key] < HZ) continue;
          last[key] = i;
          sigs.push({ sig: key, dir, r: dir * r, date: m.date });
        }
      }
    }
    const bu = mean(baseUp) ?? 0; // sorteio altista = média do retorno; baixista = −média
    for (const s of sigs) ev.push({ ...s, sym, base: s.dir * bu });
  }
  const dates = [...new Set(ev.map((e) => e.date))].sort();
  const cut = dates[Math.floor((dates.length * 2) / 3)];
  const rows = [];
  for (const p of PATS) {
    for (const v of ["A", "B"]) {
      const key = `${p}|${v}`;
      const all = ev.filter((e) => e.sig === key);
      const f = (xs) => {
        const t = tTest(xs.map((e) => e.r - e.base));
        return { n: t.n, excess: t.mean, net: t.mean != null ? t.mean - COST : null, p: t.p != null ? Math.min(1, t.p * 16) : null, hit: xs.length ? xs.filter((e) => e.r > 0).length / xs.length : null, baseHit: null }; // prettier-ignore
      };
      const dev = f(all.filter((e) => e.date < cut));
      const val = f(all.filter((e) => e.date >= cut));
      const ok = (x) => x.n >= 30 && x.net > 0 && x.p != null && x.p < 0.05;
      rows.push({ sig: key, all: f(all), dev, val, approved: ok(dev) && ok(val) });
    }
  }
  return {
    generated: new Date().toISOString().slice(0, 10),
    syms: SYMS.length,
    bars: nBars,
    cost: COST,
    cut,
    rows,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await run();
  await writeFile(
    new URL("../data/candle-reversal-study.json", import.meta.url),
    JSON.stringify(res, null, 1),
  );
  const pc = (x) => (x == null ? "  –  " : (x * 100).toFixed(3) + "%");
  console.log(`barras avaliadas ${res.bars} · custo ${pc(res.cost)} · corte dev/val ${res.cut}`);
  for (const r of res.rows) console.log(`${r.sig.padEnd(16)} n=${String(r.all.n).padStart(5)} excesso ${pc(r.all.excess)} | dev n=${r.dev.n} ${pc(r.dev.excess)} p${r.dev.p?.toFixed(3)} | val n=${r.val.n} ${pc(r.val.excess)} p${r.val.p?.toFixed(3)} ${r.approved ? "APROVADO" : ""}`); // prettier-ignore
}
