// Estudo da DECISÃO POR POSIÇÃO (aba Carteira › Decisão, assets/pos-decide.js) contra o histórico (15/12/2026,
// pedido do usuário: "IFR + velas respondendo vender ou comprar"; a verificação pedia o teste contra preços passados).
// Modo sombra: não muda tela, regra nem aviso. Não reajustar POS_CFG, matriz ou pesos pelo resultado.
// Regras REGISTRADAS em 15/12/2026, ANTES de rodar:
//   Dados: Yahoo v8 chart, 5 min com pré/pós, range 60d (cache opcional --cache), os 20 ativos de rsi-study.mjs,
//   relógio de NY (extSessions/outcome de rsi-silent-study.mjs). Só barras do PREGÃO regular contam como decisão.
//   Reprodução da tela barra a barra, sem olhar o futuro (janela = barras até i das 5 datas mais recentes):
//   IFR = rsiFramesOf + rsiRead + stepState/estado mostrado + decide(held: true) + steadyTodo + strongDown (= ifrRow
//   de rsi-view.js, sem pêndulo); velas = buildFrames (só 5 min; o 1 min não existe no histórico do Yahoo, então o
//   Momentum de 1 min fica de fora) + readFrame + signalOf; VWAP = vwapOf; ATR = unidade da vela de 5 min; stop do
//   dia = suggestStop(máxima da sessão); posDecide sem limite de perda do principal (não há preço médio) e sem limite
//   do dia; histerese steadyPos (2 velas). Preço = fechamento da barra; liveMove nos fechamentos de 5 min.
//   Registro = barra do pregão em que a decisão MOSTRADA muda (1ª barra de cada dia só inicializa).
//   Desfecho = retorno até +30, +60, +120 min e até o fim do dia (pós incluso), só barras depois do registro.
//   Excesso = dir × (r − média de TODAS as barras do pregão do mesmo ativo, data e horizonte). dir: Vender e Reduzir =
//   −1 (sair evita perda), Comprar mais = +1, Manter = informativo. Grupos: Vender, Reduzir, Saída (Vender ou
//   Reduzir), Comprar mais. Sem sobreposição: nova entrada do mesmo ativo no mesmo grupo só depois de sair da anterior.
//   Custo = ida e volta do BTG (COST de rsi-silent-study.mjs). p = t unilateral de (excesso − custo) > 0; Bonferroni
//   pelo nº de células (grupo × horizonte) com n ≥ 30. Desenvolvimento = 2/3 iniciais dos pregões, validação = 1/3.
//   APROVADO = em algum horizonte, no desenvolvimento E na validação: excesso > custo, p Bonferroni < 0,05, n ≥ 30.
//   Também: % de barras em cada decisão e trocas por ativo por pregão.
// DIÁRIO de pregões novos (15/12/2026, mesmas regras, fora da amostra do estudo): `--journal` (no fechamento.yml)
//   grava só pregões completos DEPOIS de 2026-12-14 em data/pos-decide-journal.json (registros com troca + médias de
//   referência por ativo e data, sem duplicar) e julga o diário com summarizePos → docs/ESTUDO-DECISAO-POSICAO-NOVOS.md.
//   Veredito só com ≥ 20 pregões (antes disso "em observação"). Não reajustar regras pelo diário sem ordem do usuário.
// Uso: node scripts/pos-decide-study.mjs [--cache pasta] [--range 60d] [--journal]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { nyClock, sessionInfo } from "../assets/sessions.js";
import { rsiFramesOf } from "../assets/rsi-calc.js";
import { rsiRead } from "../assets/rsi-scores.js";
import { candidateState, stepState } from "../assets/rsi-state.js";
import { divSignal } from "../assets/rsi-divergence.js";
import { rsiEntry } from "../assets/watch-rsi4.js";
import { liveMove, screenTodo, steadyTodo } from "../assets/rsi-live.js";
import { decide, rsiBand } from "../assets/ifr-decide.js";
import { shortTrend } from "../assets/ifr-trend.js";
import { strongDown } from "../assets/ifr-rank.js";
import { suggestStop } from "../assets/ifr-stop.js";
import { buildFrames, readFrame } from "../assets/candle-read.js";
import { signalOf, vwapOf } from "../assets/mtfa.js";
import { posDecide, steadyPos } from "../assets/pos-decide.js";
import { COST, extSessions, fetchBars, outcome, tTest } from "./rsi-silent-study.mjs";
import { SYMS } from "./rsi-study.mjs";

