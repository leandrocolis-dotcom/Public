// Análise em múltiplos tempos (MTFA) para day trade (14/12/2026, pedido do usuário). Puro: recebe as velas
// de assets/candle-read.js (buildFrames) e as leituras (readFrame) e devolve diagnóstico, score direcional,
// alinhamento, cenário, VWAP, ATR, RVOL, IFR por faixa, mapa de níveis, cenários condicionais, qualidade do setup,
// simulador de risco, contexto do subjacente dos alavancados, eventos de alerta e métricas de backtest.
// Teste: tests/mtfa.test.js.
//
// Regras REGISTRADAS em 14/12/2026 (hipóteses para backtest, modo sombra; não reajustar pelo resultado):
// - hierarquia 60 → 30 → 5 → 1 min; classe de cada tempo = controle da leitura das velas (readFrame.ctl):
//   compradores +1, leve compra +0,5, equilíbrio 0, leve venda −0,5, vendedores −1; só velas FECHADAS;
// - score = S60×25 + S30×30 + S5×35 + S1×10 (−100..+100); faixas ±20 e ±60; mede DIREÇÃO, não chance de acerto;
// - alinhamento = |score| ÷ Σ|contribuições| × 100; sem contribuição = "sem direção";
// - VWAP = Σ(típico × volume) ÷ Σvolume das velas de 5 min de HOJE (regular só do pregão; estendida pré+pregão+pós);
// - ATR 14 de Wilder das velas de 5 min fechadas; RVOL acumulado = volume de hoje até este minuto ÷ média dos
//   pregões anteriores até o mesmo minuto (mesma sessão; N/D com < 2 dias);
// - níveis: suporte/resistência de pivô de cada tempo (candle-read levels) + VWAP, máx/mín do pré e do pregão,
//   abertura, fechamento anterior e faixa de abertura 5/15 min; níveis a menos de 0,15 ATR viram um grupo;
// - qualidade do setup 0–100 por lado: alinhamento 20, estrutura 20, VWAP 15, volume 15, momentum 10,
//   risco/retorno 15, volatilidade 5; dado ausente = 0 pontos e "indeterminada" se faltar ATR ou níveis.
// Nada aqui envia ordem; cenários são condicionais ("se… então…"), não recomendação.
import { levels as frameLevels } from "./candle-read.js";
import { divergences, DIV_LABEL } from "./rsi-divergence.js";
import { failureSwings } from "./rsi-failure.js";
import { rsi } from "./ta.js";

export const ORDER = ["m60", "m30", "m5", "m1"];
export const ROLE = {
  m60: "Contexto estrutural",
  m30: "Viés direcional",
  m5: "Setup operacional",
  m1: "Gatilho de execução",
};
export const MTFA_CFG = Object.freeze({
  w: { m60: 25, m30: 30, m5: 35, m1: 10 },
  strong: 60,
  mild: 20,
  rsi: [70, 60, 55, 45, 40, 30], // faixas do IFR (limites de cima para baixo)
  rvol: [0.7, 1.2, 1.5, 2], // baixo | normal | elevado | forte | excepcional
  group: 0.15, // ATR para juntar níveis
  minRR: 1.5,
});

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const CLS = { buy: 1, lbuy: 0.5, even: 0, lsell: -0.5, sell: -1 };

/** Classe −1..+1 de cada tempo (null = sem leitura). */
export const signalOf = (read) => (read?.ok ? (CLS[read.ctl] ?? 0) : null);

/** Score direcional e contribuições. sig = { m60, m30, m5, m1 } (−1..+1 ou null). */
export function dirScore(sig, w = MTFA_CFG.w) {
  const contrib = {};
  let score = 0;
  let used = 0;
  for (const id of ORDER) {
    if (sig[id] == null) {
      contrib[id] = null;
      continue;
    }
    contrib[id] = sig[id] * (w[id] ?? 0);
    score += contrib[id];
    used++;
  }
  // pesos editados podem não somar 100: normaliza para o score seguir em −100..+100 (faixas ±20/±60 valem)
  const tot = ORDER.reduce((a, id) => a + (w[id] > 0 ? w[id] : 0), 0);
  const k = tot > 0 ? 100 / tot : 1;
  if (k !== 1) {
    score *= k;
    for (const id of ORDER) if (contrib[id] != null) contrib[id] *= k;
  }
  return { score: Math.round(score * 10) / 10, contrib, used };
}

