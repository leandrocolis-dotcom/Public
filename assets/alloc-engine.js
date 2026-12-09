// Carteira › Alocação: motor ÚNICO de proteção e alocação (09/12/2026, especificação em docs/ALOCACAO.md).
// Puro, sem DOM e sem rede. Uma política em 5 passos: exposição da carteira → estágios por posição (S1/S2/S3,
// realização de lucro dentro deles) → stop de catástrofe (ordem GTC real no BTG) → emergência → recomposição
// (desligada por padrão). Custos só por assets/broker-costs.js. O app nunca envia ordem: recomenda, o usuário
// executa no BTG e a foto seguinte reconcilia (sem fills).
import { exitCost, fixedShare, minLot } from "./broker-costs.js";
import { pairBeta } from "./risk.js";
import { fin } from "./num-util.js";
import { addOf, ladderOf } from "./alloc-ladder.js";

export const ALLOC_VERSION = "aloc-v1";

export const ALLOC_DEFAULTS = Object.freeze({
  Emax: 3, // exposição máxima em beta (SPY) com regime, queda e volatilidade favoráveis
  band: 0.15, // banda sem negociação em torno da exposição-alvo
  k1: 2.5, // S1 = máxima − k1 × ATR
  k3: 4, // S3 = máxima − k3 × ATR
  kcat: 5, // stop de catástrofe = máxima − kcat × ATR (abaixo de S3)
  atrN: 20,
  stages: [0.2, 0.5, 1], // metas ACUMULADAS de redução sobre a quantidade de referência
  cmax: 0.001, // custo tarifado máximo de uma redução parcial (fração do valor)
  kUrg: 3, // urgência: executa já se exposição × distância > kUrg × corretagem economizada
  pauseDays: 3, // pregões entre ações não emergenciais no mesmo ativo
  sigmaMeta: 0.8, // volatilidade anual-meta da carteira (carteira alavancada)
  ddCrit: 0.15, // queda crítica da carteira desde o topo → emergência
  r: 0.04, // regra de volta: risco até o stop novo ≤ 4% do patrimônio (o estudo F4 usou 4%)
  regimeSym: "QQQ",
  hyst: 0.01, // histerese da MM200 (1%)
  stopStep: 0.5, // só pede para subir o stop se subir ≥ 0,5 ATR (cada ajuste = cancelar + digitar de novo)
  emergMin: 15, // minutos abaixo de S3 para virar emergência
  recompose: false, // F4: só ligar se o estudo aprovar
  lk1: 1.5, // escada de stops: degrau 1 = máxima − 1,5 ATR (vende lf1 da posição)
  lk2: 2.5, // degrau 2 = máxima − 2,5 ATR (vende lf2)
  lk3: 3.5, // degrau 3 = máxima − 3,5 ATR (vende o resto: fecha a posição)
  lf1: 0.2,
  lf2: 0.3,
  addK: 1, // comprar mais: limitada 1 ATR abaixo da máxima (recuo), só com tendência sã e folga
  lossMax: 0.15, // perda máxima do principal (qtd × preço médio) por posição; hard stop = o mais alto entre isto e a catástrofe
  catMax: 0.5, // teto da distância do stop de catástrofe: no máx. 50% abaixo da máxima (S1/S3 na proporção k/kcat)
});

export const params = (p = {}) => ({ ...ALLOC_DEFAULTS, ...(p ?? {}) });

// ── contas básicas ────────────────────────────────────────────────────────────────────────────────────────
export const sma = (xs, n, off = 0) => {
  const end = xs.length - off;
  if (n <= 0 || end < n) return null;
  let s = 0;
  for (let i = end - n; i < end; i++) s += xs[i];
  return s / n;
};

/** ATR simples de n dias sobre barras { h, l, c } (true range com o fechamento anterior). */
export function atrOf(daily, n = 20) {
  if (!daily || daily.length < n + 1) return null;
  let s = 0;
  for (let i = daily.length - n; i < daily.length; i++) {
    const { h, l } = daily[i];
    const pc = daily[i - 1].c;
    s += Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  }
  return s / n;
}

/** Último fundo confirmado (pivô) em fechamentos: menor que os k anteriores e os k seguintes. */
export function pivotLow(closes, k = 3) {
  for (let i = closes.length - 1 - k; i >= k; i--) {
    const x = closes[i];
    let ok = true;
    for (let j = 1; j <= k && ok; j++) ok = x < closes[i - j] && x < closes[i + j];
    if (ok) return x;
  }
  return null;
}

/** Fator de queda da carteira desde o topo. */
export const fDd = (dd) =>
  !fin(dd) ? 1 : dd <= 0.05 ? 1 : dd <= 0.1 ? 0.7 : dd <= 0.15 ? 0.4 : 0.2;

/**
 * Regime pelo índice: acima da MM200 (com histerese) e MM200 subindo (contra 20 pregões atrás).
 * prev = estado anterior { above } para a histerese. f = 1 (os dois), 0,5 (um), 0,25 (nenhum).
 */
