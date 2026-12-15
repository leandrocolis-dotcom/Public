// Estudo SILENCIOSO do IFR inteligente (10/12/2026, pedido do usuário: "testar todas as variáveis: exaustão,
// tendência, momento, entrada etc."; exemplo de incoerência: "o app indica comprar NVDA por 'alta confirmada' e o
// ativo está caindo no pós-market"). Modo sombra: não muda tela, aviso nem regra. Separado de scripts/rsi-study.mjs
// (eventos, só pregão regular), que segue igual.
// Regras REGISTRADAS em 10/12/2026, ANTES de rodar (não ajustar parâmetros pelo resultado):
//   Dados: Yahoo v8 chart, barras de 5 min COM pré/pós (includePrePost=true); 60d na 1ª vez, 10d nas seguintes (o
//   fechamento roda antes das 20h de NY: com 5d o pregão anterior completo ficaria sem os 4 pregões de aquecimento).
//   Mesmos 20 ativos de rsi-study.mjs. Horário em relógio de NY (t + gmtoffset da data, g = 0; vale no horário de verão).
//   Reproduz a TELA barra a barra, sem olhar o futuro: na barra i (fim = agora) a janela = as barras até i das 5 datas
//   de pregão mais recentes (= api/intraday?win=rsix, range 5d); motor = rsiFramesOf (rsi-calc.js) com regular: true e
//   ext = sessão da barra ≠ pregão (pré/pós: regular + cauda estendida; pregão: só o regular); rsiRead; máquina de
//   estados (stepState, como o trackRsi, só leitura fresca) e o estado mostrado da tela (confirmado se é da barra
//   atual, senão o candidato); rsiEntry (✅); divSignal; "O que fazer" = screenTodo (rsi-live.js) COM a trava do preço
//   (live = liveMove(fechamento da barra, fechamentos do 5 min, ATR de 5 min)) e SEM a trava (live = null). 1 min fora
//   (o Yahoo guarda só ~7 dias de 1 min): o Momento perde o complemento de 1 min.
//   Registro = barra fechada em que algo MUDA: "O que fazer" com trava (T) ou sem trava (U), entrada ✅ não→sim (E),
//   divergência hot aparece (H), estado mostrado troca (S). 1ª barra de cada ativo só inicializa.
//   Desfecho (só barras DEPOIS do registro, mesma data, até o fim do pós: 20h ou 17h no meio pregão): retorno a +15,
//   +30, +60, +120 min e até o fim da sessão estendida (preço = último fechamento com fim ≤ alvo; horizonte além do
//   fim do pós não conta); MFE/MAE em 120 min em ATR de 5 min (rsiRead ctx.atr); ATRASO = minutos até o preço andar
//   0,5 ATR a favor (até o fim do pós) e até o pico favorável em 120 min; JÁ ANDOU = variação dos 30 min ANTES do
//   sinal em ATR (preço real com pré/pós); TARDIO = já andou ≥ 1 ATR a favor; INCOERENTE AGORA = preço contra o
//   sinal ≤ −0,25 ATR nos 15 E nos 30 min anteriores (compra com preço caindo / venda com preço subindo).
//   Direção: "O que fazer" buy = +1, sell = −1, wait/hold = informativo (só o retorno, sem teste); ✅ e hot = +1;
//   estados: Deterioração/Exaustão/Correção/Possível reversão = contra o lado, Recuperação/Retomada/Normalização = a
//   favor (como rsi-study), Normal/Atenção informativos; faixas (sobre todos os registros): Momento, Tendência e
//   Composto ≤ −50 / −50 a −25 / −25 a 25 / 25 a 50 / ≥ 50 (direção = sinal, faixa do meio informativa); Exaustão
//   < 30 / 30–50 / 50–70 / ≥ 70 contra o lado exausto; Correção < 30 / 30–50 / 50–70 / ≥ 70 contra o lado dominante;
//   "trava bloqueou" = compra que a trava virou "Aguardar" (testada como compra: excesso negativo = a trava ajudou).
//   Por grupo × sessão (todas, pré, pregão, pós) × horizonte: nova entrada do mesmo ativo no mesmo grupo só depois de
//   sair da anterior. Excesso = dir × (r − média de TODAS as barras do mesmo ativo e horizonte). Custo = tabela do BTG
//   (roundTrip, US$ 10.000) + spread 0,02% + slippage 0,01% por lado (igual a rsi-study; no pré/pós o spread real é
//   maior, então o custo aqui é otimista). p = t unilateral de (excesso − custo) > 0; Bonferroni pelo nº de células
//   direcionais (grupo × sessão × horizonte) com n ≥ 30. Desenvolvimento = 2/3 iniciais dos pregões, validação = 1/3.
//   APROVADO = em algum horizonte, no desenvolvimento E na validação: excesso > custo, p Bonferroni < 0,05, n ≥ 30.
//   Diário que só cresce: data/rsi-silent-journal.json (um campo por pregão completo, sem duplicar, 180 dias).
// Uso: node scripts/rsi-silent-study.mjs [--cache pasta] [--range 60d]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { nyClock, sessionInfo } from "../assets/sessions.js";
import { rsiFramesOf } from "../assets/rsi-calc.js";
import { rsiRead } from "../assets/rsi-scores.js";
import { candidateState, stepState } from "../assets/rsi-state.js";
import { divSignal } from "../assets/rsi-divergence.js";
import { rsiEntry } from "../assets/watch-rsi4.js";
import { liveMove, screenTodo } from "../assets/rsi-live.js";
import { decide, rsiBand } from "../assets/ifr-decide.js";
import { shortTrend } from "../assets/ifr-trend.js";
import { roundTrip } from "../assets/broker-costs.js";
import { SYMS } from "./rsi-study.mjs";