/** Faixa do score: strongBuy | buy | neutral | sell | strongSell. */
export function scoreBand(s, cfg = MTFA_CFG) {
  if (!fin(s)) return "na";
  if (s >= cfg.strong) return "strongBuy";
  if (s >= cfg.mild) return "buy";
  if (s > -cfg.mild) return "neutral";
  if (s > -cfg.strong) return "sell";
  return "strongSell";
}
export const BAND_TXT = {
  strongBuy: "Forte viés comprador",
  buy: "Viés comprador",
  neutral: "Neutro",
  sell: "Viés vendedor",
  strongSell: "Forte viés vendedor",
  na: "Sem leitura",
};

/** Alinhamento entre os tempos. */
export function alignment(contrib, score) {
  const vals = ORDER.map((id) => contrib[id]).filter(fin);
  const abs = vals.reduce((a, v) => a + Math.abs(v), 0);
  const active = vals.filter((v) => v !== 0);
  const side = Math.sign(score);
  const agree = active.filter((v) => Math.sign(v) === side).length;
  if (!(abs > 0)) return { pct: null, label: "Sem direção", level: "none", active: 0, agree: 0 };
  const pct = Math.round((Math.abs(score) / abs) * 100);
  let label;
  let level;
  if (pct >= 80 && active.length >= 3) {
    level = "strong";
    label = side > 0 ? "Forte alinhamento comprador" : "Forte alinhamento vendedor";
  } else if (pct >= 50) {
    level = "partial";
    label = "Alinhamento parcial";
  } else {
    level = "conflict";
    label = "Conflito entre tempos";
  }
  return { pct, label, level, active: active.length, agree };
}

const dirOf = (v) => (v == null ? null : v > 0 ? 1 : v < 0 ? -1 : 0);

/** Cenário pela combinação 60/30/5/1 (tabela registrada). */
export function scenario(sig) {
  const [a, b, c, d] = ORDER.map((id) => dirOf(sig[id]));
  const big = [a, b].filter((x) => x != null);
  const small = [c, d].filter((x) => x != null);
  const all = [a, b, c, d].filter((x) => x != null);
  if (all.length < 2) return { id: "na", text: "Dados insuficientes" };
  const allIs = (arr, v) => arr.length && arr.every((x) => x === v);
  if (allIs(all, 1) && all.length === 4) return { id: "alignUp", text: "Alinhamento comprador; avaliar extensão" }; // prettier-ignore
  if (allIs(all, -1) && all.length === 4) return { id: "alignDn", text: "Alinhamento vendedor; avaliar extensão" }; // prettier-ignore
  if (allIs(big, 1) && allIs(small, -1)) return { id: "pullback", text: "Possível pullback; aguardar retomada" }; // prettier-ignore
  if (allIs(big, -1) && allIs(small, 1)) return { id: "bounce", text: "Repique; reversão não confirmada" }; // prettier-ignore
  if (allIs(big, 0) && allIs(small, -1)) return { id: "shortDn", text: "Pressão curta vendedora sem confirmação estrutural" }; // prettier-ignore
  if (allIs(big, 0) && allIs(small, 1)) return { id: "shortUp", text: "Pressão curta compradora sem confirmação estrutural" }; // prettier-ignore
  if (allIs(big, 1) && c === 1) return { id: "contUp", text: "Continuidade compradora" };
  if (allIs(big, -1) && c === -1) return { id: "contDn", text: "Continuidade vendedora" };
  if (a != null && b != null && a !== 0 && b !== 0 && a !== b) return { id: "conflict", text: "Conflito e baixa clareza" }; // prettier-ignore
  if (all.every((x) => x === 0)) return { id: "range", text: "Consolidação sem direção" };
  return { id: "mixed", text: "Sinais mistos; aguardar confirmação" };
}

// ---------- indicadores do dia ----------

/** Índices das velas do dia (data de NY) `day` em cd; dayOf(t s) → "AAAA-MM-DD". */
const idxDay = (cd, day, dayOf) => cd.t.map((t, i) => (dayOf(t) === day ? i : -1)).filter((i) => i >= 0); // prettier-ignore

