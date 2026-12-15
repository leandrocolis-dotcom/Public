// Leitura das velas da carteira (aba Carteira › Velas, 14/12/2026, pedido do usuário: "me dizer o que está
// acontecendo em tempo real, interpretando os candles de 1 min, 5 min, 30 min e 1 hora"). Puro (teste em
// tests/candle-read.test.js).
//
// É DESCRIÇÃO, não sinal: os padrões de vela foram reprovados como previsão (docs/ESTUDO-CANDLES-REVERSAO.md,
// 13/12/2026). Nada aqui diz comprar/vender, não entra na nota, no "O que fazer" nem em aviso.
//
// Regras (registradas em 14/12/2026; não reajustar pelo resultado):
// - padrão só conta com a vela FECHADA; a vela em formação aparece à parte como "agora" (provisória);
// - unidade = ATR 14 de Wilder do próprio tempo de vela; tendência anterior = fechamento 5 velas atrás ± 0,6 ATR;
// - padrões de candlePatterns (assets/ta.js: doji, martelo, estrela cadente, engolfos, estrelas da manhã/tarde) +
//   os daqui: enforcado e martelo invertido (mesma geometria no contexto oposto), pião, marubozu (corpo ≥ 90% da
//   amplitude e ≥ 1 ATR), harami (corpo dentro do corpo anterior ≥ 0,7 ATR e ≤ metade dele), vela interna/externa,
//   três soldados/três corvos (3 corpos da mesma cor ≥ 0,5 ATR, fechamentos em escada, no terço extremo);
// - estrutura = 4 últimas velas fechadas: 3 máximas E 3 mínimas subindo = "topos e fundos subindo" (e o oposto);
// - volume relativo = volume da vela ÷ mediana das 20 velas fechadas anteriores da MESMA sessão (pré/pregão/pós);
// - pressão (−∞..+∞, só para o tom do texto): 0,5 × sinal × min(corpo/ATR, 1,5) + (posição do fechamento − 0,5)
//   + 0,6 × estrutura + 0,5 × soma das direções dos padrões (limitada a ±1). ≥ 0,8 compradores no controle,
//   0,3–0,8 leve pressão compradora, |p| < 0,3 equilíbrio, e o espelho para vendedores.
import {
  aggregate,
  barsToCandles,
  dailyCandles,
  markForming,
  withLiveBar,
  withLiveDay,
} from "./candles.js";
import { cdlAt } from "./cdl.js";
import { candlePatterns, rsi } from "./ta.js";

export const FRAMES = [
  { id: "m1", label: "1 min", step: 60 },
  { id: "m5", label: "5 min", step: 300 },
  { id: "m30", label: "30 min", step: 1800 },
  { id: "m60", label: "1 hora", step: 3600 },
];
/** Tempo diário (14/12/2026, pedido do usuário): mesma leitura das velas, fora do score e dos cenários. */
export const DAY_FRAME = { id: "d1", label: "Diário", step: 86400 };
const REG_ANCHOR = 34200; // 9h30: velas de 60 min do pregão de 9h30 a 10h30, como no padrão do mercado
export const READ_CFG = Object.freeze({
  minClosed: 6,
  trendK: 0.6,
  volN: 20,
  big: 1.5,
  small: 0.5,
});

const idxAll = (b) => b.t.map((_, i) => i);

/** ATR 14 de Wilder das velas (só fechadas); null com menos de 2. */
export function atrOf(k, n = 14) {
  const len = k.c.length;
  if (len < 2) return null;
  let a = null;
  for (let i = 1; i < len; i++) {
    const tr = Math.max(
      k.h[i] - k.l[i],
      Math.abs(k.h[i] - k.c[i - 1]),
      Math.abs(k.l[i] - k.c[i - 1]),
    );
    a = a == null ? tr : i <= n ? (a * (i - 1) + tr) / i : (a * (n - 1) + tr) / n;
  }
  return a > 0 ? a : null;
}

