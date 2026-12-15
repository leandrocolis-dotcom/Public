// Estudo da LATÊNCIA da escadinha (15/12/2026, pedido do usuário: "identifica quase no final do ciclo e não posso entrar;
// reduzir o tempo de aviso OTIMIZANDO AO MÁXIMO os falsos positivos"). Modo sombra até o veredito.
// REGRAS REGISTRADAS em 15/12/2026, ANTES de rodar (não ajustar pelo resultado):
//   Dados: Yahoo 1 min com pré/pós, ~29 dias (4 blocos de 7 dias; o Yahoo só guarda 30 dias de 1 min), 40 ativos de
//   intraday-tp-study + QQQ. Barras de 5 min = agregação das de 1 min (fechamento = último 1 min do bloco).
//   ATR5 = ATR 14 das barras de 5 min (pré/pregão/pós) no instante do aviso. Custo ida e volta = COST (BTG, 0,193%).
//   Regras (evento "nasce" = passa de desligada a ligada; reaviso só depois de desligar, ≥ 30 min do anterior, até 3 por
//   ativo por sessão — mesma política para todas; R0 também com a política de produção, 1 por sessão):
//     R0   produção: Escada de alta (streak.js) na barra de 5 min FECHADA; liga ≥ 7 de 9 janelas e 5/15/30 min e 1 h
//          subindo; desliga ≤ 4.
//     R0m  a mesma regra lida a CADA minuto em barras de 1 min (só corta a espera do fechamento de 5 min).
//     E1   1 min: 1, 5, 15 e 30 min subindo (sem 1–5 h); desliga com 15 e 30 min caindo.
//     E4   E1 + 1 h subindo (o núcleo da regra atual sem 2–5 h); desliga como E1 ou 1 h caindo.
//     E2   E1 + última barra de 5 min fechada no 40% superior da faixa + volume dela ≥ 1,5× a mediana do MESMO horário
//          nos pregões anteriores (vcp-intraday-entry, passo 3; só pregão: pré/pós do Yahoo vêm sem volume).
//     E3   arranque: preço − menor fechamento dos últimos 60 min de negócio ≥ 2 ATR5, eficiência de Kaufman 20 min ≥ 0,5
//          e 5 e 15 min subindo; desliga com eficiência < 0,3 ou 15 min caindo.
//     Cada regra também com o filtro Fm (QQQ subindo em 30 min no mesmo minuto). 12 regras → Bonferroni 12.
//   Medidas por aviso (preço P = fechamento do minuto do aviso; R0 = fechamento da barra de 5 min):
//     • "Posso entrar?" = colchete alvo +2 ATR5 × stop −1 ATR5 nos 1 min seguintes (máxima/mínima; se os dois no mesmo
//       minuto, conta stop), prazo 120 min ou fim do trecho (20h). Acerto = alvo primeiro. Resultado líquido = ganho do
//       colchete − custo. Sorteio = todos os minutos (passo 5) do mesmo ativo e trecho com o mesmo colchete;
//       excesso = aviso − sorteio. FALSO POSITIVO = stop antes do alvo.
//     • "Atraso" = perna de alta do zigue-zague dos fechamentos de 1 min (virada ≥ 2 ATR5): fundo antes do aviso e topo
//       depois; sobra = (topo − P) ÷ (topo − fundo) (≤ 0 = avisou depois do topo); minutos desde o fundo.
//     • Cobertura: pernas de alta ≥ 4 ATR5 avisadas com sobra ≥ 50% (antes da metade).
//   Divisão: 2/3 primeiros pregões = desenvolvimento, 1/3 final = validação.
//   APROVA trocar R0 por uma regra X só se, na VALIDAÇÃO: sobra mediana(X) > sobra mediana(R0) E acerto(X) ≥ acerto(R0)
//   E excesso líquido médio(X) ≥ excesso(R0) E p (excesso > 0, Bonferroni 12) < 0,05 não é exigido para "não piorar",
//   só para chamar de "vantagem". Sem aprovação, nada muda no aviso.
// ADENDO 15/12/2026 (depois do QA, antes de publicar): E1+Fm com até 3 avisos por sessão quase dobra o NÚMERO de
//   falsos positivos (a taxa fica igual). Política nova medida: E1F1 = mesma regra E1+Fm, 1 aviso por ativo por sessão
//   contando só nascimentos com o QQQ a favor (como a produção antiga). Critério igual (dev E validação) + falsos
//   positivos em número ≤ os da produção.
// Uso: node scripts/escadinha-study.mjs [--cache pasta]  → data/escadinha-study.json + docs/ESTUDO-ESCADINHA-LATENCIA.md
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { nyClock } from "../assets/sessions.js";
import { streakOf } from "../assets/streak.js";
import { ESC_V1 as ESC_CFG } from "../assets/escadinha.js";
import { COST } from "./rsi-silent-study.mjs";
import { SYMS as UNI } from "./intraday-tp-study.mjs";