/** VWAP do dia (regular ou estendida) com inclinação e posição do preço. */
export function vwapOf(cd, { dayOf, day, ext = false, px = null, atr = null }) {
  if (!cd?.t?.length) return null;
  const ids = idxDay(cd, day, dayOf).filter((i) => (ext ? cd.s[i] !== "night" : cd.s[i] === "reg"));
  let pv = 0;
  let vv = 0;
  const line = [];
  for (const i of ids) {
    const v = cd.v[i] ?? 0;
    if (!(v > 0)) continue;
    pv += ((cd.h[i] + cd.l[i] + cd.c[i]) / 3) * v;
    vv += v;
    line.push({ i, w: pv / vv });
  }
  if (!line.length) return null;
  const w = line.at(-1).w;
  const back = line.at(-7)?.w ?? line[0].w;
  let crosses = 0;
  for (let k = 1; k < line.length; k++) {
    const a = cd.c[line[k - 1].i] - line[k - 1].w;
    const b = cd.c[line[k].i] - line[k].w;
    if (a * b < 0) crosses++;
  }
  const p = fin(px) ? px : cd.c[line.at(-1).i];
  return {
    w,
    ext,
    slope: w - back > 0 ? 1 : w - back < 0 ? -1 : 0,
    dist: p / w - 1,
    distAtr: fin(atr) && atr > 0 ? (p - w) / atr : null,
    above: p > w,
    crosses,
  };
}

/** Faixa do RVOL. */
export function rvolBand(x, cfg = MTFA_CFG) {
  if (!fin(x)) return "N/D";
  const [a, b, c, d] = cfg.rvol;
  return x < a ? "baixo" : x < b ? "normal" : x < c ? "elevado" : x < d ? "forte" : "excepcional";
}

/** RVOL acumulado: volume de hoje até o minuto `minNow` contra a média dos dias anteriores até o mesmo minuto. */
export function rvolCum(cd, { dayOf, minOf, day, minNow, ses = "reg" }) {
  if (!cd?.t?.length) return null;
  const byDay = new Map();
  for (let i = 0; i < cd.t.length; i++) {
    if (cd.s[i] !== ses || minOf(cd.t[i]) > minNow) continue;
    const d = dayOf(cd.t[i]);
    byDay.set(d, (byDay.get(d) ?? 0) + (cd.v[i] ?? 0));
  }
  const today = byDay.get(day);
  const prev = [...byDay.entries()].filter(([d, v]) => d < day && v > 0).map(([, v]) => v);
  if (!(today > 0) || prev.length < 2) return null;
  return today / (prev.reduce((a, v) => a + v, 0) / prev.length);
}

/** Faixa do IFR. */
export function rsiZone(v, cfg = MTFA_CFG) {
  if (!fin(v)) return { id: "na", text: "–", tone: "flat" };
  const [a, b, c, d, e, f] = cfg.rsi;
  if (v >= a) return { id: "ib", text: "Intenso comprador", tone: "up" };
  if (v >= b) return { id: "fb", text: "Força compradora", tone: "up" };
  if (v >= c) return { id: "pb", text: "Predominância compradora", tone: "up" };
  if (v > d) return { id: "eq", text: "Equilíbrio", tone: "flat" };
  if (v > e) return { id: "ps", text: "Predominância vendedora", tone: "dn" };
  if (v > f) return { id: "fs", text: "Força vendedora", tone: "dn" };
  return { id: "is", text: "Intenso vendedor", tone: "dn" };
}

/** IFR 14 das velas FECHADAS: valor, inclinação (3 velas), cruzamento de 50, divergência e failure swing. */
export function rsiRead(cd, atr = null) {
  if (!cd?.c?.length) return null;
  const keep = cd.prov.map((p) => !p);
  const pick = (a) => a.filter((_, i) => keep[i]);
  const c = pick(cd.c);
  if (c.length <= 15) return null;
  const r = rsi(c, 14);
  const v = r.at(-1);
  const v3 = r.at(-4);
  if (!fin(v)) return null;
  const slope = fin(v3) ? v - v3 : 0;
  const cross = fin(v3) && v3 < 50 !== v < 50 ? (v >= 50 ? "acima" : "abaixo") : null;
  const s = { t: pick(cd.t), h: pick(cd.h), l: pick(cd.l), c, r };
  let div = null;
  let fs = null;
  try {
    div = divergences(s, "m5", undefined, atr)[0] ?? null;
    const f = failureSwings(s, "m5");
    fs = [f.bull, f.bear].find((x) => x && x.state === "confirmado") ?? null;
  } catch {
    div = fs = null; // série curta ou formato diferente: sem divergência, nunca inventada
  }
  return {
    v,
    slope,
    cross,
    zone: rsiZone(v),
    div: div ? { kind: div.type, text: `Divergência ${DIV_LABEL[div.type] ?? div.type}` } : null,
    fs: fs ? { kind: fs.kind, text: fs.kind === "bull" ? "Failure swing comprador" : "Failure swing vendedor" } : null, // prettier-ignore
  };
}