/**
 * Velas dos 4 tempos: 1 min das barras c1, 5 min das barras rsix e 30/60 min agrupadas das de 5 min (sem juntar
 * sessões nem dias). live = { p, t (s), s } preço de agora (estica/abre a vela em formação). nowS = agora (s).
 */
export function buildFrames({ c1 = null, m5 = null, live = null, nowS }) {
  const out = {};
  const mk = (b, step) => {
    if (!b?.t?.length) return null;
    // o Yahoo manda o último tique ao vivo fora do horário redondo (ex. 10:14:20 na série de 5 min): agrupar no
    // período põe esse tique dentro da vela 10:10–10:15, que fica provisória até fechar (teste do feature-qa).
    let cd = markForming(aggregate(barsToCandles(b, idxAll(b)), step, b.g ?? 0, 0), step, nowS);
    if (live) cd = withLiveBar(cd, live, step, b.g ?? 0);
    return markForming(cd, step, nowS);
  };
  out.m1 = mk(c1, 60);
  out.m5 = mk(m5, 300);
  if (out.m5) {
    const g = m5.g ?? 0;
    out.m30 = markForming(aggregate(out.m5, 1800, g, REG_ANCHOR), 1800, nowS);
    out.m60 = markForming(aggregate(out.m5, 3600, g, REG_ANCHOR), 3600, nowS);
  } else out.m30 = out.m60 = null;
  return out;
}

/** Primeira abertura do pregão regular de hoje nas barras de 5 min (abertura da vela diária de hoje). */
export function openOf(m5, day) {
  if (!m5?.t?.length) return null;
  const nyD = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(t * 1000)); // prettier-ignore
  for (let i = 0; i < m5.t.length; i++)
    if ((m5.s?.[i] ?? "reg") === "reg" && m5.o?.[i] > 0 && nyD(m5.t[i]) === day) return m5.o[i];
  return null;
}

/**
 * Velas diárias no formato dos outros tempos. d = série de api/history?ohlc=1 ({ dates, open, high, low, close,
 * vol }); q = cotação { p, t, dh, dl, ms, regP, regT }: só o pregão regular entra na vela de hoje (fora dele vale o
 * último regular, nunca pré/pós); vela de hoje provisória com o pregão aberto (`forming`). Sem OHLC = null.
 */
export function dayFrame(
  d,
  q = null,
  openHint = null,
  forming = q?.ms === "REGULAR",
  nowMs = Date.now(),
) {
  let dc = dailyCandles(d);
  if (!dc) return null;
  const qr = q && !forming && q.ms !== "REGULAR" && q.regP > 0 ? { ...q, p: q.regP, t: q.regT > 0 ? q.regT : q.t } : q; // prettier-ignore
  dc = withLiveDay(dc, qr, openHint, forming);
  // pregão aberto e a fonte já traz a linha de hoje (sem cotação ainda): ela é parcial, nunca "fechada"
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(nowMs)); // prettier-ignore
  // linha de hoje antes das 16h de NY (pré-mercado ou pregão sem estado) é parcial: nunca "fechada"
  const nyMin = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date(nowMs)).reduce((a, x) => (x.type === "hour" ? a + x.value * 60 : x.type === "minute" ? a + +x.value : a), 0)); // prettier-ignore
  if ((forming || nyMin < 960) && dc.dates.at(-1) === today && !dc.prov.at(-1)) dc = { ...dc, prov: [...dc.prov.slice(0, -1), true] }; // prettier-ignore
  const t = dc.dates.map((x) => Math.floor(Date.parse(`${x}T21:00:00Z`) / 1000)); // fechamento (~16h NY)
  return { t, o: dc.o, h: dc.h, l: dc.l, c: dc.c, v: dc.v, s: dc.dates.map(() => "reg"), last: t, prov: dc.prov }; // prettier-ignore
}