const ROOT = new URL("../", import.meta.url);
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");
const WIN = 5;
export const HZS = [30, 60, 120, "eod"];
export const GROUPS = { sell: ["sell"], trim: ["trim"], exit: ["sell", "trim"], add: ["add"] };
const DIR = { sell: -1, trim: -1, exit: -1, add: 1 };
const NAMES = {
  sell: "Vender",
  trim: "Reduzir",
  exit: "Saída (Vender ou Reduzir)",
  add: "Comprar mais",
};

/** Decisão mostrada na barra (mesma montagem da aba). mem = { sm, todo, pos } por ativo, mutado. Puro no resto. */
export function decideAt(win, nowS, mem) {
  const frames = rsiFramesOf(win, null, nowS, { regular: true, ext: false });
  const read = frames ? rsiRead(frames) : { ok: false, values: {} };
  if (read.ok && !read.stale) mem.sm = stepState(mem.sm, read, nowS * 1000).next;
  let st = null;
  if (read.ok) st = mem.sm?.st && read.bar != null && mem.sm.lastBar != null && read.bar - mem.sm.lastBar <= 600 ? mem.sm.st : (candidateState(read)?.st ?? null); // prettier-ignore
  const entry = !!rsiEntry(read)?.ok;
  const div = read.ok ? divSignal(read) : null;
  const atr5 = read.ctx?.atr ?? null;
  const mv = read.ok && frames?.m5?.ok ? liveMove(read.price, frames.m5.closed.c, atr5) : null;
  const live = mv ? { ...mv, px: read.price } : read.ok ? { px: read.price } : null;
  const tr = shortTrend(win);
  const band = frames ? rsiBand(frames) : null;
  const dec = decide({ read, sm: st ? { st } : null, entry, div, live, tr, band, mkt: null, held: true, warm60: !!frames?.m60?.warming }, screenTodo(read, st, entry, div, live)); // prettier-ignore
  let todo = dec.todo;
  if (read.ok) {
    const r = steadyTodo(mem.todo, todo, read.bar);
    mem.todo = r.mem;
    todo = r.todo;
  }
  const alarm = strongDown(read, st);
  if (alarm) todo = { label: "Proteger: queda forte", tone: "sell" };
  // velas (só 5 min → 30/60 agregados)
  const fr = buildFrames({ m5: win, nowS });
  const rd = { m5: fr.m5 ? readFrame(fr.m5) : null, m30: fr.m30 ? readFrame(fr.m30) : null, m60: fr.m60 ? readFrame(fr.m60) : null }; // prettier-ignore
  const sig = { m60: signalOf(rd.m60), m30: signalOf(rd.m30), m5: signalOf(rd.m5), m1: null };
  const atr = rd.m5?.ok ? rd.m5.unit : null;
  const px = read.ok ? read.price : win.c.at(-1);
  const day = new Date(nowS * 1000).toISOString().slice(0, 10);
  const vwap = fr.m5 ? vwapOf(fr.m5, { dayOf: (t) => new Date(t * 1000).toISOString().slice(0, 10), day, ext: false, px, atr }) : null; // prettier-ignore
  // stop do dia: máxima da sessão atual nas barras fechadas
  const cl = frames?.m5?.closed;
  let hi = null;
  if (cl?.h?.length && read.ok) {
    let j = cl.t.length - 1;
    while (j > 0 && cl.t[j] - cl.t[j - 1] <= 900) j--;
    hi = Math.max(...cl.h.slice(j));
  }
  const dayStop = read.ok ? suggestStop({ high: hi, atr: atr5, read, st }) : null;
  const ifr = { read, rank: dec.rank, todo, alarm, tr, band, live };
  const d = posDecide({ ifr, tr, band, live, sig, vwap, rsi5: read.values?.m5?.v ?? null, atr, px, close: read.ok ? read.price : null, lossStop: null, dayStop, pnlStop: false }); // prettier-ignore
  const r = steadyPos(mem.pos, d, read.bar ?? null, nowS * 1000);
  mem.pos = r.mem;
  return { key: r.show.key, raw: d.key, atr: atr5 };
}