export function regimeOf(closes, prev = null, hyst = 0.01) {
  const m = sma(closes ?? [], 200);
  const m20 = sma(closes ?? [], 200, 20);
  if (!fin(m) || !fin(m20)) return null;
  const c = closes.at(-1);
  const wasAbove = prev?.above ?? c > m;
  const above = wasAbove ? c >= m * (1 - hyst) : c > m * (1 + hyst);
  const slope = m > m20;
  return { above, slope, close: c, mma: m, f: above && slope ? 1 : above || slope ? 0.5 : 0.25 };
}

/** Retornos diários alinhados (últimos `days`) a partir de history { sym: { dates, close } }. */
function alignedReturns(history, syms, days) {
  const sets = syms.map((s) => history?.[s]);
  if (sets.some((h) => !h?.dates?.length)) return null;
  const maps = sets.map((h) => new Map(h.dates.map((d, i) => [d, h.close[i]])));
  const dates = sets[0].dates.filter((d) => maps.every((m) => m.get(d) > 0)).slice(-(days + 1));
  if (dates.length < 21) return null;
  return syms.map((_, k) =>
    dates.slice(1).map((d, i) => maps[k].get(d) / maps[k].get(dates[i]) - 1),
  );
}

/**
 * Volatilidade anual da carteira √(wᵀΣw) com covariância encolhida para a diagonal (shrink),
 * e contribuição de cada posição ao risco (RC_i = w_i (Σw)_i / σ, somam σ).
 */
export function portfolioVol(weights, history, { days = 60, shrink = 0.3 } = {}) {
  const syms = Object.keys(weights).filter((s) => weights[s] > 0);
  if (!syms.length) return null;
  const R = alignedReturns(history, syms, days);
  if (!R) return null;
  const n = syms.length;
  const T = R[0].length;
  const mu = R.map((r) => r.reduce((a, b) => a + b, 0) / T);
  const S = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      let s = 0;
      for (let t = 0; t < T; t++) s += (R[i][t] - mu[i]) * (R[j][t] - mu[j]);
      const c = (s / (T - 1)) * 252;
      return i === j ? c : (1 - shrink) * c;
    }),
  );
  const w = syms.map((s) => weights[s]);
  const Sw = S.map((row) => row.reduce((a, x, j) => a + x * w[j], 0));
  const v = w.reduce((a, x, i) => a + x * Sw[i], 0);
  if (!(v > 0)) return null;
  const sigma = Math.sqrt(v);
  return { sigma, rc: Object.fromEntries(syms.map((s, i) => [s, (w[i] * Sw[i]) / sigma])) };
}

/** Beta do próprio ETF contra o SPY (já embute a alavancagem real); sem histórico → L × 1, "estimado". */
export function betaFor(history, sym, lever = null) {
  const b = pairBeta(history, sym, "SPY", 252);
  if (fin(b)) return { beta: b, est: false };
  if (fin(lever)) return { beta: lever, est: true };
  return { beta: 1, est: true };
}

// ── estado por ativo (persistido) e reconciliação pelas fotos do BTG ─────────────────────────────────────
/**
 * Estado novo de um ativo no início do monitoramento: âncora = quantidade da foto.
 * peak = máxima desde o monitoramento (não desde a compra: o app não sabe a data de entrada).
 */
export const freshAsset = (qty, price, now, date) => ({
  qref: qty,
  refAt: now,
  refDate: date,
  peak: price,
  reduced: 0,
  lastQty: qty,
  lv: {},
  stop: null, // { price, qty, at, state: "ativo" | "cruzou" | "cancelado" | "executado" }
  pend: null, // recomendação em curso { kind, qty, price, stage, status, steps, step, at, ver }
  ext: null, // alteração externa a resolver { delta, at }
  lastActDate: null,
  belowS3Since: null,
  log: [],
});

const tolOf = (q) => Math.max(0.01, Math.abs(q) * 0.05);
const pushLog = (st, msg, now) => ({
  ...st,
  log: [...(st.log ?? []), { at: now, msg }].slice(-40),
});

/**
 * Foto nova do BTG: compara a quantidade com a última vista. Redução que bate (±máx(0,01; 5%)) com a
 * recomendação pendente ou com o stop informado → "reconciliada (provável)" e conta como reduzido; senão →
 * alteração externa (o usuário atribui ou redefine). Aumento → pede nova referência. Nunca inventa fill.
 */