const body = (k, i) => Math.abs(k.c[i] - k.o[i]);
const rng = (k, i) => k.h[i] - k.l[i];
const up = (k, i) => k.h[i] - Math.max(k.o[i], k.c[i]);
const lo = (k, i) => Math.min(k.o[i], k.c[i]) - k.l[i];
const green = (k, i) => k.c[i] > k.o[i];
const red = (k, i) => k.c[i] < k.o[i];

/** Padrões extras que terminam na vela i (além dos de ta.js). */
export function extraPatterns(k, i, unit) {
  const out = [];
  if (i < 4 || !(rng(k, i) > 0) || !(unit > 0)) return out;
  const r = rng(k, i);
  const bd = body(k, i);
  const prior = k.c[i - 5] ?? k.c[0];
  const wasUp = k.c[i - 1] - prior > READ_CFG.trendK * unit;
  const wasDown = prior - k.c[i - 1] > READ_CFG.trendK * unit;
  const hammerShape = lo(k, i) >= 2 * bd && up(k, i) <= 0.2 * r && bd > 0.03 * r;
  const starShape = up(k, i) >= 2 * bd && lo(k, i) <= 0.2 * r && bd > 0.03 * r;
  if (wasUp && hammerShape) out.push({ id: "hanging", name: "Enforcado", dir: -1 });
  if (wasDown && starShape) out.push({ id: "inv-hammer", name: "Martelo invertido", dir: 1 });
  if (bd > 0.1 * r && bd <= 0.3 * r && up(k, i) >= bd && lo(k, i) >= bd)
    out.push({ id: "spin", name: "Pião", dir: 0 });
  if (bd >= 0.9 * r && bd >= unit)
    out.push({ id: green(k, i) ? "maru-up" : "maru-dn", name: green(k, i) ? "Marubozu de alta" : "Marubozu de baixa", dir: green(k, i) ? 1 : -1 }); // prettier-ignore
  const pb = body(k, i - 1);
  const pTop = Math.max(k.o[i - 1], k.c[i - 1]);
  const pBot = Math.min(k.o[i - 1], k.c[i - 1]);
  if (pb >= 0.7 * unit && bd <= 0.5 * pb && Math.max(k.o[i], k.c[i]) <= pTop && Math.min(k.o[i], k.c[i]) >= pBot)
    out.push({ id: "harami", name: red(k, i - 1) ? "Harami de alta" : "Harami de baixa", dir: red(k, i - 1) ? 1 : -1 }); // prettier-ignore
  if (k.h[i] <= k.h[i - 1] && k.l[i] >= k.l[i - 1])
    out.push({ id: "inside", name: "Vela interna", dir: 0 });
  else if (k.h[i] > k.h[i - 1] && k.l[i] < k.l[i - 1])
    out.push({ id: "outside", name: "Vela externa", dir: Math.sign(k.c[i] - k.o[i]) });
  const three = (col, beyond, extreme) =>
    [i - 2, i - 1, i].every((j) => col(k, j) && body(k, j) >= 0.5 * unit && extreme(j)) &&
    beyond(k.c[i - 1], k.c[i - 2]) &&
    beyond(k.c[i], k.c[i - 1]);
  if (
    three(
      green,
      (a, b) => a > b,
      (j) => k.c[j] >= k.h[j] - rng(k, j) / 3,
    )
  )
    out.push({ id: "soldiers", name: "Três soldados", dir: 1 });
  if (
    three(
      red,
      (a, b) => a < b,
      (j) => k.c[j] <= k.l[j] + rng(k, j) / 3,
    )
  )
    out.push({ id: "crows", name: "Três corvos", dir: -1 });
  return out;
}

// prioridade de exibição: 3 velas > 2 velas > 1 vela; dentro de cada grupo, a ordem abaixo
const PRIO = ["morning-star", "evening-star", "soldiers", "crows", "bull-engulf", "bear-engulf", "harami", "hammer", "shooting", "hanging", "inv-hammer", "maru-up", "maru-dn", "outside", "inside", "doji", "spin"]; // prettier-ignore
const rankOf = (id) => {
  const r = PRIO.indexOf(id);
  return r < 0 ? PRIO.length : r;
};