/** Marcos do dia: pré (máx/mín), pregão (abertura, máx/mín), fechamento anterior, gap e faixa de abertura 5/15. */
export function dayMarks(cd, { dayOf, minOf, day, minNow }) {
  if (!cd?.t?.length) return null;
  const ids = idxDay(cd, day, dayOf);
  const pre = ids.filter((i) => cd.s[i] === "pre");
  const reg = ids.filter((i) => cd.s[i] === "reg");
  const prevReg = cd.t.map((t, i) => i).filter((i) => cd.s[i] === "reg" && dayOf(cd.t[i]) < day);
  const hi = (a) => (a.length ? Math.max(...a.map((i) => cd.h[i])) : null);
  const lo = (a) => (a.length ? Math.min(...a.map((i) => cd.l[i])) : null);
  const prevClose = prevReg.length ? cd.c[prevReg.at(-1)] : null;
  const open = reg.length ? cd.o[reg[0]] : null;
  const or = (mins) => {
    const a = reg.filter((i) => minOf(cd.t[i]) < 570 + mins);
    return a.length ? { h: hi(a), l: lo(a), forming: minNow < 570 + mins } : null;
  };
  return {
    preH: hi(pre),
    preL: lo(pre),
    regH: hi(reg),
    regL: lo(reg),
    open,
    prevClose,
    gap: open && prevClose ? open / prevClose - 1 : null,
    or5: or(5),
    or15: or(15),
  };
}

// ---------- mapa de níveis ----------

/** Níveis com origem, distância e grupo. px = preço agora; atr = ATR 5 min. */
export function priceMap({ frames, px, atr, vwap, marks, cfg = MTFA_CFG }) {
  if (!fin(px)) return [];
  const raw = [];
  const add = (p, src, kind) => fin(p) && p > 0 && raw.push({ p, src, kind });
  const LBL = { m60: "60 min", m30: "30 min", m5: "5 min", m1: "1 min" };
  for (const id of ORDER) {
    const lv = frames[id] ? frameLevels(frames[id], px) : null;
    if (!lv) continue;
    add(lv.r, `confirmação compradora ${LBL[id]}`, "rule");
    add(lv.s, `limite inferior ${LBL[id]}`, "rule");
  }
  if (vwap) add(vwap.w, vwap.ext ? "VWAP estendida" : "VWAP", "vwap");
  if (marks) {
    add(marks.preH, "máxima do pré", "hist");
    add(marks.preL, "mínima do pré", "hist");
    add(marks.regH, "máxima do pregão", "hist");
    add(marks.regL, "mínima do pregão", "hist");
    add(marks.open, "abertura", "hist");
    add(marks.prevClose, "fechamento anterior", "hist");
    if (marks.or5) {
      add(marks.or5.h, `faixa de abertura 5 min (máx)${marks.or5.forming ? " · em formação" : ""}`, "hist"); // prettier-ignore
      add(marks.or5.l, `faixa de abertura 5 min (mín)${marks.or5.forming ? " · em formação" : ""}`, "hist"); // prettier-ignore
    }
    if (marks.or15) {
      add(marks.or15.h, `faixa de abertura 15 min (máx)${marks.or15.forming ? " · em formação" : ""}`, "hist"); // prettier-ignore
      add(marks.or15.l, `faixa de abertura 15 min (mín)${marks.or15.forming ? " · em formação" : ""}`, "hist"); // prettier-ignore
    }
  }
  raw.sort((a, b) => b.p - a.p);
  const tol = fin(atr) && atr > 0 ? cfg.group * atr : px * 0.0005;
  const out = [];
  for (const x of raw) {
    const g = out.at(-1);
    if (g && Math.abs(g.p - x.p) <= tol) {
      g.srcs.push(x.src);
      if (x.kind === "rule") g.kind = "rule";
    } else out.push({ p: x.p, srcs: [x.src], kind: x.kind });
  }
  for (const g of out) {
    g.d = g.p - px;
    g.pct = g.p / px - 1;
    g.atr = fin(atr) && atr > 0 ? g.d / atr : null;
  }
  return out;
}