export function reconcile(st, qty, now, date, price = null) {
  if (!st || !fin(qty)) return st;
  const last = st.lastQty ?? qty;
  const delta = last - qty; // > 0 = vendeu
  if (Math.abs(delta) < 1e-9) return st;
  let s = { ...st, lastQty: qty };
  // compra da regra de volta: bate com a recomendação → menos "reduzido" e níveis recomeçam do preço de agora
  if (delta < 0 && s.pend?.kind === "buy" && Math.abs(-delta - s.pend.qty) <= tolOf(s.pend.qty)) {
    s = { ...s, reduced: Math.max(0, (s.reduced ?? 0) + delta), pend: { ...s.pend, status: "reconciliada" }, lastActDate: date, peak: fin(price) ? price : s.peak, lv: {}, refDate: date, belowS3Since: null }; // prettier-ignore
    return pushLog(s, `Foto: +${-delta} ações, bate com a volta recomendada (reconciliada, provável). Níveis recomeçam do preço de agora.`, now); // prettier-ignore
  }
  if (
    delta > 0 &&
    s.pend &&
    s.pend.kind === "sell" &&
    Math.abs(delta - s.pend.qty) <= tolOf(s.pend.qty)
  ) {
    s = { ...s, reduced: (s.reduced ?? 0) + delta, pend: { ...s.pend, status: "reconciliada" }, lastActDate: date }; // prettier-ignore
    return pushLog(
      s,
      `Foto: −${delta} ações, bate com a venda recomendada (reconciliada, provável).`,
      now,
    );
  }
  if (
    delta > 0 &&
    s.stop &&
    ["cruzou", "ativo"].includes(s.stop.state) &&
    Math.abs(delta - s.stop.qty) <= tolOf(s.stop.qty)
  ) {
    s = { ...s, reduced: (s.reduced ?? 0) + delta, stop: { ...s.stop, state: "executado" }, lastActDate: date }; // prettier-ignore
    return pushLog(
      s,
      `Foto: −${delta} ações, bate com o stop de catástrofe (stop executado, provável).`,
      now,
    );
  }
  s = { ...s, ext: { delta, at: now } };
  return pushLog(s, `Foto: ${delta > 0 ? "−" : "+"}${Math.abs(delta)} ações sem recomendação correspondente (alteração externa).`, now); // prettier-ignore
}

/** Usuário resolve uma alteração externa: "attr" = conta como redução; "ref" = nova referência (zera estágios). */
export function resolveExternal(st, how, qty, price, now, date) {
  if (!st?.ext) return st;
  if (how === "attr") return pushLog({ ...st, reduced: Math.max(0, (st.reduced ?? 0) + st.ext.delta), ext: null }, "Alteração atribuída aos estágios.", now); // prettier-ignore
  return pushLog({ ...freshAsset(qty, price, now, date), stop: st.stop, peak: Math.max(st.peak ?? price, price), log: st.log }, "Nova referência definida pelo usuário.", now); // prettier-ignore
}

// ── avaliação de uma posição ───────────────────────────────────────────────────────────────────────────────
/**
 * p: { sym, qty, price, value, daily: [{date,o,h,l,c}], h60: [fechamentos de 60 min já fechados],
 *      bench: { sym, closes }, inverse: bool, st, beta }
 * Devolve níveis (monotônicos), estágio atingido, emergência e a ordem sugerida (antes da consolidação).
 */
export function evalPosition(p, P, ctx) {
  const { sym, qty, price, daily = [], h60 = [], bench, inverse } = p;
  const st = p.st;
  const atr = atrOf(daily, P.atrN);
  const lastClose = daily.at(-1)?.c ?? null;
  const highs = daily.filter((r) => !st.refDate || r.date >= st.refDate).map((r) => r.h);
  const peak = Math.max(st.peak ?? price, price, ...(highs.length ? highs : [price]));
  const out = { sym, qty, price, atr, peak, lastClose, notes: [] };
  if (!fin(atr) || !fin(price)) {
    out.noData = true;
    out.notes.push("Sem histórico diário suficiente para o ATR: níveis indisponíveis.");
    return out;
  }
  // ETF muito volátil: k × ATR pode passar do próprio preço (nível negativo). Teto proporcional: o stop fica no
  // máximo catMax abaixo da máxima e S1/S3 na mesma proporção (k/kcat), mantendo a ordem S1 > S3 > stop.
  const lvl = (k) => peak - Math.min(k * atr, (k / P.kcat) * P.catMax * peak);
  const raw = { s1: lvl(P.k1), s3: lvl(P.k3), cat: lvl(P.kcat) };
  const lv = {};
  for (const k of ["s1", "s3", "cat"]) lv[k] = Math.max(st.lv?.[k] ?? -Infinity, raw[k]); // só sobem
  const closes = daily.map((r) => r.c);
  const mma50 = sma(closes, 50);
  const mm20h = sma(h60, 20);
  const mm20hPrev = sma(h60, 20, 1);
  const piv = pivotLow(h60.slice(0, -2), 3); // fundo confirmado antes das 2 últimas barras
  const two = (lvl) => fin(lvl) && h60.length >= 2 && h60.at(-1) < lvl && h60.at(-2) < lvl;
  const s1 =
    fin(lastClose) && lastClose < lv.s1 && fin(mm20h) && fin(mm20hPrev) && h60.at(-1) < mm20h && h60.at(-2) < mm20hPrev; // prettier-ignore
  const s2 = (fin(mma50) && fin(lastClose) && lastClose < mma50) || two(piv);
  const bm = bench?.closes ? sma(bench.closes, 200) : null;
  const bc = bench?.closes?.at(-1);
  const benchBad = fin(bm) && fin(bc) ? (inverse ? bc > bm : bc < bm) : false;
  const s3 = (fin(lastClose) && lastClose < lv.s3) || benchBad;
  const stage = s3 ? 3 : s2 ? 2 : s1 ? 1 : 0;
  out.benchBad = benchBad;
  out.h60Up = fin(mm20h) && fin(mm20hPrev) && h60.length >= 2 && h60.at(-1) > mm20h && h60.at(-2) > mm20hPrev; // prettier-ignore
  Object.assign(out, { lv, mma50, mm20h, pivot: piv, stage, why: whyOf({ s1, s2, s3, lastClose, lv, mma50, piv, benchBad, bench }) }); // prettier-ignore
  // emergência: preço abaixo do stop sem stop ativo informado, ou abaixo de S3 há ≥ emergMin minutos
  const below15 = st.belowS3Since && ctx.now - st.belowS3Since >= P.emergMin * 60_000;
  const noStop = !st.stop || st.stop.state === "cancelado";
  // limite de perda do principal (por posição ou da carteira); depois de um resgate, o principal passa a ser o preço
  // do resgate. Hard stop = o mais alto entre a catástrofe e esse limite.
  const L = fin(st.lossMax) && st.lossMax > 0 ? st.lossMax : P.lossMax;
  const base = fin(st.rescue?.base) ? st.rescue.base : p.avg;
  const q0 = Math.floor(qty + 1e-9);
  const pStop = fin(base) && base > 0 && L > 0 && q0 > 0 ? base * (1 - L) + exitCost(q0, base * (1 - L)).total / q0 : null; // prettier-ignore
  const rescueAt = price * (1 - L) + (q0 > 0 ? exitCost(q0, price * (1 - L)).total / q0 : 0);
  out.loss = { L, own: fin(st.lossMax) && st.lossMax > 0, base, stop: pStop, rescued: !!st.rescue, breached: fin(pStop) && price <= pStop, rescueAt: Math.max(lv.cat, rescueAt) }; // prettier-ignore
  out.hard = Math.max(lv.cat, pStop ?? -Infinity);
  out.emergency = (price <= lv.cat && noStop) || !!below15 || ctx.ddCrit;
  out.emergencyWhy = price <= lv.cat && noStop ? "preço abaixo do nível de catástrofe sem stop na corretora" : below15 ? `preço abaixo de S3 há mais de ${P.emergMin} min` : ctx.ddCrit ? "queda da carteira acima do limite crítico" : null; // prettier-ignore
  out.crossed = !!(st.stop && st.stop.state === "ativo" && !st.stop.ok && price <= st.stop.price);
  return out;
}