/** Anda um ativo: um registro por barra do pregão (key mostrada) + desfechos. */
export function walkPos(sym, days) {
  const rows = [];
  const refs = {};
  const mem = {};
  let prev = null;
  for (let d = WIN - 1; d < days.length; d++) {
    const day = days[d];
    const cat = { t: [], o: [], h: [], l: [], c: [], v: [], s: [] };
    for (let k = d - WIN + 1; k <= d; k++)
      for (const key of Object.keys(cat)) cat[key].push(...days[k][key]);
    const off = cat.t.length - day.t.length;
    prev = null;
    for (let i = 0; i < day.t.length; i++) {
      if (day.s[i] !== "reg") continue;
      const n = off + i + 1;
      const win = { g: 0 };
      for (const key of Object.keys(cat)) win[key] = cat[key].slice(0, n);
      const x = decideAt(win, day.t[i] + 300, mem);
      const oc = outcome(day, i, x.atr);
      for (const h of HZS) {
        const v = oc.r[h];
        if (v == null) continue;
        const a = ((refs[day.date] ??= {})[h] ??= [0, 0]);
        a[0] += v;
        a[1] += 1;
      }
      rows.push({
        sym,
        date: day.date,
        t: day.t[i],
        key: x.key,
        chg: prev != null && x.key !== prev,
        r: oc.r,
      });
      prev = x.key;
    }
  }
  return { rows, refs };
}

/** Resume: por grupo × horizonte × (dev, val), com sobreposição evitada por ativo. Puro. */
export function summarizePos(rows, refs, dates) {
  const cut = dates[Math.floor((dates.length * 2) / 3)] ?? dates.at(-1);
  const out = {};
  for (const [g, keys] of Object.entries(GROUPS)) {
    for (const h of HZS) {
      const part = { dev: [], val: [] };
      const busy = {};
      for (const x of rows) {
        if (!x.chg || !keys.includes(x.key)) continue;
        const r = x.r[h];
        const ref = refs[x.sym]?.[x.date]?.[h];
        if (r == null || !ref?.[1]) continue;
        const endT = h === "eod" ? Infinity : x.t + h * 60;
        if (busy[x.sym] != null && x.t < busy[x.sym]) continue;
        busy[x.sym] = h === "eod" ? Date.parse(`${x.date}T23:59:59Z`) / 1000 : endT;
        part[x.date < cut ? "dev" : "val"].push(DIR[g] * (r - ref[0] / ref[1]));
      }
      out[`${g}|${h}`] = { dev: tTest(part.dev), val: tTest(part.val) };
    }
  }
  const cells = Object.values(out).filter((c) => c.dev.n >= 30 && c.val.n >= 30).length || 1;
  for (const c of Object.values(out)) {
    for (const s of ["dev", "val"]) c[s].pB = c[s].p == null ? null : Math.min(1, c[s].p * cells);
    c.ok = ["dev", "val"].every((s) => c[s].n >= 30 && c[s].mean > COST && c[s].pB < 0.05);
  }
  return { cells, cut, out };
}

export const JOURNAL_FROM = "2026-12-14"; // último pregão do estudo: o diário só aceita datas depois dele
export const JOURNAL_MIN = 20;

/** Acrescenta ao diário os pregões novos (só registros com troca + referências); não duplica. Puro. */
export function addToJournal(j, rows, refs, from = JOURNAL_FROM) {
  const out = { days: { ...(j?.days ?? {}) } };
  let added = 0;
  for (const [sym, byDate] of Object.entries(refs)) {
    for (const [date, ref] of Object.entries(byDate)) {
      if (date <= from) continue;
      const D = (out.days[date] ??= { syms: [], refs: {}, rows: [] });
      if (D.syms.includes(sym)) continue;
      D.syms = [...D.syms, sym];
      D.refs = { ...D.refs, [sym]: ref };
      const add = rows.filter((x) => x.sym === sym && x.date === date && x.chg);
      D.rows = [...D.rows, ...add];
      added += add.length;
    }
  }
  return { journal: out, added };
}