// ---------- cenários, qualidade, simulador ----------

/** Cenários comprador, vendedor e espera a partir dos níveis de 5 e 1 min e dos alvos maiores. */
export function scenarios({ frames, px, atr, vwap, sig, rsi5, rvol }) {
  const lv = (id) => (frames[id] ? frameLevels(frames[id], px) : null);
  const l1 = lv("m1");
  const l5 = lv("m5");
  const l30 = lv("m30");
  const l60 = lv("m60");
  const upT = [l30?.r, l60?.r].filter((x) => fin(x) && x > (l5?.r ?? px)).sort((a, b) => a - b);
  const dnT = [l30?.s, l60?.s].filter((x) => fin(x) && x < (l5?.s ?? px)).sort((a, b) => b - a);
  const buy = {
    side: "long",
    status: sig.m5 > 0 && sig.m1 > 0 && (!vwap || vwap.above) ? "em formação" : "não confirmado",
    trigger: l1?.r ?? null,
    confirm: l5?.r ?? null,
    invalid: l5?.s ?? null,
    targets: upT,
    needs: [
      l1?.r && px < l1.r ? `recuperar ${l1.r.toFixed(2)}` : null,
      l5?.r ? `confirmar acima de ${l5.r.toFixed(2)}` : null,
      vwap && !vwap.above ? "recuperar a VWAP" : null,
      fin(rvol) && rvol < 1.2 ? "volume relativo subir" : null,
      sig.m5 != null && sig.m5 <= 0 ? "retomar momentum de 5 min" : null,
    ].filter(Boolean),
  };
  const sell = {
    side: "short",
    status: sig.m5 < 0 && sig.m1 < 0 && (!vwap || !vwap.above) ? "em formação" : "em observação",
    trigger: l1?.s ?? null,
    confirm: l5?.s ?? null,
    invalid: l5?.r ?? null,
    targets: dnT,
    needs: [
      l5?.s ? `perder ${l5.s.toFixed(2)}` : null,
      l1?.s ? `confirmar abaixo de ${l1.s.toFixed(2)}` : null,
      vwap && vwap.above ? "perder a VWAP" : null,
      sig.m5 != null && sig.m5 >= 0 ? "momentum vendedor de 5 min" : null,
    ].filter(Boolean),
  };
  const why = [
    sig.m60 != null && sig.m30 != null && Math.sign(sig.m60) !== Math.sign(sig.m30) ? "conflito 60 × 30 min" : null, // prettier-ignore
    rsi5 && Math.abs(rsi5.v - 50) < 5 ? "IFR de 5 min perto de 50" : null,
    l5 && fin(atr) && l5.r != null && l5.s != null && (l5.r - l5.s) < 1.5 * atr ? "preço espremido entre níveis próximos" : null, // prettier-ignore
    fin(rvol) && rvol < 0.7 ? "volume baixo" : null,
  ].filter(Boolean);
  return { buy, sell, wait: { why } };
}

/** Relação retorno/risco de um cenário (com o 1º alvo). */
export function rrOf(sc, px) {
  if (!sc || !fin(sc.invalid) || !sc.targets?.length) return null;
  const entry = fin(sc.confirm) ? sc.confirm : px;
  const risk = sc.side === "long" ? entry - sc.invalid : sc.invalid - entry;
  const rew = sc.side === "long" ? sc.targets[0] - entry : entry - sc.targets[0];
  return risk > 0 && rew > 0 ? rew / risk : null;
}