function whyOf({ s1, s2, s3, lastClose, lv, mma50, piv, benchBad, bench }) {
  if (s3)
    return benchBad
      ? `S3: o índice de referência (${bench?.sym}) fechou do lado errado da média de 200 dias`
      : `S3: fechou em ${lastClose?.toFixed(2)}, abaixo do nível de invalidação ${lv.s3.toFixed(2)}`;
  if (s2)
    return fin(mma50) && lastClose < mma50
      ? `S2: fechou abaixo da média de 50 dias (${mma50.toFixed(2)})`
      : `S2: 2 barras de 60 min fecharam abaixo do último fundo (${piv?.toFixed(2)})`;
  if (s1) return `S1: fechou abaixo de ${lv.s1.toFixed(2)} e perdeu a média de 60 min por 2 barras`;
  return null;
}

/**
 * Regra de volta (F4): depois de reduzir, volta quando a tendência se recompõe — fechamento acima da MM50 diária,
 * 2 barras de 60 min fechadas acima da MM20 de 60 min, índice do ETF do lado certo da MM200, regime ≥ 0,5 e fora da
 * pausa. Tamanho = menor entre o que foi reduzido, a folga de exposição, o caixa e o risco até o stop novo.
 */
export function reentryOk(ev, reg) {
  const st = ev.st;
  if (ev.noData || !(st?.reduced > 0) || ev.paused) return false;
  return (
    fin(ev.mma50) && fin(ev.lastClose) && ev.lastClose > ev.mma50 && !!ev.h60Up && !ev.benchBad && (reg?.f ?? 1) >= 0.5 && ev.stage === 0 // prettier-ignore
  );
}
/** Stop de catástrofe de uma posição nova (máxima = preço de agora). */
export const freshCat = (price, atr, P) => price - Math.min(P.kcat * atr, P.catMax * price);

/** Quantidade da ordem do estágio: meta acumulada − já reduzido, limitada à posição (nunca % do que restou). */
export function stageOrder(stage, st, qty, P, { single = false } = {}) {
  if (!stage) return 0;
  if (stage === 3 || (single && stage >= 2)) return Math.max(0, qty);
  if (single) return 0;
  const target = Math.floor(P.stages[stage - 1] * st.qref + 1e-9);
  return Math.max(0, Math.min(target - (st.reduced ?? 0), qty));
}

/** Fora do pregão regular o BTG só aceita quantidade inteira. */
export const sessionQty = (q, regular) =>
  regular ? Math.round(q * 1e6) / 1e6 : Math.floor(q + 1e-9);

/** Economia de juntar duas reduções numa ordem só (tabela real). */
export const savedByMerging = (q1, q2, price) =>
  q1 > 0 && q2 > 0
    ? exitCost(q1, price).total + exitCost(q2, price).total - exitCost(q1 + q2, price).total
    : 0;

// ── política completa ─────────────────────────────────────────────────────────────────────────────────────
const RANK = { verificar: 1, emergencia: 2, limite: 2.5, semprotecao: 3, s3: 4, s2: 5, s1: 6, exposicao: 7, colocarstop: 8, ajustarstop: 9, recompor: 10 }; // prettier-ignore