/** Mediana (null sem valores). */
const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Só as velas fechadas (sem a provisória). */
function closedOf(cd) {
  const keep = cd.prov.map((p) => !p);
  const pick = (a) => a.filter((_, i) => keep[i]);
  return { t: pick(cd.t), o: pick(cd.o), h: pick(cd.h), l: pick(cd.l), c: pick(cd.c), v: pick(cd.v), s: pick(cd.s) }; // prettier-ignore
}

export const CONTROL = {
  buy: "Compradores no controle",
  lbuy: "Leve pressão compradora",
  even: "Equilíbrio",
  lsell: "Leve pressão vendedora",
  sell: "Vendedores no controle",
};
/** Tom (para a cor do texto): up | dn | flat. */
export const toneOf = (ctl) => (ctl === "buy" || ctl === "lbuy" ? "up" : ctl === "sell" || ctl === "lsell" ? "dn" : "flat"); // prettier-ignore
const ctlOf = (p) => (p >= 0.8 ? "buy" : p >= 0.3 ? "lbuy" : p <= -0.8 ? "sell" : p <= -0.3 ? "lsell" : "even"); // prettier-ignore

const n1 = (x) => (Math.round(x * 10) / 10).toString();

/**
 * Leitura de um tempo de vela. cd = velas (com prov). Devolve null sem velas, { ok: false, reason } com poucas, ou
 * { ok, t (início da última fechada), pats, last, struct, move, volRel, pressure, ctl, text, now (vela em formação) }.
 */
export function readFrame(cd, cfg = READ_CFG) {
  if (!cd?.t?.length) return null;
  const k = closedOf(cd);
  const n = k.t.length;
  const j = cd.t.length - 1;
  const now = cd.prov[j]
    ? { o: cd.o[j], h: cd.h[j], l: cd.l[j], c: cd.c[j], s: cd.s[j], t: cd.t[j], chg: cd.o[j] ? cd.c[j] / cd.o[j] - 1 : 0 } // prettier-ignore
    : null;
  if (n < cfg.minClosed) return { ok: false, reason: "poucas velas", now };
  const unit = atrOf(k);
  if (!unit) return { ok: false, reason: "sem amplitude", now };
  const i = n - 1;
  const pats = [...candlePatterns(k, i, unit), ...extraPatterns(k, i, unit)].sort((a, b) => rankOf(a.id) - rankOf(b.id)); // prettier-ignore
  // engolfo já é vela externa: não repetir
  const shown = pats.filter((p) => !(p.id === "outside" && pats.some((q) => /engulf/.test(q.id))));
  const r = rng(k, i);
  const bodyAtr = body(k, i) / unit;
  const pos = r > 0 ? (k.c[i] - k.l[i]) / r : 0.5;
  const dir = Math.sign(k.c[i] - k.o[i]);
  const size = r >= cfg.big * unit ? "grande" : r < cfg.small * unit ? "pequena" : "normal";
  let struct = "side";
  if (n >= 4) {
    const hs = k.h.slice(-4);
    const ls = k.l.slice(-4);
    const rise = (a) => a.every((x, q) => q === 0 || x > a[q - 1]);
    const fall = (a) => a.every((x, q) => q === 0 || x < a[q - 1]);
    if (rise(hs) && rise(ls)) struct = "up";
    else if (fall(hs) && fall(ls)) struct = "down";
  }
  const move = (k.c[i] - (k.c[i - 5] ?? k.c[0])) / unit; // em ATR, últimas 5 velas
  const prevV = [];
  for (let q = i - 1; q >= 0 && prevV.length < cfg.volN; q--) if (k.s[q] === k.s[i] && k.v[q] > 0) prevV.push(k.v[q]); // prettier-ignore
  const med = median(prevV);
  const volRel = k.v[i] > 0 && med && prevV.length >= 5 ? k.v[i] / med : null;
  const patSum = Math.max(
    -1,
    Math.min(
      1,
      shown.reduce((a, p) => a + p.dir, 0),
    ),
  );
  const pressure = 0.5 * dir * Math.min(bodyAtr, 1.5) + (pos - 0.5) + 0.6 * (struct === "up" ? 1 : struct === "down" ? -1 : 0) + 0.5 * patSum; // prettier-ignore
  const ctl = ctlOf(pressure);
  const last = { dir, bodyAtr, pos, size, o: k.o[i], h: k.h[i], l: k.l[i], c: k.c[i], s: k.s[i] };
  // padrões no padrão TA-Lib (assets/cdl.js) na última vela fechada, com o contexto do movimento anterior
  // (Nison: reversão de alta só vale "após queda"); só descrição, fora da pressão/score (regras de 14/12 intactas)
  const ctx =
    move <= -cfg.trendK ? "após queda" : move >= cfg.trendK ? "após alta" : "sem tendência";
  const cdl = cdlAt(k, i).map((p) => ({ ...p, ctx }));
  return { ok: true, t: k.t[i], unit, cdl, pats: shown, last, struct, move, volRel, pressure, ctl, text: frameText({ pats: shown, last, struct, move, volRel }), now }; // prettier-ignore
}