/** Qualidade do setup 0–100 para um lado (+1 compra, −1 venda), com as contribuições. */
export function setupQuality({ side, align, score, reads, vwap, rvol, sig, rr, atr, volRegime }) {
  const f = {};
  const s = Math.sign(score);
  f.alinhamento = align?.pct != null && s === side ? Math.round((20 * align.pct) / 100) : 0;
  const st = [reads.m5?.struct, reads.m30?.struct].filter(Boolean);
  const want = side > 0 ? "up" : "down";
  f.estrutura = st.length ? Math.round((20 * st.filter((x) => x === want).length) / st.length) : 0;
  f.vwap = vwap ? (side > 0 === vwap.above ? (vwap.slope === side ? 15 : 10) : 0) : 0;
  f.volume = fin(rvol) ? (rvol >= 1.5 ? 15 : rvol >= 1.2 ? 11 : rvol >= 0.7 ? 6 : 0) : 0;
  f.momentum = sig.m5 != null && sig.m1 != null ? (Math.sign(sig.m5) === side ? 6 : 0) + (Math.sign(sig.m1) === side ? 4 : 0) : 0; // prettier-ignore
  f.risco = fin(rr) ? (rr >= 2 ? 15 : rr >= MTFA_CFG.minRR ? 10 : rr >= 1 ? 5 : 0) : 0;
  f.volatilidade = volRegime === "normal" ? 5 : volRegime === "alta" ? 2 : 0;
  const total = Object.values(f).reduce((a, v) => a + v, 0);
  const missing = !fin(atr) || !fin(rr);
  const label = missing
    ? "Indeterminada"
    : total >= 80
      ? "Bem estruturado"
      : total >= 60
        ? "Favorável"
        : total >= 40
          ? "Parcialmente confirmado"
          : total >= 20
            ? "Fraco"
            : "Sem setup claro";
  return { total, f, label, missing };
}

/** Regime de volatilidade: ATR do 5 min contra a mediana das amplitudes das velas do dia anterior. */
export function volRegimeOf(atr, cd) {
  if (!fin(atr) || !cd?.h?.length) return null;
  const rs = cd.h
    .map((h, i) => h - cd.l[i])
    .filter((x) => x > 0)
    .sort((a, b) => a - b);
  if (rs.length < 20) return null;
  const med = rs[Math.floor(rs.length / 2)];
  const k = atr / med;
  return k < 0.7 ? "baixa" : k <= 1.6 ? "normal" : "alta";
}

/** Simulador de risco/retorno. Devolve { err } se os níveis forem inválidos. */
export function riskSim({
  side = "long",
  entry,
  stop,
  target,
  capital,
  riskPct,
  cost = 0,
  slip = 0,
}) {
  const n = (x) => Number(x);
  [entry, stop, target, capital, riskPct, cost, slip] = [entry, stop, target, capital, riskPct, cost, slip].map(n); // prettier-ignore
  if (!(entry > 0 && stop > 0 && target > 0)) return { err: "Preencha entrada, stop e alvo." };
  const long = side === "long";
  if (long ? !(stop < entry && target > entry) : !(stop > entry && target < entry))
    return { err: long ? "Na compra: stop abaixo e alvo acima da entrada." : "Na venda: stop acima e alvo abaixo da entrada." }; // prettier-ignore
  const s = slip > 0 ? slip : 0;
  const riskU = Math.abs(entry - stop) + 2 * s;
  const rewU = Math.abs(target - entry) - 2 * s;
  if (!(riskU > 0)) return { err: "Risco zero." };
  const budget = capital > 0 && riskPct > 0 ? (capital * riskPct) / 100 : null;
  const c = cost > 0 ? cost : 0;
  const qty = budget ? Math.max(0, Math.floor((budget - c) / riskU)) : null;
  const risk = qty != null ? qty * riskU + c : null;
  const reward = qty != null ? qty * rewU - c : null;
  return {
    riskU,
    rewU,
    rr: rewU / riskU,
    qty,
    risk,
    reward,
    exposure: qty != null ? qty * entry : null,
    expPct: qty != null && capital > 0 ? (qty * entry) / capital : null,
  };
}

// ---------- alavancados ----------