/**
 * input: { positions: [p], equity, cash, history, regimeCloses, regimePrev, peakEquity, now, date,
 *          regular (pregão regular?), window (janela de comando do BTG aberta?), params, levers: { sym: L } }
 * Devolve { exp, rows, actions, calm } — actions já consolidadas (uma decisão por ativo, por prioridade).
 */
export function runAlloc(input) {
  const P = params(input.params);
  const { positions = [], equity, history, now, regular } = input;
  const dd = fin(input.peakEquity) && input.peakEquity > 0 && fin(equity) ? Math.max(0, 1 - equity / input.peakEquity) : 0; // prettier-ignore
  const ddCrit = dd >= P.ddCrit;
  // 1) exposição
  const weights = {};
  const betas = {};
  let E = 0;
  for (const p of positions) {
    const w = equity > 0 ? p.value / equity : 0;
    weights[p.sym] = w;
    betas[p.sym] = betaFor(history, p.sym, input.levers?.[p.sym]);
    E += w * betas[p.sym].beta;
  }
  const reg = regimeOf(input.regimeCloses, input.regimePrev, P.hyst);
  const vol = portfolioVol(weights, history);
  const fR = reg?.f ?? 1;
  const fD = fDd(dd);
  const fV = vol ? Math.min(1, P.sigmaMeta / vol.sigma) : 1;
  const Estar = P.Emax * fR * fD * fV;
  const binding = fV < Math.min(fR, fD) ? "vol" : "beta";
  const exp = { E, Estar, band: P.band, fR, fD, fV, dd, reg, sigma: vol?.sigma ?? null, rc: vol?.rc ?? {}, binding, betas }; // prettier-ignore

  // 2–4) posições
  const lotQ = (price) => minLot("sell", price, P.cmax)?.qty ?? Infinity;
  const rows = positions.map((p) => {
    const ev = evalPosition(p, P, { now, ddCrit });
    const st = p.st;
    const single = fin(p.price) && Math.floor(0.5 * st.qref) < lotQ(p.price);
    ev.single = single;
    ev.beta = betas[p.sym];
    ev.weight = weights[p.sym];
    ev.paused = !!st.lastActDate && tradingDaysSince(p.daily, st.lastActDate) < P.pauseDays;
    ev.st = st;
    ev.avg = fin(p.avg) ? p.avg : null;
    ev.ladder = ladderOf(ev, ev.avg, P);
    ev.add = addOf(ev, { exp, equity, cash: input.cash, P, avg: ev.avg });
    return ev;
  });

  const acts = [];
  for (const r of rows) {
    const st = r.st;
    if (r.noData) continue;
    const pendOpen =
      st.pend &&
      !["reconciliada", "descartada"].includes(st.pend.status) &&
      !(now - (st.pend.at ?? now) > 3 * 864e5); // vence em 3 dias sem foto
    if (st.stop?.state === "cruzou" || r.crossed) {
      acts.push({ sym: r.sym, kind: "verificar", rank: RANK.verificar, title: "Conferir o stop no BTG", why: `O preço (${r.price.toFixed(2)}) passou do seu stop (${st.stop.price.toFixed(2)}). A ordem pode ter executado. Confira no BTG antes de qualquer outra venda.` }); // prettier-ignore
      continue;
    }
    if (st.stop?.state === "cancelado" && r.qty > 0) {
      acts.push({ sym: r.sym, kind: "semprotecao", rank: RANK.semprotecao, title: "SEM PROTEÇÃO: digite o stop de novo", price: round2(r.loss.breached ? r.loss.rescueAt : r.hard), qty: sessionQty(r.qty, false), why: "Você cancelou o stop e ainda não informou o novo. Se o preço desabar, nada sai sozinho." }); // prettier-ignore
      continue;
    }
    if (pendOpen) continue; // recomendação em curso: não duplica
    if (r.loss?.breached && !r.emergency) {
      // limite de perda do principal atingido: zerar OU stop de resgate (o usuário escolhe)
      const a = sellAct(r, "limite", sessionQty(r.qty, regular), P, regular);
      const rq = Math.floor(r.qty + 1e-9);
      a.title = "Limite de perda atingido";
      a.why = `O preço (${r.price.toFixed(2)}) passou do seu limite de perda de ${(r.loss.L * 100).toFixed(0)}% do principal (stop em ${r.loss.stop.toFixed(2)}${r.loss.rescued ? ", contando do resgate" : ""}). Escolha: zerar agora, ou colocar um stop de resgate ${(r.loss.L * 100).toFixed(0)}% abaixo de agora (US$ ${r.loss.rescueAt.toFixed(2)}), aceitando que o principal passa a ser o preço de hoje.`; // prettier-ignore
      a.rescue = { price: round2(r.loss.rescueAt), qty: rq, base: round2(r.price) };
      acts.push(a);
      continue;
    }
    let stage = r.stage;
    let kind = stage ? `s${stage}` : null;
    if (r.emergency) kind = "emergencia";
    let q = 0;
    if (kind === "emergencia") q = r.qty;
    else if (stage && (stage === 3 || !r.paused))
      q = stageOrder(stage, st, r.qty, P, { single: r.single });
    q = sessionQty(q, regular);
    if (q > 0 && kind !== "emergencia" && stage < 3) {
      // lote mínimo só para reduções parciais
      if (fixedShare("sell", q, r.price) > P.cmax) {
        const nextLvl =
          stage === 1 ? (fin(r.mma50) ? Math.min(r.mma50, r.price) : r.lv.s3) : r.lv.s3;
        const d = Math.max(0, (r.price - nextLvl) / r.price);
        const nextQ = Math.max(0, stageOrder(stage + 1, st, r.qty, P) - q);
        const saved = savedByMerging(q, nextQ, r.price);
        r.urgency = { exposure: q * r.price * d, saved, k: P.kUrg };
        if (!(q * r.price * d > P.kUrg * saved)) {
          r.notes.push(`${kind.toUpperCase()} atingido, mas a ordem (US$ ${(q * r.price).toFixed(0)}) é pequena e juntar com o próximo estágio economiza US$ ${saved.toFixed(2)}: acumular.`); // prettier-ignore
          q = 0;
        }
      }
    }
    if (q > 0) acts.push(sellAct(r, kind, q, P, regular));
  }

  // exposição acima da banda: corta até a BORDA, depois das vendas de estágio
  const cutBeta = acts.reduce((a, x) => a + (x.side === "sell" ? (x.qty * rowOf(rows, x.sym).price * betas[x.sym].beta) / equity : 0), 0); // prettier-ignore
  let excess = E - cutBeta - (Estar + P.band);
  exp.excess = Math.max(0, E - (Estar + P.band));
  if (excess > 1e-6 && equity > 0) {
    const order = rows
      .filter(
        (r) =>
          !r.noData &&
          r.qty > 0 &&
          !r.paused &&
          !acts.some((a) => a.sym === r.sym && a.rank <= RANK.s3),
      )
      .sort((a, b) =>
        binding === "vol" ? (exp.rc[b.sym] ?? 0) - (exp.rc[a.sym] ?? 0) : b.beta.beta - a.beta.beta,
      );
    for (const r of order) {
      if (excess <= 1e-6) break;
      const have = acts.find((a) => a.sym === r.sym && a.side === "sell");
      const left = r.qty - (have?.qty ?? 0);
      const needUsd = (excess * equity) / r.beta.beta;
      let q = sessionQty(Math.min(left, Math.ceil(needUsd / r.price)), regular);
      if (q <= 0) continue;
      if (!have && fixedShare("sell", q, r.price) > P.cmax) {
        const lot = lotQ(r.price);
        if (lot <= left) q = sessionQty(lot, regular);
        else continue;
      }
      excess -= (q * r.price * r.beta.beta) / equity;
      if (have) {
        have.qty = sessionQty(Math.min(r.qty, have.qty + q), regular);
        have.why += ` + exposição acima da banda (−${q} ações).`;
        have.value = have.qty * r.price;
        have.cost = exitCost(have.qty, r.price).total;
      } else acts.push(sellAct(r, "exposicao", q, P, regular));
    }
  }

  // recomposição (F4): desligada por padrão
  if (P.recompose && fin(input.cash) && input.cash > 0 && E < Estar - P.band) {
    let cash = input.cash;
    let room = (Estar - P.band - E) * equity;
    for (const r of rows) {
      if (!reentryOk(r, reg) || acts.some((a) => a.sym === r.sym)) continue;
      const st = r.st;
      const cat = freshCat(r.price, r.atr, P);
      const riskQ = (P.r * equity) / Math.max(1e-9, r.price - cat);
      const q = Math.floor(Math.min(room / (r.beta.beta * r.price), riskQ, cash / r.price, st.reduced)); // prettier-ignore
      if (q <= 0 || q * r.price < (minLot("buy", r.price, P.cmax)?.value ?? Infinity)) continue;
      cash -= q * r.price;
      room -= q * r.price * r.beta.beta;
      const total = Math.floor(r.qty + q + 1e-9);
      const stopOn = st.stop && st.stop.state === "ativo";
      const steps = [`Compre ${q} ações (limitada perto de US$ ${r.price.toFixed(2)})`];
      if (stopOn) steps.push(`Cancele o stop antigo de ${st.stop.qty} ações`);
      steps.push(`Digite um stop novo de ${total} ações em US$ ${round2(cat).toFixed(2)} (GTC)`);
      acts.push({ sym: r.sym, kind: "recompor", rank: RANK.recompor, side: "buy", title: r.qty > 0 ? "Voltar (recompor)" : "Voltar a comprar", qty: q, price: round2(r.price), value: q * r.price, cost: exitCost(-q, r.price).total, stopPrice: round2(cat), restopQty: total, why: `A tendência se recompôs: fechou acima da média de 50 dias, 2 barras de 60 min acima da média de 20, índice acima da MM200 e regime ≥ 0,5. Recompra até o que foi reduzido (${st.reduced}), dentro da folga de exposição e com risco até o stop ≤ ${(P.r * 100).toFixed(0)}% do patrimônio.`, steps }); // prettier-ignore
    }
  }

  // stops: colocar / ajustar (quando não há venda no ativo; a venda já inclui o protocolo do stop)
  for (const r of rows) {
    if (r.noData || r.qty <= 0 || acts.some((a) => a.sym === r.sym)) continue;
    const st = r.st;
    const want = round2(r.hard);
    if (want >= r.price) continue; // stop acima do preço seria executado na hora: o limite/emergência cuida
    // com a escada, o hard stop cobre só o que não está nos degraus armados (soma = posição)
    const wantQ = r.ladder ? r.ladder.hard.qty : Math.floor(r.qty + 1e-9);
    if (wantQ <= 0) continue;
    if (!st.stop || ["executado", "cancelado"].includes(st.stop.state))
      acts.push({ sym: r.sym, kind: "colocarstop", rank: RANK.colocarstop, side: "stop", title: "Colocar stop de catástrofe", price: want, qty: wantQ, why: `Ordem stop GTC de ${wantQ} ações em US$ ${want.toFixed(2)} (máxima − ${P.kcat} ATR). Protege a posição 24 h, inclusive de madrugada.` }); // prettier-ignore
    else if (Math.abs(st.stop.qty - wantQ) > 1e-6 || want - st.stop.price >= P.stopStep * r.atr)
      acts.push({ sym: r.sym, kind: "ajustarstop", rank: RANK.ajustarstop, side: "stop", title: "Subir/ajustar o stop", price: Math.max(want, st.stop.price), qty: wantQ, steps: ["Cancele o stop atual no BTG", `Digite um stop novo de ${wantQ} ações em US$ ${Math.max(want, st.stop.price).toFixed(2)} (GTC)`], why: Math.abs(st.stop.qty - wantQ) > 1e-6 ? `A quantidade do stop (${st.stop.qty}) não bate com a posição (${wantQ}): se disparar, o BTG rejeita a ordem.` : `O nível de proteção subiu ${((want - st.stop.price) / r.atr).toFixed(1)} ATR.` }); // prettier-ignore
  }

  acts.sort((a, b) => a.rank - b.rank || (b.value ?? 0) - (a.value ?? 0));
  for (const a of acts) a.ver = ALLOC_VERSION;
  const calm = !acts.length;
  return { exp, rows, actions: acts, calm, params: P };
}