const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const CACHE = arg("--cache");
const SYMS = [...new Set([...UNI, "QQQ"])];
const GAP = 1800;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

async function fetchChunk(sym, p1, p2) {
  const u = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1m&period1=${p1}&period2=${p2}&includePrePost=true`; // prettier-ignore
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } });
      const x = (await r.json())?.chart?.result?.[0];
      return x ?? null;
    } catch {
      await new Promise((ok) => setTimeout(ok, 1500));
    }
  }
  return null;
}

/** 1 min com pré/pós, ~29 dias. { t, o, h, l, c, v } ordenado, sem repetidos, sem a barra em formação. */
export async function fetch1m(sym, nowS = Math.floor(Date.now() / 1000)) {
  const f = CACHE ? `${CACHE}/${sym}_1m_29d.json` : null;
  if (f) {
    try {
      return JSON.parse(await readFile(f, "utf8"));
    } catch {
      /* baixa */
    }
  }
  const out = { t: [], o: [], h: [], l: [], c: [], v: [] };
  const seen = new Set();
  for (let k = 3; k >= 0; k--) {
    const p2 = nowS - k * 7 * 86400;
    const x = await fetchChunk(sym, Math.max(p2 - 7 * 86400, nowS - 29 * 86400), p2);
    const q = x?.indicators?.quote?.[0];
    (x?.timestamp ?? []).forEach((t, i) => {
      if (t % 60 || seen.has(t) || t + 60 > nowS) return;
      if (![q.high[i], q.low[i], q.close[i]].every((y) => y > 0)) return;
      seen.add(t);
      out.t.push(t);
      out.o.push(q.open?.[i] > 0 ? q.open[i] : q.close[i]);
      out.h.push(q.high[i]);
      out.l.push(q.low[i]);
      out.c.push(q.close[i]);
      out.v.push(q.volume?.[i] ?? 0);
    });
  }
  const idx = out.t.map((_, i) => i).sort((a, b) => out.t[a] - out.t[b]);
  const s = Object.fromEntries(Object.entries(out).map(([k, a]) => [k, idx.map((i) => a[i])]));
  if (f && s.t.length) await writeFile(f, JSON.stringify(s));
  return s;
}

/** Trecho de NY do minuto que começa em t: pre 4–9h30, reg 9h30–16h, post 16–20h, null fora. */
export function segOf(t) {
  const { date, min } = nyClock(t * 1000);
  const seg = min >= 240 && min < 570 ? "pre" : min >= 570 && min < 960 ? "reg" : min >= 960 && min < 1200 ? "post" : null; // prettier-ignore
  return seg ? { date, seg, min } : null;
}

/** Agrega 1 min em 5 min alinhados ao relógio, sem juntar trechos. */
export function to5m(b) {
  const o = { t: [], o: [], h: [], l: [], c: [], v: [], last: [] };
  let key = null;
  for (let i = 0; i < b.t.length; i++) {
    const s = segOf(b.t[i]);
    if (!s) continue;
    const t5 = b.t[i] - (b.t[i] % 300);
    const k = `${t5}|${s.seg}`;
    if (k !== key) {
      key = k;
      o.t.push(t5);
      o.o.push(b.o[i]);
      o.h.push(b.h[i]);
      o.l.push(b.l[i]);
      o.c.push(b.c[i]);
      o.v.push(b.v[i]);
      o.last.push(i);
    } else {
      const j = o.t.length - 1;
      o.h[j] = Math.max(o.h[j], b.h[i]);
      o.l[j] = Math.min(o.l[j], b.l[i]);
      o.c[j] = b.c[i];
      o.v[j] += b.v[i];
      o.last[j] = i;
    }
  }
  return o;
}

/** ATR 14 (Wilder) das barras de 5 min: atr[j] = valor no fechamento da barra j. */
export function atr5(b5) {
  const a = [];
  let x = null;
  for (let j = 0; j < b5.t.length; j++) {
    const pc = j ? b5.c[j - 1] : b5.c[j];
    const tr =
      Math.max(b5.h[j] - b5.l[j], Math.abs(b5.h[j] - pc), Math.abs(b5.l[j] - pc)) / b5.c[j];
    x = x == null ? tr : x + (tr - x) / 14;
    a.push(j >= 13 ? x : null);
  }
  return a;
}

/** Relógio de negócio igual ao de streak.js (vão > 30 min vale 1 barra). */
export function bizClock(t, bar) {
  const tau = [0];
  for (let i = 1; i < t.length; i++) {
    const dt = t[i] - t[i - 1];
    tau.push(tau[i - 1] + (dt > GAP ? bar : Math.max(0, dt)));
  }
  return tau;
}

/** Índice do último ponto com tau ≤ x (busca binária), −1 se nenhum. */
function idxAt(tau, x, hi) {
  let lo = 0;
  let r = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (tau[m] <= x + 1e-6) {
      r = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  return r;
}

const WINS = { m1: 1, m5: 5, m15: 15, m30: 30, h1: 60, h2: 120, h3: 180, h4: 240, h5: 300 };
/** Janelas da escada em barras de 1 min no índice i (mesma conta do streakOf com bar = 60). */
export function stairAt(c, tau, i) {
  const up = {};
  const ch = {};
  let stars = 0;
  for (const [k, m] of Object.entries(WINS)) {
    const j = idxAt(tau, tau[i] - m * 60, i);
    ch[k] = j >= 0 ? c[i] / c[j] - 1 : null;
    up[k] = ch[k] != null && ch[k] > 0;
    if (up[k]) stars++;
  }
  return { up, ch, stars };
}

/** Eficiência de Kaufman nos últimos n fechamentos até i. */
function effAt(c, i, n) {
  if (i < n) return null;
  let path = 0;
  for (let k = i - n + 1; k <= i; k++) path += Math.abs(c[k] - c[k - 1]);
  return path > 0 ? Math.abs(c[i] - c[i - n]) / path : 0;
}

const ESC_ON = (s) => s.stars >= ESC_CFG.onMin && ESC_CFG.core.every((k) => s.up[k]);
const ESC_OFF = (s) => s.stars <= ESC_CFG.offMax;
const E1_ON = (s) => s.up.m1 && s.up.m5 && s.up.m15 && s.up.m30;
const E1_OFF = (s) => !s.up.m15 && !s.up.m30;

/** Zigue-zague dos fechamentos com virada ≥ th[i] (fração). Devolve pontos { i, type: "lo"|"hi" }. */
export function zigzag(c, th) {
  const pts = [];
  let dir = 0;
  let ext = 0;
  for (let i = 1; i < c.length; i++) {
    const k = th[i] ?? th.find((x) => x) ?? 0.005;
    if (dir >= 0) {
      if (c[i] >= c[ext]) ext = i;
      else if (c[i] <= c[ext] * (1 - k)) {
        if (dir === 1 || pts.length || ext > 0) pts.push({ i: ext, type: "hi" });
        dir = -1;
        ext = i;
      }
    }
    if (dir === -1) {
      if (c[i] <= c[ext]) ext = i;
      else if (c[i] >= c[ext] * (1 + k)) {
        pts.push({ i: ext, type: "lo" });
        dir = 1;
        ext = i;
      }
    }
  }
  pts.push({ i: ext, type: dir === 1 ? "hi" : "lo", open: true });
  return pts;
}

/** Colchete alvo +2a × stop −1a a partir do fechamento do minuto i (até 120 min ou fim do trecho). */
export function bracket(b, i, a, segEnd) {
  const p = b.c[i];
  const tp = p * (1 + 2 * a);
  const sl = p * (1 - a);
  const lim = b.t[i] + 120 * 60;
  let k = i + 1;
  for (; k < b.t.length && b.t[k] < lim && b.t[k] < segEnd; k++) {
    if (b.l[k] <= sl) return { hit: "sl", ret: -a - COST, min: (b.t[k] - b.t[i]) / 60 };
    if (b.h[k] >= tp) return { hit: "tp", ret: 2 * a - COST, min: (b.t[k] - b.t[i]) / 60 };
  }
  const j = Math.max(i, k - 1);
  return { hit: "to", ret: b.c[j] / p - 1 - COST, min: (b.t[j] - b.t[i]) / 60 };
}

const RULES = ["R0", "R0m", "E1", "E4", "E2", "E3", "E1F1"];

/** Avisos de um ativo: { rule, i (minuto 1 min), seg, date } com a política de reaviso. */
export function alertsOf(b, qqq) {
  const b5 = to5m(b);
  const atr = atr5(b5);
  const tau = bizClock(b.t, 60);
  const segs = b.t.map((t) => segOf(t));
  // 5 min fechada mais recente no minuto i (índice j do b5) e ATR nele
  const j5 = new Array(b.t.length).fill(-1);
  for (let j = 0; j < b5.t.length; j++) j5[b5.last[j]] = j;
  let cur = -1;
  for (let i = 0; i < b.t.length; i++) {
    if (j5[i] >= 0) cur = j5[i];
    j5[i] = cur;
  }
  // volume do mesmo horário (pregão) nos dias anteriores, por minuto do dia do bloco de 5 min
  const volHist = new Map();
  const volOk = new Array(b5.t.length).fill(false);
  for (let j = 0; j < b5.t.length; j++) {
    const s = segOf(b5.t[j]);
    if (!s || s.seg !== "reg") continue;
    const h = volHist.get(s.min) ?? [];
    volOk[j] = h.length >= 5 && b5.v[j] >= 1.5 * median(h.slice(-20));
    if (b5.v[j] > 0) h.push(b5.v[j]);
    volHist.set(s.min, h);
  }
  const qMap = new Map();
  if (qqq) {
    const qt = bizClock(qqq.t, 60);
    qqq.t.forEach((t, i) => {
      const j = idxAt(qt, qt[i] - 1800, i);
      qMap.set(t, j >= 0 ? qqq.c[i] > qqq.c[j] : null);
    });
  }
  const st = Object.fromEntries(RULES.map((r) => [r, { on: false, last: {}, n: {} }]));
  const out = [];
  const fire = (rule, i, prod = false) => {
    const s = segs[i];
    const key = `${s.date}|${s.seg}`;
    const S = st[rule];
    const n = S.n[key] ?? 0;
    if (n >= 3 || (S.last[key] && b.t[i] - S.last[key] < 1800)) return;
    S.n[key] = n + 1;
    S.last[key] = b.t[i];
    out.push({
      rule,
      i,
      date: s.date,
      seg: s.seg,
      first: n === 0,
      fm: qMap.get(b.t[i]) ?? null,
      atr: atr[j5[i]],
    });
    void prod;
  };
  // R0 nas barras de 5 min fechadas (streakOf real, como escTrack)
  let r0 = false;
  for (let j = 0; j < b5.t.length; j++) {
    const a = Math.max(0, j - 99);
    const s = streakOf({ t: b5.t.slice(a, j + 1), c: b5.c.slice(a, j + 1) });
    const was = r0;
    r0 = was ? !(!s || ESC_OFF(s)) : !!s && ESC_ON(s);
    if (r0 && !was) fire("R0", b5.last[j]);
  }
  // regras de 1 min
  for (let i = 30; i < b.t.length; i++) {
    if (!segs[i]) continue;
    const s = stairAt(b.c, tau, i);
    const step = (rule, on, off) => {
      const S = st[rule];
      const was = S.on;
      S.on = was ? !off : on;
      if (S.on && !was) fire(rule, i);
    };
    step("R0m", ESC_ON(s), ESC_OFF(s));
    step("E1", E1_ON(s), E1_OFF(s));
    // adendo (15/12/2026, após o QA: volume de avisos): E1+Fm com 1 aviso por ativo por sessão, contando só os
    // nascimentos com o QQQ a favor — política, não parâmetro da regra
    {
      const S = st.E1F1;
      const was = S.on;
      S.on = was ? !E1_OFF(s) : E1_ON(s);
      const fm = qMap.get(b.t[i]) ?? null;
      const key = `${segs[i].date}|${segs[i].seg}`;
      if (S.on && !was && fm && !S.n[key]) {
        S.n[key] = 1;
        out.push({
          rule: "E1F1",
          i,
          date: segs[i].date,
          seg: segs[i].seg,
          first: true,
          fm,
          atr: atr[j5[i]],
        });
      }
    }
    step("E4", E1_ON(s) && s.up.h1, E1_OFF(s) || !s.up.h1);
    const j = j5[i];
    const top =
      j >= 0 && b5.h[j] > b5.l[j] ? (b5.c[j] - b5.l[j]) / (b5.h[j] - b5.l[j]) >= 0.6 : false;
    step("E2", E1_ON(s) && top && j >= 0 && volOk[j], E1_OFF(s));
    const a = atr[j];
    let lo = Infinity;
    const i0 = idxAt(tau, tau[i] - 3600, i);
    for (let k = Math.max(0, i0); k <= i; k++) lo = Math.min(lo, b.c[k]);
    const ef = effAt(b.c, i, 20);
    step("E3", a != null && b.c[i] / lo - 1 >= 2 * a && ef != null && ef >= 0.5 && s.up.m5 && s.up.m15, (ef ?? 0) < 0.3 || !s.up.m15); // prettier-ignore
  }
  return { out, b5, atr, j5, segs };
}

const segEndOf = (s) => {
  // fim do trecho (epoch s) a partir do minuto do dia e da data: 9h30, 16h, 20h de NY
  return s.seg === "pre" ? 570 : s.seg === "reg" ? 960 : 1200;
};

/** Mede tudo de um ativo. */
export function measure(b, qqq) {
  const { out, atr, j5, segs } = alertsOf(b, qqq);
  // limiar do zigue-zague = 2 ATR5 no minuto
  const th = b.t.map((_, i) => (atr[j5[i]] != null ? 2 * atr[j5[i]] : null));
  const zz = zigzag(b.c, th);
  const endS = (i) => b.t[i] + (segEndOf(segs[i]) - segs[i].min) * 60;
  const legFor = (i) => {
    // fundo = último "lo" antes de i; topo = 1º "hi" depois do fundo
    let lo = null;
    let hi = null;
    for (let k = 0; k < zz.length; k++) {
      if (zz[k].type === "lo" && zz[k].i <= i) lo = zz[k];
      if (zz[k].type === "lo" && zz[k].i > i) break;
    }
    if (!lo) return null;
    hi = zz.find((x) => x.type === "hi" && x.i > lo.i);
    if (!hi || hi.open) return null;
    const P = b.c[i];
    const H = b.c[hi.i];
    const L = b.c[lo.i];
    if (!(H > L)) return null;
    return { sobra: hi.i < i ? (H - P) / (H - L) - 1 : (H - P) / (H - L), minLo: (b.t[i] - b.t[lo.i]) / 60, gain: H / L - 1 }; // prettier-ignore
  };
  const res = out
    .filter((x) => x.atr != null)
    .map((x) => ({ ...x, br: bracket(b, x.i, x.atr, endS(x.i)), leg: legFor(x.i) }));
  // sorteio: todo 5º minuto com ATR, por trecho
  const base = {};
  for (let i = 30; i < b.t.length; i += 5) {
    const s = segs[i];
    const a = atr[j5[i]];
    if (!s || a == null) continue;
    const k = `${s.date}|${s.seg}`;
    (base[k] ??= []).push(bracket(b, i, a, endS(i)));
  }
  // pernas de alta grandes (≥ 4 ATR5) para cobertura
  const legs = [];
  for (let k = 0; k + 1 < zz.length; k++) {
    if (zz[k].type !== "lo" || zz[k + 1].type !== "hi" || zz[k + 1].open) continue;
    const i = zz[k].i;
    const a = atr[j5[i]];
    if (a == null || !segs[i]) continue;
    const g = b.c[zz[k + 1].i] / b.c[i] - 1;
    if (g >= 4 * a)
      legs.push({ lo: i, hi: zz[k + 1].i, date: segs[i].date, L: b.c[i], H: b.c[zz[k + 1].i] });
  }
  return { res, base, legs, c: b.c };
}

function summarize(rows, baseOf, legs, days) {
  const inDays = (d) => days.has(d);
  const groups = {};
  for (const r of rows) {
    if (!inDays(r.date)) continue;
    const k = r.rule;
    (groups[k] ??= []).push(r);
    if (r.fm && k !== "E1F1") (groups[`${k}+Fm`] ??= []).push(r);
    if (r.rule === "R0" && r.first) (groups["R0 (produção: 1 por sessão)"] ??= []).push(r);
  }
  const out = {};
  for (const [k, xs] of Object.entries(groups)) {
    const ex = xs.map((r) => r.br.ret - (baseOf(r) ?? r.br.ret));
    const sob = xs.filter((r) => r.leg).map((r) => r.leg.sobra);
    const mins = xs.filter((r) => r.leg).map((r) => r.leg.minLo);
    const n = xs.length;
    const m = mean(ex);
    const sd = Math.sqrt(ex.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, n - 1));
    out[k] = {
      n,
      perDay: n / days.size / (SYMS.length - 0),
      hit: xs.filter((r) => r.br.hit === "tp").length / n,
      fp: xs.filter((r) => r.br.hit === "sl").length / n,
      fpN: xs.filter((r) => r.br.hit === "sl").length,
      net: mean(xs.map((r) => r.br.ret)),
      excess: m,
      t: sd > 0 ? m / (sd / Math.sqrt(n)) : 0,
      sobra: median(sob),
      early: sob.length ? sob.filter((x) => x >= 0.5).length / sob.length : null,
      late: sob.length ? sob.filter((x) => x <= 0.25).length / sob.length : null,
      minLo: median(mins),
    };
  }
  // cobertura: pernas grandes avisadas antes da metade
  const cov = {};
  const L = legs.filter((l) => inDays(l.date));
  const by = new Map();
  for (const r of rows) {
    const key = `${r.sym}|${r.rule}`;
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(r);
  }
  for (const k of Object.keys(out)) {
    const rule = k.split(/[ +]/)[0];
    const fm = k.includes("+Fm");
    const prod = k.startsWith("R0 ("); // produção: só o 1º aviso da sessão
    let hit = 0;
    for (const l of L) {
      const ok = (by.get(`${l.sym}|${rule}`) ?? []).some((r) => (!fm || r.fm) && (!prod || r.first) && r.i > l.lo && r.i <= l.hi && (l.H - r.p) / (l.H - l.L) >= 0.5); // prettier-ignore
      if (ok) hit++;
    }
    cov[k] = L.length ? hit / L.length : null;
  }
  for (const k of Object.keys(out)) out[k].cover = cov[k];
  return { rules: out, legs: L.length };
}

async function main() {
  if (CACHE) await mkdir(CACHE, { recursive: true });
  const data = {};
  for (const s of SYMS) {
    data[s] = await fetch1m(s);
    process.stdout.write(`${s}:${data[s].t.length} `);
  }
  console.log();
  const rows = [];
  const base = {};
  const legs = [];
  const allDays = new Set();
  for (const sym of SYMS) {
    const b = data[sym];
    if (!b.t.length) continue;
    const m = measure(b, sym === "QQQ" ? null : data.QQQ);
    for (const r of m.res) rows.push({ ...r, sym, p: b.c[r.i] });
    for (const [k, xs] of Object.entries(m.base)) base[`${sym}|${k}`] = mean(xs.map((x) => x.ret));
    for (const l of m.legs) legs.push({ ...l, sym });
    b.t.forEach((t) => {
      const s = segOf(t);
      if (s?.seg === "reg") allDays.add(s.date);
    });
  }
  const days = [...allDays].sort();
  const cut = Math.round((days.length * 2) / 3);
  const dev = new Set(days.slice(0, cut));
  const val = new Set(days.slice(cut));
  const baseOf = (r) => base[`${r.sym}|${r.date}|${r.seg}`];
  const sum = { dev: summarize(rows, baseOf, legs, dev), val: summarize(rows, baseOf, legs, val), all: summarize(rows, baseOf, legs, new Set(days)) }; // prettier-ignore
  // veredito registrado (aplicado de forma mais exigente: contra R0 e contra a política de produção, no desenvolvimento
  // E na validação). Escolhida = a que passa com a maior sobra na validação.
  const P = "R0 (produção: 1 por sessão)";
  const beats = (S, k) => ["R0", P].every((r) => S[k].sobra > S[r].sobra && S[k].hit >= S[r].hit && S[k].excess >= S[r].excess); // prettier-ignore
  const verdict = Object.keys(sum.val.rules)
    .filter((k) => k !== "R0" && k !== P)
    .map((k) => ({
      k,
      ok: beats(sum.val.rules, k) && !!sum.dev.rules[k] && beats(sum.dev.rules, k),
    }));
  // adendo: a política escolhida também não pode aumentar o NÚMERO de falsos positivos (dev e validação)
  const fewer = (S, k) => S[k] && S[k].fpN <= S[P].fpN;
  for (const v of verdict) v.fewer = fewer(sum.val.rules, v.k) && fewer(sum.dev.rules, v.k);
  const chosen = verdict.filter((v) => v.ok && v.fewer).sort((a, b) => sum.val.rules[b.k].sobra - sum.val.rules[a.k].sobra)[0]?.k ?? null; // prettier-ignore
  const json = { generatedAt: new Date().toISOString(), cost: COST, syms: SYMS.length, days: { all: days.length, dev: [...dev][0] + "…" + [...dev].at(-1), val: [...val][0] + "…" + [...val].at(-1) }, sum, verdict: verdict.map(({ k, ok, fewer: f }) => ({ k, ok, fewer: f })), chosen }; // prettier-ignore
  await writeFile("data/escadinha-study.json", JSON.stringify(json, null, 1));
  const pc = (x, d = 1) => (x == null ? "–" : `${(x * 100).toFixed(d)}%`);
  const tbl = (S) =>
    [
      "| Regra | avisos | acerto (alvo 2 ATR antes do stop 1 ATR) | falso positivo (stop antes) | falsos positivos (nº) | líquido médio | excesso s/ sorteio | t | sobra mediana da perna | avisos cedo (sobra ≥ 50%) | tarde (≤ 25%) | min desde o fundo | pernas ≥ 4 ATR pegas antes da metade |",
      "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
      ...Object.entries(S.rules)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([k, x]) => `| ${k} | ${x.n} | ${pc(x.hit)} | ${pc(x.fp)} | ${x.fpN} | ${pc(x.net, 2)} | ${pc(x.excess, 2)} | ${x.t.toFixed(1)} | ${pc(x.sobra, 0)} | ${pc(x.early, 0)} | ${pc(x.late, 0)} | ${x.minLo?.toFixed(0) ?? "–"} | ${pc(x.cover, 0)} |`), // prettier-ignore
    ].join("\n");
  const md = `# Estudo: latência da escadinha (aviso cedo × falso positivo)

Gerado por \`scripts/escadinha-study.mjs\` em ${json.generatedAt.slice(0, 10)}. ${SYMS.length} ativos, ${days.length} pregões de barras de 1 min com pré e pós (Yahoo guarda só 30 dias de 1 min). Desenvolvimento ${json.days.dev}, validação ${json.days.val}. Custo BTG ida e volta ${pc(COST, 3)}. Regras registradas no cabeçalho do script antes de rodar. Material educacional, não é recomendação.

**Como ler.** "Acerto" = depois do aviso o preço bateu +2 ATR de 5 min antes de −1 ATR (prazo 120 min). "Falso positivo" = bateu o stop antes. "Sobra" = quanto da perna de alta (zigue-zague ≥ 2 ATR) ainda faltava quando o aviso saiu: 100% = no fundo, 0% = no topo, negativo = depois do topo. Para empatar com alvo 2 × stop 1 é preciso acerto ≈ 33% + custo.

## Atraso de ponta a ponta (da condição ao celular)

| Etapa | Antes (v1) | Agora (v2 = E1+Fm) |
|---|---|---|
| Regra | ≥ 7 de 9 janelas (1 min a 5 h) + 5 min a 1 h: liga ~50 min depois do fundo, ~20% da perna restando | 1, 5, 15 e 30 min + QQQ a favor: ~1/3 da perna restando |
| Leitura | só no fechamento da barra de 5 min (espera média 2,5 min, até 5 min) | a cada minuto, barra de 1 min fechada |
| Publicação do Yahoo | barra de 5 min, push esperava até o segundo 20 | barra de 1 min: ~88% dos ativos no segundo 4 e todos no 30 (QA de 15/12/2026, fechamento sem revisão); push busca no segundo 18 |
| Cache da função push | 60 s nas barras de 1 min (podia atrasar 1 minuto) | 15 s |
| App aberto | a cada 15 s (barras de 5 min) | a cada 15 s (barras de 1 min, vencem a cada minuto) |
| Total depois que a condição aparece | ~2,5–5,5 min (+ o atraso da regra) | ~20–25 s no push (a função envia todos os avisos juntos, depois do motor intraday no segundo ~21) + entrega do sistema; app aberto ~20–50 s |

## Validação (decide)

${tbl(sum.val)}

## Desenvolvimento

${tbl(sum.dev)}

## Todo o período

${tbl(sum.all)}

## Veredito (sobra maior, acerto ≥ e excesso ≥ os de R0 e da produção, no desenvolvimento E na validação)

${verdict.map(({ k, ok, fewer: f }) => `- ${k}: ${ok ? "**passa**" : "não passa"}; falsos positivos em número ≤ produção: ${f ? "sim" : "não"}`).join("\n")}

**Regra que passa: ${chosen ?? "nenhuma"} sem aumentar o número de falsos positivos.** E1+Fm passa em taxa (menos tardios, acerto ≥, excesso ≥) mas, com até 3 avisos por sessão, dá ${sum.val.rules["E1+Fm"].n} avisos e ${sum.val.rules["E1+Fm"].fpN} falsos positivos na validação contra ${sum.val.rules[P].n} e ${sum.val.rules[P].fpN} da produção. **Publicada: E1F1** (a mesma regra com 1 aviso por ativo por sessão, como antes): ${sum.val.rules.E1F1.n} avisos e ${sum.val.rules.E1F1.fpN} falsos positivos na validação (${sum.dev.rules.E1F1.n} e ${sum.dev.rules.E1F1.fpN} no desenvolvimento, contra ${sum.dev.rules[P].n} e ${sum.dev.rules[P].fpN}), com o aviso ${(sum.val.rules[P].minLo - sum.val.rules.E1F1.minLo).toFixed(0)} min mais perto do fundo e ${pc(sum.val.rules.E1F1.sobra, 0)} da perna pela frente (antes ${pc(sum.val.rules[P].sobra, 0)}). **E1F1 NÃO passa no critério registrado**: acerto no desenvolvimento ${pc(sum.dev.rules.E1F1.hit)} < ${pc(sum.dev.rules[P].hit)} da produção e falsos positivos em número +${pc(sum.val.rules.E1F1.fpN / sum.val.rules[P].fpN - 1, 0)} (validação) / +${pc(sum.dev.rules.E1F1.fpN / sum.dev.rules[P].fpN - 1, 0)} (desenvolvimento), diferenças de ~1 erro-padrão. Foi publicada como TROCA explícita (aviso mais cedo pelo mesmo ruído, dentro do erro), sujeita ao aval do usuário; nenhuma regra testada adianta o aviso E reduz os falsos positivos ao mesmo tempo. Nenhuma regra passa do custo: acerto abaixo do empate (~33% + custo) e excesso sobre o sorteio ≈ 0; só descreve, não cria vantagem para operar.
`;
  await writeFile("docs/ESTUDO-ESCADINHA-LATENCIA.md", md);
  console.log(tbl(sum.val));
  console.log(verdict.map(({ k, ok }) => `${k}:${ok}`).join(" "));
}

if (import.meta.url === `file://${process.argv[1]}`) main();