/** Subjacentes de referência; inv = ETF inverso (sinal oposto ao subjacente). */
export const UNDERLYING = {
  SOXL: { refs: ["SOXX", "SMH", "QQQ", "NVDA", "AVGO", "AMD", "MU"], inv: false },
  SOXS: { refs: ["SOXX", "SMH", "QQQ", "NVDA", "AVGO", "AMD", "MU"], inv: true },
  TQQQ: { refs: ["QQQ", "NVDA", "MSFT", "AAPL", "AMZN", "^VIX", "^TNX"], inv: false },
  SQQQ: { refs: ["QQQ", "NVDA", "MSFT", "AAPL", "AMZN", "^VIX", "^TNX"], inv: true },
};
const INVERSE_REF = new Set(["^VIX", "^TNX"]); // sobem quando o Nasdaq costuma cair

/** Confirmação do subjacente: média dos sinais das variações do dia (VIX e juro contam ao contrário). */
export function underlyingCtx(sym, chgOf) {
  const u = UNDERLYING[sym];
  if (!u) return null;
  const got = u.refs.map((r) => ({ r, ch: chgOf(r) })).filter((x) => fin(x.ch));
  if (!got.length) return { refs: [], net: null, text: "Subjacente sem cotação" };
  const net = got.reduce((a, x) => a + Math.sign(x.ch) * (INVERSE_REF.has(x.r) ? -1 : 1), 0) / got.length; // prettier-ignore
  const forEtf = u.inv ? -net : net;
  const text = forEtf >= 0.5 ? "Subjacente confirma alta do ETF" : forEtf <= -0.5 ? "Subjacente confirma queda do ETF" : "Subjacente dividido"; // prettier-ignore
  return { refs: got, net: forEtf, text, inv: u.inv };
}

// ---------- alertas ----------

/** Eventos novos entre o estado anterior e o atual de um ativo (deduplicação por chave). */
export function mtfaEvents(prev, cur) {
  if (!prev || !cur) return [];
  const ev = [];
  if (prev.band !== cur.band && cur.band !== "na")
    ev.push({ key: `band:${cur.band}`, kind: "viés", text: `Viés mudou para ${BAND_TXT[cur.band].toLowerCase()}` }); // prettier-ignore
  if (!prev.align3060 && cur.align3060)
    ev.push({ key: `a3060:${cur.align3060}`, kind: "alinhamento", text: `30 e 60 min alinhados ${cur.align3060 > 0 ? "na compra" : "na venda"}` }); // prettier-ignore
  if (prev.vwapAbove != null && cur.vwapAbove != null && prev.vwapAbove !== cur.vwapAbove)
    ev.push({ key: `vwap:${cur.vwapAbove}`, kind: "VWAP", text: cur.vwapAbove ? "Recuperou a VWAP" : "Perdeu a VWAP" }); // prettier-ignore
  if (fin(prev.px) && fin(cur.px) && fin(cur.res) && prev.px <= cur.res && cur.px > cur.res)
    ev.push({ key: `res:${cur.res.toFixed(2)}`, kind: "rompimento", text: `Rompeu ${cur.res.toFixed(2)} (resistência 5 min)` }); // prettier-ignore
  if (fin(prev.px) && fin(cur.px) && fin(cur.sup) && prev.px >= cur.sup && cur.px < cur.sup)
    ev.push({ key: `sup:${cur.sup.toFixed(2)}`, kind: "perda", text: `Perdeu ${cur.sup.toFixed(2)} (suporte 5 min)` }); // prettier-ignore
  if (cur.rvolX && !prev.rvolX) ev.push({ key: "rvol", kind: "volume", text: "Volume relativo excepcional (≥ 2x)" }); // prettier-ignore
  return ev;
}

// ---------- backtest ----------

/** Métricas de uma lista de resultados por operação (em % ou R). */
export function tradeStats(rs) {
  const xs = (rs ?? []).filter(fin);
  if (!xs.length) return null;
  const win = xs.filter((x) => x > 0);
  const loss = xs.filter((x) => x <= 0);
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  let peak = 0;
  let eq = 0;
  let dd = 0;
  for (const x of xs) {
    eq += x;
    peak = Math.max(peak, eq);
    dd = Math.min(dd, eq - peak);
  }
  return {
    n: xs.length,
    hit: win.length / xs.length,
    exp: sum(xs) / xs.length,
    pf: loss.length && sum(loss) < 0 ? sum(win) / -sum(loss) : null,
    avgWin: win.length ? sum(win) / win.length : null,
    avgLoss: loss.length ? sum(loss) / loss.length : null,
    maxDD: dd,
  };
}