const round2 = (x) => Math.round(x * 100) / 100;
const rowOf = (rows, sym) => rows.find((r) => r.sym === sym);

function sellAct(r, kind, q, P, regular) {
  const st = r.st;
  const total = kind === "emergencia" || kind === "s3" || q >= r.qty - 1e-9;
  const stopOn = st.stop && st.stop.state === "ativo";
  const left = Math.floor(r.qty - q + 1e-9);
  const steps = [];
  if (stopOn)
    steps.push(
      `Cancele o stop de ${st.stop.qty} ações no BTG (senão ele bloqueia a venda ou é rejeitado depois)`,
    );
  steps.push(`Venda ${q} ações${regular ? "" : " (fora do pregão: só quantidade inteira)"}`);
  if (!total && left > 0)
    steps.push(`Digite um stop novo de ${left} ações em US$ ${round2(r.hard).toFixed(2)} (GTC)`);
  const frac = !regular && total ? r.qty - Math.floor(r.qty + 1e-9) : 0;
  return {
    sym: r.sym,
    kind,
    rank: RANK[kind] ?? 7,
    side: "sell",
    title:
      kind === "emergencia"
        ? "⚠ Emergência: zerar"
        : kind === "exposicao"
          ? "Reduzir exposição"
          : `Reduzir (${kind.toUpperCase()})`,
    qty: q,
    price: round2(r.price),
    value: q * r.price,
    cost: exitCost(q, r.price).total,
    why:
      kind === "emergencia"
        ? `Emergência: ${r.emergencyWhy}. Sem filtro de custo.`
        : kind === "exposicao"
          ? "A carteira está acima da exposição-alvo + banda: corta até a borda da banda."
          : r.single && total && kind !== "s3"
            ? `${r.why}. Posição pequena: estágio único (metade não chega ao lote mínimo), vende tudo numa ordem só.`
            : r.why,
    steps,
    restopQty: !total && left > 0 ? left : 0,
    stopPrice: round2(r.hard),
    fracLeft: frac > 1e-6 ? frac : 0,
    stage: kind.startsWith("s") ? Number(kind[1]) : null,
    emergency: kind === "emergencia",
    paramsVer: P,
  };
}