/** Frase da vela fechada: padrão (ou descrição da vela) + contexto + volume. */
export function frameText({ pats, last, struct, move, volRel }) {
  const parts = [];
  const p = pats[0];
  const ctx = move <= -0.6 ? ` depois de queda de ${n1(-move)} ATR` : move >= 0.6 ? ` depois de alta de ${n1(move)} ATR` : ""; // prettier-ignore
  if (p)
    parts.push(p.name + (["hammer", "shooting", "hanging", "inv-hammer", "bull-engulf", "bear-engulf", "harami"].includes(p.id) ? ctx : "")); // prettier-ignore
  else {
    const kind = last.dir > 0 ? "Vela de alta" : last.dir < 0 ? "Vela de baixa" : "Vela neutra";
    const where = last.pos >= 0.8 ? ", fechou perto da máxima" : last.pos <= 0.2 ? ", fechou perto da mínima" : ""; // prettier-ignore
    parts.push(`${kind} ${last.size}${where}`);
  }
  if (pats[1]) parts.push(pats[1].name.toLowerCase());
  if (struct === "up") parts.push("topos e fundos subindo");
  else if (struct === "down") parts.push("topos e fundos caindo");
  if (volRel != null && volRel >= 1.5) parts.push(`volume ${n1(volRel)}× o normal`);
  else if (volRel != null && volRel <= 0.5) parts.push("volume fraco");
  return parts.join(" · ");
}

const W = { m1: 0.5, m5: 1, m30: 1.25, m60: 1.5 };

/**
 * Síntese dos 4 tempos numa frase. reads = { m1, m5, m30, m60 } (leituras de readFrame). Devolve
 * { tone: up | dn | flat, head, note } (note = padrão de reversão nos tempos longos, se houver).
 */