/** Julga o diário: mesmas regras do estudo; "em observação" com menos de JOURNAL_MIN pregões. Puro. */
export function judgeJournal(j, min = JOURNAL_MIN) {
  const dates = Object.keys(j.days).sort();
  const rows = dates.flatMap((d) => j.days[d].rows);
  const refs = {};
  for (const d of dates)
    for (const [s, r] of Object.entries(j.days[d].refs)) (refs[s] ??= {})[d] = r;
  const sum = summarizePos(rows, refs, dates);
  return { nDates: dates.length, dates: [dates[0] ?? null, dates.at(-1) ?? null], status: dates.length < min ? "em observação" : Object.values(sum.out).some((c) => c.ok) ? "aprovado" : "reprovado", ...sum }; // prettier-ignore
}

async function journalMain() {
  const f = new URL("data/pos-decide-journal.json", ROOT);
  let j = { days: {} };
  try {
    j = JSON.parse(await readFile(f, "utf8"));
  } catch {
    /* primeiro dia */
  }
  const now = nyClock(Date.now());
  const done = (date) => date < now.date || (date === now.date && now.min >= sessionInfo(date).closeMin + 5); // prettier-ignore
  const rows = [];
  const refs = {};
  for (const s of SYMS) {
    let days;
    try {
      days = extSessions(await fetchBars(s, arg("--range") ?? "10d")).filter((d) => d.s.filter((x) => x === "reg").length >= 60); // prettier-ignore
    } catch {
      continue;
    }
    if (days.length < WIN) continue;
    const r = walkPos(s, days);
    rows.push(...r.rows);
    refs[s] = Object.fromEntries(Object.entries(r.refs).filter(([d]) => done(d)));
  }
  const { journal, added } = addToJournal(j, rows, refs);
  journal.updated = new Date().toISOString();
  await writeFile(f, JSON.stringify(journal));
  const v = judgeJournal(journal);
  await writeFile(new URL("docs/ESTUDO-DECISAO-POSICAO-NOVOS.md", ROOT), journalDoc(v));
  console.log(`diário: +${added} registros, ${v.nDates} pregões, ${v.status}`);
}

function journalDoc(v) {
  const L = ["# Decisão por posição: validação com pregões novos", ""];
  L.push(`Diário de \`scripts/pos-decide-study.mjs --journal\` (fechamento diário), só pregões depois de ${JOURNAL_FROM}, mesmas regras registradas do estudo (\`docs/ESTUDO-DECISAO-POSICAO.md\`). Veredito com ≥ ${JOURNAL_MIN} pregões.`, ""); // prettier-ignore
  L.push(`- Pregões: ${v.nDates}${v.nDates ? ` (${v.dates[0]} a ${v.dates[1]})` : ""}. Status: **${v.status}**.`, ""); // prettier-ignore
  if (!v.nDates) return L.join("\n");
  L.push("| Decisão | Horizonte | Desenv. n | Desenv. excesso | Valid. n | Valid. excesso | Aprovado |", "|---|---|---|---|---|---|---|"); // prettier-ignore
  for (const [k, c] of Object.entries(v.out)) {
    const [g, h] = k.split("|");
    L.push(`| ${NAMES[g]} | ${h === "eod" ? "fim do dia" : `${h} min`} | ${c.dev.n} | ${pc(c.dev.mean)} | ${c.val.n} | ${pc(c.val.mean)} | ${c.ok ? "✅" : "–"} |`); // prettier-ignore
  }
  return L.join("\n") + "\n";
}