const ROOT = new URL("../", import.meta.url);
const JOURNAL = new URL("data/rsi-silent-journal.json", ROOT);
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");

const NOTIONAL = 10_000;
const SPREAD = 0.0002;
const SLIP = 0.0001;
export const COST = roundTrip("long", NOTIONAL / 100, 100, { spread: SPREAD, slip: SLIP }).total / NOTIONAL; // prettier-ignore
export const HZ = [15, 30, 60, 120, "eod"];
export const CFG = Object.freeze({
  winDays: 5, // datas na janela do motor (= range 5d do win=rsix)
  move: 0.5, // atraso: 0,5 ATR a favor
  late: 1, // tardio: já andou ≥ 1 ATR a favor nos 30 min antes
  inco: 0.25, // incoerente: ≤ −0,25 ATR contra nos 15 E nos 30 min antes
  maxGapMin: 60, // preço "antes" só se a barra de referência não estiver a mais de 60 min do alvo
  keepDays: 180, // ~125 pregões (~28 MB): 2 anos passaria do limite de arquivo do GitHub
});
const SESS = ["all", "pre", "reg", "post"];

// ── dados ───────────────────────────────────────────────────────────────────────────────────────────────────
export async function fetchBars(sym, range) {
  const f = CACHE ? `${CACHE}/${sym}_rsix5m_${range}.json` : null;
  if (f) {
    try {
      return JSON.parse(await readFile(f, "utf8"));
    } catch {
      /* baixa */
    }
  }
  let x = null;
  for (let k = 0; k < 3 && !x; k++) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=5m&range=${range}&includePrePost=true`, { headers: { "User-Agent": "Mozilla/5.0" } }); // prettier-ignore
      x = (await r.json())?.chart?.result?.[0] ?? null;
    } catch {
      await new Promise((ok) => setTimeout(ok, 1500 * (k + 1)));
    }
  }
  const q = x?.indicators?.quote?.[0];
  const out = { t: [], o: [], h: [], l: [], c: [], v: [] };
  (x?.timestamp ?? []).forEach((t, i) => {
    if (![q.high[i], q.low[i], q.close[i]].every((y) => y > 0)) return;
    out.t.push(t);
    out.o.push(q.open?.[i] > 0 ? q.open[i] : null);
    out.h.push(q.high[i]);
    out.l.push(q.low[i]);
    out.c.push(q.close[i]);
    out.v.push(q.volume?.[i] ?? 0);
  });
  if (f && out.t.length) await writeFile(f, JSON.stringify(out));
  return out;
}

/**
 * Barras por data de pregão em relógio de NY (t + offset da própria data, g = 0) com a sessão de cada barra
 * (pre < 9h30 ≤ reg < 16h, ou 13h no meio pregão ≤ post). Datas sem pregão ficam fora. Puro.
 */
export function extSessions(b) {
  const out = [];
  let cur = null;
  for (let i = 0; i < b.t.length; i++) {
    const { date, min } = nyClock(b.t[i] * 1000);
    const info = sessionInfo(date);
    if (!info.open || min < 240 || min >= info.postEnd) continue;
    const s = min < 570 ? "pre" : min >= info.closeMin ? "post" : "reg";
    if (cur?.date !== date)
      out.push((cur = { date, end: Date.parse(`${date}T00:00:00Z`) / 1000 + info.postEnd * 60, t: [], o: [], h: [], l: [], c: [], v: [], s: [] })); // prettier-ignore
    cur.t.push(Date.parse(`${date}T00:00:00Z`) / 1000 + min * 60);
    cur.o.push(b.o?.[i] ?? null);
    cur.h.push(b.h[i]);
    cur.l.push(b.l[i]);
    cur.c.push(b.c[i]);
    cur.v.push(b.v?.[i] ?? 0);
    cur.s.push(s);
  }
  return out;
}

// ── desfecho, atraso e coerência (puros) ──────────────────────────────────────────────────────────────────
/**
 * Desfecho da barra i de um dia { t (início, s), h, l, c, end (fim do pós, s) }. atr em US$ (ou null).
 * Devolve { r: {15,30,60,120,eod}, up, dn (MFE/MAE brutos em ATR até 120 min, positivos), tUp, tDn (min até
 * ±move ATR até o fim do dia), tPkUp, tPkDn (min até a máxima/mínima em 120 min) }.
 */
export function outcome(day, i, atr, cfg = CFG) {
  const px = day.c[i];
  const t0 = day.t[i] + 300;
  const last = day.t.length - 1;
  const idxAt = (target) => {
    let j = i;
    while (j < last && day.t[j + 1] + 300 <= target) j++;
    return j;
  };
  const r = {};
  for (const h of HZ) {
    if (h === "eod") r.eod = i < last ? day.c[last] / px - 1 : null;
    else r[h] = t0 + h * 60 <= day.end ? day.c[idxAt(t0 + h * 60)] / px - 1 : null;
  }
  const ok = Number.isFinite(atr) && atr > 0;
  let up = null;
  let dn = null;
  let tPkUp = null;
  let tPkDn = null;
  const j120 = idxAt(Math.min(t0 + 120 * 60, day.end));
  if (ok && j120 > i) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let k = i + 1; k <= j120; k++) {
      if (day.h[k] > hi) { hi = day.h[k]; tPkUp = (day.t[k] - day.t[i]) / 60; } // prettier-ignore
      if (day.l[k] < lo) { lo = day.l[k]; tPkDn = (day.t[k] - day.t[i]) / 60; } // prettier-ignore
    }
    up = (hi - px) / atr;
    dn = (px - lo) / atr;
  }
  let tUp = null;
  let tDn = null;
  if (ok) {
    for (let k = i + 1; k <= last && (tUp == null || tDn == null); k++) {
      if (tUp == null && day.h[k] >= px + cfg.move * atr) tUp = (day.t[k] - day.t[i]) / 60;
      if (tDn == null && day.l[k] <= px - cfg.move * atr) tDn = (day.t[k] - day.t[i]) / 60;
    }
  }
  return { r, up, dn, tUp, tDn, tPkUp, tPkDn };
}

/**
 * Variação do preço nos `min` minutos ANTES do fim da barra, em ATR (preço real, com pré/pós). all = série
 * contínua { t, c } (todas as datas); k = índice da barra. null sem barra de referência a até maxGapMin do alvo.
 */
export function moveBefore(all, k, min, atr, cfg = CFG) {
  if (!(atr > 0)) return null;
  const target = all.t[k] + 300 - min * 60;
  let j = k - 1;
  while (j >= 0 && all.t[j] + 300 > target) j--;
  if (j < 0 || target - (all.t[j] + 300) > cfg.maxGapMin * 60) return null;
  return (all.c[k] - all.c[j]) / atr;
}

/** Coerência agora (dir = +1 compra, −1 venda): { late, inco } a partir de pre15/pre30 (ATR). */
export function coherence(dir, pre15, pre30, cfg = CFG) {
  if (!dir || pre30 == null) return { late: null, inco: null };
  return {
    late: dir * pre30 >= cfg.late,
    inco: pre15 != null && dir * pre15 <= -cfg.inco && dir * pre30 <= -cfg.inco,
  };
}

// ── passeio barra a barra ─────────────────────────────────────────────────────────────────────────────────
const r2 = (x, d = 2) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const r5 = (x) => (Number.isFinite(x) ? Number(x.toFixed(5)) : null);

/** O que a tela mostraria na barra: leitura, estado, ✅, divergência e "O que fazer" com e sem trava. */
export function screenAt(read, frames, sm, win = null) {
  let st = null;
  if (read.ok) {
    if (sm?.st && read.bar != null && sm.lastBar != null && read.bar - sm.lastBar <= 600)
      st = sm.st;
    else st = candidateState(read)?.st ?? null;
  }
  const entry = !!rsiEntry(read)?.ok;
  const div = read.ok ? divSignal(read) : null;
  const live = read.ok ? liveMove(read.price, frames?.m5?.closed?.c, read.ctx?.atr ?? null) : null;
  const todo = screenTodo(read, st, entry, div, live);
  // decisão única da tela (11/12/2026, ifr-decide.js): faixa do IFR, tendência curta e nota coerente; sem pêndulo
  // (secundário, não reconstruído aqui) e como quem não tem o ativo
  const dec = decide({ read, sm: st ? { st } : null, entry, div, live, tr: win ? shortTrend(win) : null, band: frames ? rsiBand(frames) : null, mkt: null, held: false, warm60: !!frames?.m60?.warming }, todo); // prettier-ignore
  return { st, entry, div, todo, todo0: screenTodo(read, st, entry, div, null), dec }; // prettier-ignore
}

export const COLS = ["sym", "hm", "ses", "px", "todo", "tone", "todo0", "tone0", "chg", "st", "side", "mom", "reg", "exh", "exhSide", "corr", "comp", "entry", "divT", "divHot", "divMtf", "m5", "m15", "m60", "atr", "pre15", "pre30", "r15", "r30", "r60", "r120", "rEod", "up", "dn", "tUp", "tDn", "tPkUp", "tPkDn", "todoD", "toneD", "rank"]; // prettier-ignore
// todoD/toneD/rank (11/12/2026): decisão única da tela; registros antigos não têm (ficam vazios)

/** Anda um ativo pelas datas de `days`; grava registros e somas de referência só das datas em `want`. */
export function walk(sym, days, want) {
  const out = {};
  const allT = [];
  const allC = [];
  const base = [];
  for (const d of days) {
    base.push(allT.length);
    allT.push(...d.t);
    allC.push(...d.c);
  }
  const all = { t: allT, c: allC };
  let sm = null;
  let prev = null;
  for (let d = CFG.winDays - 1; d < days.length; d++) {
    const day = days[d];
    const lo = d - CFG.winDays + 1;
    const cat = { t: [], o: [], h: [], l: [], c: [], v: [], s: [], g: 0 };
    for (let k = lo; k <= d; k++)
      for (const key of ["t", "o", "h", "l", "c", "v", "s"]) cat[key].push(...days[k][key]);
    const off = base[d] - base[lo];
    const keep = want.has(day.date);
    const rec = keep ? (out[day.date] = { refs: {}, rows: [] }) : null;
    for (let i = 0; i < day.t.length; i++) {
      const n = off + i + 1;
      const win = { g: 0 };
      for (const key of ["t", "o", "h", "l", "c", "v", "s"]) win[key] = cat[key].slice(0, n);
      const ses = day.s[i];
      const nowS = day.t[i] + 300;
      const frames = rsiFramesOf(win, null, nowS, { regular: true, ext: ses !== "reg" });
      const read = frames ? rsiRead(frames) : { ok: false };
      if (read.ok && !read.stale) sm = stepState(sm, read, nowS * 1000).next;
      const sc = screenAt(read, frames, sm, win);
      const atr = read.ctx?.atr ?? null;
      const oc = keep ? outcome(day, i, atr) : null;
      if (keep) {
        for (const h of HZ) {
          const x = oc.r[h];
          if (x == null) continue;
          const a = (rec.refs[h] ??= [0, 0]);
          a[0] += x;
          a[1] += 1;
        }
      }
      const cur = { todo: sc.todo.label, todo0: sc.todo0.label, todoD: sc.dec.todo.label, entry: sc.entry, hot: !!sc.div?.hot, st: sc.st }; // prettier-ignore
      let chg = "";
      if (prev && read.ok) {
        if (cur.todo !== prev.todo) chg += "T";
        if (cur.todo0 !== prev.todo0) chg += "U";
        if (cur.todoD !== prev.todoD) chg += "D";
        if (cur.entry && !prev.entry) chg += "E";
        if (cur.hot && !prev.hot) chg += "H";
        if (cur.st && cur.st !== prev.st) chg += "S";
      }
      prev = cur;
      if (!keep || !chg) continue;
      const k = base[d] + i;
      const v = read.values ?? {};
      const hm = `${String(Math.floor((day.t[i] % 86400) / 3600)).padStart(2, "0")}:${String(Math.floor((day.t[i] % 3600) / 60)).padStart(2, "0")}`; // prettier-ignore
      const dv = sc.div;
      const divT = dv?.forming ? "" : (read.div?.type ?? (dv ? `fs${dv.dir > 0 ? "bull" : "bear"}` : "")); // prettier-ignore
      const row = {
        sym,
        hm,
        ses,
        px: r5(read.price),
        todo: sc.todo.label,
        tone: sc.todo.tone,
        todo0: sc.todo0.label,
        tone0: sc.todo0.tone,
        chg, // prettier-ignore
        st: sc.st,
        side: read.side ?? 0,
        mom: read.mom?.score ?? null,
        reg: read.reg?.score ?? null,
        exh: read.exh?.score ?? null, // prettier-ignore
        exhSide: read.exh?.side ?? 0,
        corr: read.corr?.score ?? null,
        comp: read.comp?.score ?? null,
        entry: sc.entry ? 1 : 0, // prettier-ignore
        divT,
        divHot: dv?.hot ? 1 : 0,
        divMtf: dv?.multiTf ? 1 : 0,
        m5: r2(v.m5?.v, 1),
        m15: r2(v.m15?.v, 1),
        m60: r2(v.m60?.v, 1), // prettier-ignore
        atr: r5(atr),
        pre15: r2(moveBefore(all, k, 15, atr)),
        pre30: r2(moveBefore(all, k, 30, atr)), // prettier-ignore
        r15: r5(oc.r[15]),
        r30: r5(oc.r[30]),
        r60: r5(oc.r[60]),
        r120: r5(oc.r[120]),
        rEod: r5(oc.r.eod), // prettier-ignore
        up: r2(oc.up),
        dn: r2(oc.dn),
        tUp: oc.tUp,
        tDn: oc.tDn,
        tPkUp: oc.tPkUp,
        tPkDn: oc.tPkDn, // prettier-ignore
        todoD: sc.dec.todo.label,
        toneD: sc.dec.todo.tone,
        rank: sc.dec.rank.score,
      };
      rec.rows.push(COLS.map((c) => row[c]));
    }
  }
  return out;
}

// ── resumo ────────────────────────────────────────────────────────────────────────────────────────────────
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
/** Teste t unilateral de mean(xs) > cost (aproximação normal). */
export function tTest(xs, cost = COST) {
  const n = xs.length;
  if (n < 5) return { n, mean: mean(xs), p: null };
  const m = mean(xs);
  const sd = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1));
  const t = sd > 0 ? (m - cost) / (sd / Math.sqrt(n)) : 0;
  return { n, mean: m, p: 0.5 * erfc(t / Math.SQRT2) };
}

const SM_DIR = { DETERIORACAO: -1, EXAUSTAO: -1, CORRECAO: -1, REVERSAO: -1, RECUPERACAO: 1, RETOMADA: 1, NORMALIZACAO: 1 }; // prettier-ignore
const TONE_DIR = { buy: 1, sell: -1 };
export const bandSigned = (x) => (x == null ? null : x <= -50 ? "≤ −50" : x < -25 ? "−50 a −25" : x < 25 ? "−25 a 25" : x < 50 ? "25 a 50" : "≥ 50"); // prettier-ignore
export const band100 = (x) => (x == null ? null : x < 30 ? "< 30" : x < 50 ? "30–50" : x < 70 ? "50–70" : "≥ 70"); // prettier-ignore
const signDir = (b) => (b === "≤ −50" || b === "−50 a −25" ? -1 : b === "25 a 50" || b === "≥ 50" ? 1 : 0); // prettier-ignore

/** Grupos de um registro: [[chave, direção (0 = informativo)], …]. */
export function groupsOf(x) {
  const g = [];
  const sd = x.side || 1;
  if (x.chg.includes("T")) g.push([`todo:${x.todo}`, TONE_DIR[x.tone] ?? 0]);
  if (x.chg.includes("U")) g.push([`todo0:${x.todo0}`, TONE_DIR[x.tone0] ?? 0]);
  if (x.chg.includes("D") && x.todoD) g.push([`todoD:${x.todoD}`, TONE_DIR[x.toneD] ?? 0]);
  if (x.chg.includes("T") && x.tone0 === "buy" && x.tone !== "buy") g.push(["trava:bloqueou", 1]);
  if (x.chg.includes("E")) g.push(["entry", 1]);
  if (x.chg.includes("H")) g.push(["hot", 1]);
  if (x.chg.includes("S") && x.st) g.push([`st:${x.st}`, (SM_DIR[x.st] ?? 0) * sd]);
  for (const [k, v] of [["mom", x.mom], ["reg", x.reg], ["comp", x.comp]]) { const b = bandSigned(v); if (b) g.push([`${k}:${b}`, signDir(b)]); } // prettier-ignore
  const be = band100(x.exh);
  if (be) g.push([`exh:${be}`, -(x.exhSide || sd)]);
  const bc = band100(x.corr);
  if (bc) g.push([`corr:${bc}`, -sd]);
  return g;
}

const HKEY = (h) => (h === "eod" ? "rEod" : `r${h}`);

/**
 * Instabilidade do "O que fazer" da tela (com trava): trocas por ativo por pregão (total e por sessão) e quanto
 * dura cada indicação (minutos até a troca seguinte do mesmo ativo no mesmo dia). Puro.
 */
export function flicker(journal) {
  const iC = journal.cols.indexOf("chg");
  const iH = journal.cols.indexOf("hm");
  const iS = journal.cols.indexOf("ses");
  let n = 0;
  let T = 0;
  const ses = { pre: 0, reg: 0, post: 0 };
  const durs = [];
  for (const D of Object.values(journal.days)) {
    n += D.syms.length;
    const by = {};
    for (const r of D.rows) {
      if (!String(r[iC]).includes("T")) continue;
      T++;
      if (r[iS] in ses) ses[r[iS]]++;
      (by[r[0]] ??= []).push(+r[iH].slice(0, 2) * 60 + +r[iH].slice(3));
    }
    for (const m of Object.values(by))
      for (let i = 1; i < m.length; i++) durs.push(m[i] - m[i - 1]);
  }
  if (!n) return null;
  durs.sort((a, b) => a - b);
  const per = (x) => x / n;
  return {
    perDay: per(T),
    bySes: { pre: per(ses.pre), reg: per(ses.reg), post: per(ses.post) },
    medMin: durs.length ? durs[durs.length >> 1] : null,
    short: durs.length ? durs.filter((d) => d <= 10).length / durs.length : null,
  };
}

/** Resumo do diário: por grupo × sessão × horizonte, atraso, coerência e aprovação. */
export function summarize(journal) {
  const dates = Object.keys(journal.days).sort();
  const split = dates[Math.floor((dates.length * 2) / 3)] ?? dates.at(-1);
  const refAcc = {};
  const recs = [];
  for (const date of dates) {
    const D = journal.days[date];
    for (const [sym, hz] of Object.entries(D.refs ?? {}))
      for (const [h, [s, n]] of Object.entries(hz)) {
        const a = ((refAcc[sym] ??= {})[h] ??= [0, 0]);
        a[0] += s;
        a[1] += n;
      }
    for (const row of D.rows) {
      const x = Object.fromEntries(journal.cols.map((c, i) => [c, row[i]]));
      x.date = date;
      x.ts = Date.parse(`${date}T${x.hm}:00Z`) / 1000;
      recs.push(x);
    }
  }
  const ref = (sym, h) => { const a = refAcc[sym]?.[h]; return a?.[1] ? a[0] / a[1] : 0; }; // prettier-ignore
  const cells = {};
  for (const x of recs)
    for (const [key, dir] of groupsOf(x))
      for (const s of ["all", x.ses]) ((cells[key] ??= { dir, s: {} }).s[s] ??= []).push(x);
  const groups = Object.keys(cells).sort();
  // nº de testes: células direcionais com n ≥ 30 (todo o período, antes da regra de sobreposição)
  let M = 0;
  for (const key of groups)
    if (cells[key].dir) for (const s of SESS) if ((cells[key].s[s]?.length ?? 0) >= 30) M += HZ.length; // prettier-ignore
  M = Math.max(1, M);
  const out = {};
  for (const key of groups) {
    const { dir } = cells[key];
    const d = dir || 1;
    out[key] = { dir, sessions: {} };
    for (const s of SESS) {
      const rs = (cells[key].s[s] ?? []).sort((a, b) => a.ts - b.ts);
      if (!rs.length) continue;
      const hz = {};
      for (const h of HZ) {
        const busy = {};
        const rows = [];
        for (const x of rs) {
          const r = x[HKEY(h)];
          if (r == null) continue;
          const k = `${x.sym}|${x.date}`;
          if (x.ts < (busy[k] ?? -1)) continue;
          busy[k] = h === "eod" ? Infinity : x.ts + 300 + h * 60;
          rows.push({ date: x.date, x: d * (r - ref(x.sym, h)), g: d * r, x0: x });
        }
        const part = (rr) => {
          const t = tTest(rr.map((r) => r.x));
          const pb = !dir || t.p == null ? null : Math.min(1, t.p * M);
          return { n: rr.length, excess: t.mean, hit: rr.length ? rr.filter((r) => r.g > 0).length / rr.length : null, p: dir ? t.p : null, pBonf: pb, pass: !!dir && rr.length >= 30 && t.mean > COST && pb != null && pb < 0.05 }; // prettier-ignore
        };
        const cut = (f) => { const rr = rows.filter((r) => f(r.x0)); return { n: rr.length, excess: mean(rr.map((r) => r.x)), hit: rr.length ? rr.filter((r) => r.g > 0).length / rr.length : null }; }; // prettier-ignore
        hz[h] = { all: part(rows), dev: part(rows.filter((r) => r.date < split)), val: part(rows.filter((r) => r.date >= split)) }; // prettier-ignore
        if (dir && (h === 30 || h === 60)) {
          hz[h].inco = cut((x) => coherence(dir, x.pre15, x.pre30).inco === true);
          hz[h].coh = cut((x) => coherence(dir, x.pre15, x.pre30).inco === false);
          hz[h].late = cut((x) => coherence(dir, x.pre15, x.pre30).late === true);
          hz[h].early = cut((x) => coherence(dir, x.pre15, x.pre30).late === false);
        }
      }
      const cell = { n: rs.length, hz };
      if (dir) {
        const tf = rs.map((x) => (dir > 0 ? x.tUp : x.tDn));
        const pk = rs.map((x) => (dir > 0 ? x.tPkUp : x.tPkDn)).filter((y) => y != null);
        const coh = rs.map((x) => coherence(dir, x.pre15, x.pre30)).filter((c) => c.inco != null); // prettier-ignore
        const withAtr = rs.filter((x) => x.atr != null);
        cell.delay = {
          reached: withAtr.length ? tf.filter((y) => y != null).length / withAtr.length : null,
          medMin: median(tf.filter((y) => y != null)),
          medPeak: median(pk),
          mfe: mean(rs.map((x) => (dir > 0 ? x.up : x.dn)).filter((y) => y != null)),
          mae: mean(rs.map((x) => (dir > 0 ? x.dn : x.up)).filter((y) => y != null)),
          late: coh.length ? coh.filter((c) => c.late).length / coh.length : null,
          inco: coh.length ? coh.filter((c) => c.inco).length / coh.length : null,
        };
      }
      cell.approved = !!dir && HZ.some((h) => hz[h].dev.pass && hz[h].val.pass);
      out[key].sessions[s] = cell;
    }
  }
  return { dates, split, records: recs.length, tests: M, groups: out, flicker: flicker(journal) };
}

// ── principal ─────────────────────────────────────────────────────────────────────────────────────────────
async function loadJournal() {
  try {
    const j = JSON.parse(await readFile(JOURNAL, "utf8"));
    if (j?.v === 1 && j.days) {
      // colunas novas só no FIM: registros antigos seguem válidos (campos novos vazios)
      if (j.cols.length < COLS.length && j.cols.every((c, i) => c === COLS[i])) j.cols = COLS;
      return j;
    }
  } catch {
    /* novo */
  }
  return { v: 1, cols: COLS, days: {} };
}

async function main() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const journal = await loadJournal();
  const first = !Object.keys(journal.days).length;
  const range = arg("--range") ?? (first ? "60d" : "10d");
  const now = nyClock(Date.now());
  const done = (date) => date < now.date || (date === now.date && now.min >= sessionInfo(date).postEnd + 5); // prettier-ignore
  const raw = {};
  for (let k = 0; k < SYMS.length; k += 5) {
    await Promise.all(
      SYMS.slice(k, k + 5).map(async (s) => {
        try { raw[s] = extSessions(await fetchBars(s, range)); } catch { /* sem dados */ } // prettier-ignore
      }),
    );
  }
  const got = SYMS.filter((s) => raw[s]?.length >= CFG.winDays);
  if (!got.length) throw new Error("sem dados do Yahoo");
  let added = 0;
  const t0 = Date.now();
  for (const s of got) {
    const days = raw[s].filter((d) => done(d.date) && d.s.filter((x) => x === "reg").length >= 60);
    const want = new Set(days.slice(CFG.winDays - 1).map((d) => d.date).filter((d) => !journal.days[d]?.syms?.includes(s))); // prettier-ignore
    if (!want.size) continue;
    const res = walk(s, days, want);
    for (const [date, r] of Object.entries(res)) {
      const D = (journal.days[date] ??= { syms: [], refs: {}, rows: [] });
      if (D.syms.includes(s)) continue;
      D.syms.push(s);
      D.refs[s] = r.refs;
      D.rows.push(...r.rows);
      added += r.rows.length;
    }
    console.log(`${s}: ${want.size} pregões (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  const all = Object.keys(journal.days).sort();
  const cutoff = new Date(Date.parse(`${all.at(-1)}T00:00:00Z`) - CFG.keepDays * 86400e3).toISOString().slice(0, 10); // prettier-ignore
  for (const d of all) if (d < cutoff) delete journal.days[d];
  journal.updated = new Date().toISOString();
  await writeFile(JOURNAL, JSON.stringify(journal));
  const sum = summarize(journal);
  const out = {
    ran_at: new Date().toISOString(),
    source: `Yahoo Finance v8/chart (interval=5m, includePrePost=true, range=${range} nesta rodada)`,
    period: [sum.dates[0], sum.dates.at(-1)],
    days: sum.dates.length,
    split: sum.split,
    assets: [...new Set(Object.values(journal.days).flatMap((d) => d.syms))].sort(),
    cost: COST,
    costModel: { notional: NOTIONAL, spread: SPREAD, slip: SLIP, broker: "btg" },
    cfg: CFG,
    records: sum.records,
    flicker: sum.flicker,
    tests: sum.tests,
    groups: sum.groups,
  };
  await writeFile(new URL("data/rsi-silent-study.json", ROOT), JSON.stringify(out, null, 1));
  await writeFile(new URL("docs/ESTUDO-IFR-SILENCIOSO.md", ROOT), doc(out));
  console.log(`ok: +${added} registros; ${sum.records} no diário, ${sum.dates.length} pregões, ${sum.tests} testes`); // prettier-ignore
}

// ── documento ─────────────────────────────────────────────────────────────────────────────────────────────
const pc = (x, d = 2) =>
  x == null ? "–" : `${(x * 100).toFixed(d).replace("-", "−").replace(".", ",")}%`;
const pv = (x) => (x == null ? "–" : x < 0.001 ? "<0,001" : x.toFixed(3).replace(".", ","));
const nm = (x, d = 0) => (x == null ? "–" : x.toFixed(d).replace("-", "−").replace(".", ","));
const SES_TXT = { all: "todas", pre: "pré", reg: "pregão", post: "pós" };
const ST_TXT = { NORMAL: "Normal", ATENCAO: "Atenção", DETERIORACAO: "Deterioração", EXAUSTAO: "Exaustão", CORRECAO: "Correção", REVERSAO: "Possível reversão", NORMALIZACAO: "Normalização", RECUPERACAO: "Recuperação", RETOMADA: "Retomada" }; // prettier-ignore
const KIND_TXT = { todo: "O que fazer (tela, com trava)", todo0: "O que fazer sem a trava", trava: "Trava do preço", entry: "Entrada ✅", hot: "Divergência hot", st: "Estado", mom: "Momento", reg: "Tendência", comp: "Composto", exh: "Exaustão", corr: "Correção" }; // prettier-ignore
const dirTxt = (k, dir) => (!dir ? "info" : k.startsWith("exh:") || k.startsWith("corr:") || k.startsWith("st:") ? "contra/a favor do lado" : dir > 0 ? "↑" : "↓"); // prettier-ignore
const label = (k) => {
  const [kind, ...rest] = k.split(":");
  const v = rest.join(":");
  return `${KIND_TXT[kind] ?? kind}: ${kind === "st" ? (ST_TXT[v] ?? v) : v === "bloqueou" ? "compra que a trava virou Aguardar" : v || "sim"}`; // prettier-ignore
};

function doc(o) {
  const G = o.groups;
  const keys = Object.keys(G);
  const L = [];
  const approved = keys.flatMap((k) => SESS.filter((s) => G[k].sessions[s]?.approved).map((s) => `${label(k)} (${SES_TXT[s]})`)); // prettier-ignore
  const buyK = keys.filter((k) => /^todo0?:/.test(k) && G[k].dir > 0);
  L.push("# Estudo silencioso do IFR inteligente (modo sombra)", "");
  L.push(`Gerado em ${o.ran_at.slice(0, 10)} por \`scripts/rsi-silent-study.mjs\` (resumo em \`data/rsi-silent-study.json\`, registros em \`data/rsi-silent-journal.json\`). Não muda tela, aviso nem regra.`, ""); // prettier-ignore
  L.push("## Conclusão", "");
  L.push(approved.length ? `- **Aprovados** (excesso acima do custo, p corrigido < 0,05 e n ≥ 30 no desenvolvimento E na validação): ${approved.join("; ")}. Ainda assim, poucos pregões: confirmar com pregões novos.` : "- **Nenhuma indicação passou** nos critérios registrados (excesso acima do custo e p corrigido < 0,05 no desenvolvimento E na validação). As indicações do IFR inteligente seguem como leitura, não como gatilho."); // prettier-ignore
  const sc = (k, s, h) => G[k]?.sessions[s]?.hz?.[h]?.all;
  const tb = sc("trava:bloqueou", "all", 30);
  if (tb?.n) L.push(`- **Trava do preço** (compra virando "Aguardar: preço caindo agora"): ${tb.n} compras bloqueadas; se tivesse comprado mesmo assim, excesso em 30 min ${pc(tb.excess, 3)} e em 60 min ${pc(sc("trava:bloqueou", "all", 60)?.excess, 3)} (negativo = a trava evitou perda).`); // prettier-ignore
  const allBuy = keys.filter((k) => /^todo0:/.test(k) && G[k].dir > 0);
  const incoN = allBuy.reduce((a, k) => a + (G[k].sessions.all?.hz?.[30]?.inco?.n ?? 0), 0);
  const cohN = allBuy.reduce((a, k) => a + (G[k].sessions.all?.hz?.[30]?.coh?.n ?? 0), 0);
  const w = (f) => { let s = 0, n = 0; for (const k of allBuy) { const c = G[k].sessions.all?.hz?.[30]?.[f]; if (c?.n && c.excess != null) { s += c.excess * c.n; n += c.n; } } return n ? s / n : null; }; // prettier-ignore
  L.push(`- **Comprar com o preço caindo** (sinais de compra sem a trava, todas as sessões, 30 min): incoerentes ${incoN} com excesso médio ${pc(w("inco"), 3)} × coerentes ${cohN} com ${pc(w("coh"), 3)}.`); // prettier-ignore
  const fl = o.flicker;
  if (fl) L.push(`- **Instabilidade**: o "O que fazer" troca ${nm(fl.perDay, 1)} vezes por ativo por pregão (pré ${nm(fl.bySes.pre, 1)}, pregão ${nm(fl.bySes.reg, 1)}, pós ${nm(fl.bySes.post, 1)}); cada indicação dura em mediana ${nm(fl.medMin)} min e ${pc(fl.short, 0)} duram 10 min ou menos.`); // prettier-ignore
  for (const k of ["entry", "todo0:Bom ponto de entrada", "todo0:Comprar: alta confirmada"]) {
    const d = G[k]?.sessions.all?.delay;
    if (d) L.push(`- **Atraso — ${label(k)}**: ${pc(d.late, 0)} chegam tarde (o preço já tinha subido ≥ 1 ATR nos 30 min antes); em 120 min a maior alta média é ${nm(d.mfe, 2)} ATR e a maior queda ${nm(d.mae, 2)} ATR.`); // prettier-ignore
  }
  L.push(`- Custo de ida e volta usado: ${pc(o.cost, 3)} (BTG, ordem de US$ 10.000; no pré/pós o spread real é maior).`, ""); // prettier-ignore
  L.push("## Dados e regras", "");
  L.push(`- Fonte: ${o.source}. Período ${o.period[0]} a ${o.period[1]} (${o.days} pregões completos, com pré e pós); validação de ${o.split} em diante.`); // prettier-ignore
  L.push(`- Ativos (${o.assets.length}): ${o.assets.join(", ")}. Registros (barras em que algo mudou na tela): ${o.records}. Testes (Bonferroni): ${o.tests}.`); // prettier-ignore
  L.push("- A tela é refeita barra a barra com o motor do app (rsiFramesOf com pré/pós fora do pregão, rsiRead, máquina de estados, ✅, divergência, screenTodo com e sem a trava do preço), sem olhar o futuro. Regras completas no cabeçalho do script, registradas antes de rodar.", ""); // prettier-ignore
  L.push("## Por variável (todas as sessões)", "");
  L.push("Excesso = retorno na direção da indicação menos o retorno médio de todas as barras do ativo (sorteio), antes do custo. Info = sem direção (Aguardar/Manter, faixa neutra): mostra só o que o preço fez depois (↑).", ""); // prettier-ignore
  L.push("| Indicação | Dir. | n | 15 min | 30 min | 60 min | 120 min | Até 20h | Acerto 60 min | p Bonf. 60 min (validação) | Veredito |", "|---|---|---|---|---|---|---|---|---|---|---|"); // prettier-ignore
  for (const k of keys) {
    const c = G[k].sessions.all;
    if (!c || c.n < 10) continue;
    const ex = HZ.map((h) => pc(c.hz[h].all.excess, 3));
    L.push(`| ${label(k)} | ${dirTxt(k, G[k].dir)} | ${c.n} | ${ex.join(" | ")} | ${pc(c.hz[60].all.hit, 0)} | ${pv(c.hz[60].val.pBonf)} | ${!G[k].dir ? "info" : c.approved ? "aprovado" : "reprovado"} |`); // prettier-ignore
  }
  L.push("", "## Por sessão (60 min, excesso e n)", "");
  L.push("| Indicação | Pré | Pregão | Pós |", "|---|---|---|---|");
  for (const k of keys) {
    if ((G[k].sessions.all?.n ?? 0) < 10) continue;
    const f = (s) => { const c = G[k].sessions[s]; const a = c?.hz?.[60]?.all; return a?.n ? `${pc(a.excess, 3)} (${a.n})${c.approved ? " ✔" : ""}` : "–"; }; // prettier-ignore
    L.push(`| ${label(k)} | ${f("pre")} | ${f("reg")} | ${f("post")} |`);
  }
  L.push("", "## Atraso", "");
  L.push("Minutos até o preço andar 0,5 ATR (de 5 min) a favor, mediana dos que chegaram; % que chegou até as 20h; minutos até o pico favorável em 120 min; MFE/MAE médios em 120 min (ATR); % tardio = já tinha andado ≥ 1 ATR a favor nos 30 min antes do sinal.", ""); // prettier-ignore
  L.push("| Indicação | Sessão | n | Chegou a 0,5 ATR | Mediana (min) | Pico (min) | MFE | MAE | Tardio |", "|---|---|---|---|---|---|---|---|---|"); // prettier-ignore
  for (const k of keys) {
    if (!G[k].dir || /^(mom|reg|comp|exh|corr):/.test(k)) continue;
    for (const s of SESS) {
      const c = G[k].sessions[s];
      if (!c?.delay || c.n < 10) continue;
      const d = c.delay;
      L.push(`| ${label(k)} | ${SES_TXT[s]} | ${c.n} | ${pc(d.reached, 0)} | ${nm(d.medMin)} | ${nm(d.medPeak)} | ${nm(d.mfe, 2)} | ${nm(d.mae, 2)} | ${pc(d.late, 0)} |`); // prettier-ignore
    }
  }
  L.push("", "## Incoerência: comprar com preço caindo", "");
  L.push("Incoerente = o preço andou ≥ 0,25 ATR contra a indicação nos 15 E nos 30 min antes dela (o caso NVDA: comprar \"alta confirmada\" com o preço caindo no pós). Excesso em 30 e 60 min.", ""); // prettier-ignore
  L.push("| Indicação | Sessão | % incoerentes | Incoerentes 30 min | Coerentes 30 min | Incoerentes 60 min | Coerentes 60 min |", "|---|---|---|---|---|---|---|"); // prettier-ignore
  for (const k of [
    ...buyK,
    ...keys.filter((k) => /^todo0?:/.test(k) && G[k].dir < 0),
    "entry",
    "hot",
  ]) {
    for (const s of SESS) {
      const c = G[k]?.sessions[s];
      if (!c?.delay || c.n < 10) continue;
      const f = (h, x) => { const a = c.hz[h][x]; return a?.n ? `${pc(a.excess, 3)} (${a.n}, acerto ${pc(a.hit, 0)})` : "–"; }; // prettier-ignore
      L.push(`| ${label(k)} | ${SES_TXT[s]} | ${pc(c.delay.inco, 0)} | ${f(30, "inco")} | ${f(30, "coh")} | ${f(60, "inco")} | ${f(60, "coh")} |`); // prettier-ignore
    }
  }
  L.push("", "## O que NÃO foi testado", "");
  L.push(
    "- IFR de 1 min (o Yahoo guarda só ~7 dias de 1 min): o Momento aqui não tem o complemento de 1 min do app.",
  );
  L.push("- Madrugada (20h–4h): sem barras de 5 min no Yahoo; a tela usa a última leitura do pós.");
  L.push(
    '- Preço ao vivo entre barras: a tela usa a cotação; aqui o "agora" é o fechamento de cada barra de 5 min (a trava compara com o fechamento de 3 barras atrás).',
  );
  L.push(
    "- Os avisos (push) e o cooldown de 30 min: o estudo olha a tela a cada barra, como se o app ficasse aberto o tempo todo.",
  );
  L.push("- Spread real do pré/pós (bem maior que o do pregão): o custo usado é o do pregão.");
  L.push("- Pregões encurtados com menos de 60 barras regulares e dias sem pregão ficam fora; registros do mesmo dia em vários ativos são correlacionados (o p subestima a incerteza).", ""); // prettier-ignore
  return L.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) main();