export function synth(reads) {
  const ok = FRAMES.filter((f) => reads[f.id]?.ok);
  if (!ok.length) return { tone: "flat", head: "Sem velas suficientes ainda", note: "" };
  const t = Object.fromEntries(ok.map((f) => [f.id, toneOf(reads[f.id].ctl)]));
  const short = [t.m1, t.m5].filter(Boolean);
  const long = [t.m30, t.m60].filter(Boolean);
  const all = Object.values(t);
  let head;
  let tone = "flat";
  if (all.length >= 3 && all.every((x) => x === "up"))
    [head, tone] = ["Alta alinhada em todos os tempos", "up"];
  else if (all.length >= 3 && all.every((x) => x === "dn"))
    [head, tone] = ["Queda alinhada em todos os tempos", "dn"]; // prettier-ignore
  else if (long.length && long.every((x) => x === "up") && short.some((x) => x === "dn"))
    [head, tone] = ["Recuo de curto prazo dentro da alta de 30–60 min", "up"];
  else if (long.length && long.every((x) => x === "dn") && short.some((x) => x === "up"))
    [head, tone] = ["Repique de curto prazo dentro da queda de 30–60 min", "dn"];
  else if (long.length && long.every((x) => x === "up"))
    [head, tone] = ["Alta nos tempos longos; curto prazo parado", "up"]; // prettier-ignore
  else if (long.length && long.every((x) => x === "dn"))
    [head, tone] = ["Queda nos tempos longos; curto prazo parado", "dn"]; // prettier-ignore
  else if (short.length && short.every((x) => x === "up"))
    [head, tone] = ["Curto prazo comprador; 30–60 min sem direção", "up"]; // prettier-ignore
  else if (short.length && short.every((x) => x === "dn"))
    [head, tone] = ["Curto prazo vendedor; 30–60 min sem direção", "dn"]; // prettier-ignore
  else {
    const s = ok.reduce((a, f) => a + W[f.id] * reads[f.id].pressure, 0);
    head = "Sem direção clara: os tempos divergem";
    tone = s >= 1 ? "up" : s <= -1 ? "dn" : "flat";
  }
  const REV = ["hammer", "shooting", "hanging", "inv-hammer", "bull-engulf", "bear-engulf", "morning-star", "evening-star", "harami"]; // prettier-ignore
  let note = "";
  for (const id of ["m60", "m30"]) {
    const p = reads[id]?.ok && reads[id].pats.find((x) => REV.includes(x.id));
    if (p) {
      note = `${p.name} na vela de ${id === "m60" ? "1 hora" : "30 min"} (fechada)`;
      break;
    }
  }
  return { tone, head, note };
}

/**
 * Suporte e resistência do tempo de vela (14/12/2026, pedido do usuário: "possíveis limites de suporte e
 * resistência e recomendações para aquele momento"). Topos e fundos de pivô (vela mais alta/baixa que as 2 de cada
 * lado) nas últimas `n` velas FECHADAS: resistência = o topo mais próximo ACIMA do preço, suporte = o fundo mais
 * próximo ABAIXO; sem pivô do lado, a máxima/mínima da janela. px = preço de agora. null sem velas.
 */
export function levels(cd, px, n = 30) {
  if (!cd?.t?.length || !(px > 0)) return null;
  const k = closedOf(cd);
  const s0 = Math.max(0, k.t.length - n);
  const hs = k.h.slice(s0);
  const ls = k.l.slice(s0);
  if (hs.length < 5) return null;
  const tops = [];
  const lows = [];
  for (let i = 2; i < hs.length - 2; i++) {
    if (hs[i] >= Math.max(hs[i - 1], hs[i - 2], hs[i + 1], hs[i + 2])) tops.push(hs[i]);
    if (ls[i] <= Math.min(ls[i - 1], ls[i - 2], ls[i + 1], ls[i + 2])) lows.push(ls[i]);
  }
  const above = tops.filter((x) => x > px);
  const below = lows.filter((x) => x < px);
  const hi = Math.max(...hs);
  const lo = Math.min(...ls);
  const r = above.length ? Math.min(...above) : hi > px ? hi : null;
  const sup = below.length ? Math.max(...below) : lo < px ? lo : null;
  return { s: sup, r };
}

/**
 * Plano simples do momento a partir dos níveis: entrada se fechar acima da resistência, segurar entre suporte e
 * resistência, vender se fechar abaixo do suporte. Regra técnica genérica, não testada (modo sombra).
 */
export const planOf = (lv) =>
  lv ? { entry: lv.r ?? null, hold: lv.s != null && lv.r != null ? [lv.s, lv.r] : null, exit: lv.s ?? null } : null; // prettier-ignore

/** IFR 14 de Wilder com a vela em formação (preço de agora): o número muda em tempo real. null sem velas. */
export function rsiLive(cd, n = 14) {
  if (!cd?.c?.length || cd.c.length <= n) return null;
  const v = rsi(cd.c, n).at(-1);
  return v == null ? null : v;
}