/** Pregões desde a data (pelas datas das barras diárias). */
export function tradingDaysSince(daily, date) {
  if (!date || !daily?.length) return Infinity;
  return daily.filter((r) => r.date > date).length;
}

/** Janela de comando do BTG: 06:00–20:00 de Brasília. */
export function brtClock(ms) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) // prettier-ignore
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return Number(p.hour) * 60 + Number(p.minute);
}
export const commandWindow = (ms) => {
  const m = brtClock(ms);
  return m >= 360 && m < 1200;
};
/** Bloco do momento (horário de Brasília): abertura 06–09:30, pregão, antes de fechar 18:30–20, noite. */
export function momentOf(ms, regular) {
  const m = brtClock(ms);
  if (m < 360 || m >= 1200) return "noite";
  if (m >= 1110) return "fechar";
  if (regular) return "pregao";
  return m < 690 ? "abertura" : "pregao";
}

/** Cenários de perda se o stop disparar (nunca "perda máxima": gap não tem limite). */
export function stopScenarios(qty, stopPrice, price, slipBp = 5) {
  if (!(qty > 0) || !fin(stopPrice) || !fin(price)) return null;
  const at = (fill) => qty * (fill - price) - exitCost(qty, fill).total;
  const s = slipBp / 1e4;
  return {
    atStop: at(stopPrice),
    slip2: at(stopPrice * (1 - 2 * s)),
    slip3: at(stopPrice * (1 - 3 * s)),
    gap: at(stopPrice * 0.9), // gap severo: 10% abaixo do stop (ilustrativo)
  };
}