async function main() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  if (process.argv.includes("--journal")) return journalMain();
  const range = arg("--range") ?? "60d";
  const rows = [];
  const refs = {};
  const t0 = Date.now();
  for (const s of SYMS) {
    let days;
    try {
      days = extSessions(await fetchBars(s, range)).filter(
        (d) => d.s.filter((x) => x === "reg").length >= 60,
      );
    } catch {
      continue;
    }
    if (days.length < WIN + 1) continue;
    const r = walkPos(s, days);
    rows.push(...r.rows);
    refs[s] = r.refs;
    console.log(
      `${s}: ${days.length - WIN + 1} pregões (${((Date.now() - t0) / 1000).toFixed(0)} s)`,
    );
  }
  if (!rows.length) throw new Error("sem dados do Yahoo");
  const dates = [...new Set(rows.map((x) => x.date))].sort();
  const sum = summarizePos(rows, refs, dates);
  const share = {};
  for (const x of rows) share[x.key] = (share[x.key] ?? 0) + 1;
  const chg = rows.filter((x) => x.chg).length;
  const symDays = new Set(rows.map((x) => `${x.sym}|${x.date}`)).size;
  const res = { updated: new Date().toISOString(), range, syms: Object.keys(refs).length, dates: [dates[0], dates.at(-1)], nDates: dates.length, bars: rows.length, cost: COST, share: Object.fromEntries(Object.entries(share).map(([k, v]) => [k, v / rows.length])), changesPerSymDay: chg / symDays, ...sum }; // prettier-ignore
  await writeFile(new URL("data/pos-decide-study.json", ROOT), JSON.stringify(res, null, 1));
  await writeFile(new URL("docs/ESTUDO-DECISAO-POSICAO.md", ROOT), doc(res));
  console.log(doc(res));
}

const pc = (x, d = 3) => (x == null ? "–" : `${(x * 100).toFixed(d)}%`);
const pv = (x) => (x == null ? "–" : x < 0.001 ? "< 0,001" : x.toFixed(3));

function doc(o) {
  const L = [];
  L.push("# Estudo: decisão por posição (IFR + velas) contra o histórico", "");
  L.push(`Gerado por \`scripts/pos-decide-study.mjs\` em ${o.updated.slice(0, 10)}. Regras registradas no cabeçalho do script ANTES de rodar; modo sombra (não muda tela, regra nem aviso; não reajustar pelo resultado).`, ""); // prettier-ignore
  L.push(`- Amostra: ${o.syms} ativos, ${o.nDates} pregões (${o.dates[0]} a ${o.dates[1]}), ${o.bars} barras de 5 min do pregão; desenvolvimento até ${o.cut}, validação depois.`); // prettier-ignore
  L.push(`- Custo de ida e volta (BTG, US$ 10 mil): ${pc(o.cost)}. Células testadas (n ≥ 30 nos dois períodos): ${o.cells}.`); // prettier-ignore
  L.push(`- Tempo em cada decisão: ${Object.entries(o.share).map(([k, v]) => `${k} ${(v * 100).toFixed(1)}%`).join(", ")}. Trocas por ativo por pregão: ${o.changesPerSymDay.toFixed(1)}.`, ""); // prettier-ignore
  L.push("Excesso = quanto a decisão acertou o lado contra a média do próprio ativo no dia (saída: queda evitada; compra: alta a mais).", ""); // prettier-ignore
  L.push("| Decisão | Horizonte | Desenv. n | Desenv. excesso | p Bonf. | Valid. n | Valid. excesso | p Bonf. | Aprovado |", "|---|---|---|---|---|---|---|---|---|"); // prettier-ignore
  for (const [k, c] of Object.entries(o.out)) {
    const [g, h] = k.split("|");
    L.push(`| ${NAMES[g]} | ${h === "eod" ? "fim do dia" : `${h} min`} | ${c.dev.n} | ${pc(c.dev.mean)} | ${pv(c.dev.pB)} | ${c.val.n} | ${pc(c.val.mean)} | ${pv(c.val.pB)} | ${c.ok ? "✅" : "–"} |`); // prettier-ignore
  }
  const any = Object.values(o.out).some((c) => c.ok);
  L.push("", any ? "**Veredito: alguma célula aprovada** (ver tabela)." : "**Veredito: nenhuma decisão aprovada**: a regra organiza a leitura, mas não mostrou vantagem acima do custo no histórico.", ""); // prettier-ignore
  L.push("Limites: sem 1 min (o Yahoo guarda ~7 dias), sem limite de perda do principal e do dia (dependem da posição), sem pêndulo; preço = fechamento da barra de 5 min.", ""); // prettier-ignore
  return L.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) main();