/**
 * Atualiza o estado persistido de um ativo depois de uma avaliação: máxima, níveis (só sobem), tempo abaixo de
 * S3 (para a emergência de 15 min) e stop cruzado pela cotação (vira "cruzou" até o usuário conferir no BTG).
 */
export function advance(st, ev, now) {
  if (!st || !ev || ev.noData) return st;
  const s = {
    ...st,
    peak: Math.max(st.peak ?? ev.peak, ev.peak),
    lv: { ...(st.lv ?? {}), ...ev.lv },
  };
  s.hard = fin(ev.hard) ? round2(ev.hard) : null; // hard stop de agora (o push com o app fechado usa)
  s.pstop = fin(ev.loss?.stop) ? round2(ev.loss.stop) : null;
  if (ev.ladder) s.ld = Object.fromEntries(ev.ladder.steps.map((x) => [x.n, Math.max(st.ld?.[x.n] ?? -Infinity, x.price)])); // prettier-ignore
  s.belowS3Since = ev.price < ev.lv.s3 ? (st.belowS3Since ?? now) : null;
  if (s.stop?.ok && ev.price > s.stop.price) s.stop = { ...s.stop, ok: false }; // voltou acima: vigia de novo
  if (s.stop?.state === "ativo" && !s.stop.ok && ev.price <= s.stop.price)
    s.stop = { ...s.stop, state: "cruzou", crossedAt: now };
  return s;
}

/** Ações do usuário sobre o estado (puras): informar stop, confirmar passos, conferir stop, descartar. */
export function userAction(st, act, data = {}, now = Date.now(), date = null) {
  if (!st) return st;
  switch (act) {
    case "stop-set": // usuário informa o stop que está no BTG
      return pushLog({ ...st, stop: { price: +data.price, qty: +data.qty, at: now, state: "ativo" } }, `Stop informado: ${data.qty} ações em US$ ${(+data.price).toFixed(2)}.`, now); // prettier-ignore
    case "ladder-set": // usuário digitou o degrau n da escada no BTG
      return pushLog({ ...st, lad: { ...(st.lad ?? {}), [data.n]: { price: +data.price, qty: +data.qty, at: now, state: "ativo" } } }, `Degrau ${data.n} informado: ${data.qty} ações em US$ ${(+data.price).toFixed(2)}.`, now); // prettier-ignore
    case "ladder-clear": {
      // cancelou no BTG ou executou: tira o degrau do livro
      const lad = { ...(st.lad ?? {}) };
      delete lad[data.n];
      return pushLog({ ...st, lad }, `Degrau ${data.n} retirado do livro.`, now);
    }
    case "rescue": // escolheu o stop de resgate: o principal passa a ser o preço de agora
      return pushLog({ ...st, rescue: { base: +data.base, at: now }, stop: { price: +data.price, qty: +data.qty, at: now, state: "ativo" } }, `Stop de resgate: ${data.qty} ações em US$ ${(+data.price).toFixed(2)} (principal = US$ ${(+data.base).toFixed(2)}).`, now); // prettier-ignore
    case "loss-set": // limite de perda da posição (vazio = o da carteira)
      return { ...st, lossMax: fin(+data.L) && +data.L > 0 ? +data.L : null };
    case "stop-clear":
      return st.stop ? pushLog({ ...st, stop: null }, "Hard stop retirado do livro.", now) : st;
    case "stop-cancel":
      return st.stop ? pushLog({ ...st, stop: { ...st.stop, state: "cancelado", at: now } }, "Stop cancelado no BTG.", now) : st; // prettier-ignore
    case "stop-hit": // conferiu: o stop executou
      return pushLog({ ...st, stop: { ...st.stop, state: "executado", at: now }, lastActDate: date }, "Conferido: stop executado no BTG.", now); // prettier-ignore
    case "stop-ok": // conferiu: não executou, segue ativo
      return pushLog(
        { ...st, stop: { ...st.stop, state: "ativo", ok: true, at: now } }, // não volta a pedir conferência enquanto o preço seguir abaixo
        "Conferido: stop segue ativo.",
        now,
      );
    case "pend": // recomendação aprovada (copiou os números)
      return pushLog({ ...st, pend: { ...data, status: "aprovada", at: now } }, `Aprovada: ${data.title} (${data.qty}).`, now); // prettier-ignore
    case "informed": // usuário informa que executou (manual; a foto confirma depois)
      return st.pend ? pushLog({ ...st, pend: { ...st.pend, status: "informada", fill: fin(+data.fill) ? +data.fill : null }, lastActDate: date }, `Informada execução manual${fin(+data.fill) ? ` a US$ ${(+data.fill).toFixed(2)}` : ""}.`, now) : st; // prettier-ignore
    case "drop":
      return st.pend ? pushLog({ ...st, pend: { ...st.pend, status: "descartada" } }, "Recomendação descartada.", now) : st; // prettier-ignore
    default:
      return st;
  }
}
