// Motor Intraday V1 — estrutura de 5 min (seção 3.1): pivôs de fundo/topo e escada. Compartilhado por M2 (tendência)
// e M3 (deterioração (b)). Puro; teste tests/ix-struct.test.js.
//
// Regras (spec V1):
// - pivô de fundo em t: low[t] < low[t−1] e low[t] <= low[t+1]; só existe após o fechamento de t+1; os três candles
//   completos, consecutivos e sem paralisação entre eles. Topo espelhado: high[t] > high[t−1] e high[t] >= high[t+1];
// - topo entre dois fundos = maior máxima dos candles de 5 min do 1º ao 2º fundo, incluindo ambos;
// - escada = exatamente três candles completos e consecutivos C1, C2, C3 com lows e highs estritamente crescentes e
//   close(C3) > high(C1); nível = low(C1). Escada de baixa espelhada (nível = high(C1));
// - último fundo ascendente (M3 b) = o pivô de fundo confirmado mais recente que seja mais alto que o pivô de fundo
//   confirmado anterior, dentro da sessão.
import { haltIn } from "./ix-clock.js";

/** Estado da estrutura de uma sessão. */
export function makeStruct() {
  return { fives: new Map(), lowPiv: [], highPiv: [] };
}

/** Três blocos k−2, k−1, k completos e sem paralisação entre eles (a fita diz onde houve paralisação). */
export function tripleOk(st, tape, k) {
  const a = st.fives.get(k - 2);
  const b = st.fives.get(k - 1);
  const c = st.fives.get(k);
  if (!a?.complete || !b?.complete || !c?.complete) return null;
  if (haltIn(tape, 5 * (k - 2) - 4, 5 * k)) return null;
  return [a, b, c];
}

/**
 * Registra o candle de 5 min do bloco k (completo ou não; vindo de fiveOf) e confirma o pivô do bloco k−1, se houver.
 * Devolve { low, high } com o pivô confirmado agora (ou null): { k, t, level, confirmedK, confirmedT }.
 */
export function onFive(st, tape, c5) {
  st.fives.set(c5.k, c5);
  const out = { low: null, high: null };
  const tri = tripleOk(st, tape, c5.k);
  if (!tri) return out;
  const [a, b, c] = tri;
  if (b.l < a.l && b.l <= c.l) {
    out.low = { k: b.k, t: b.t, level: b.l, confirmedK: c.k, confirmedT: c.t };
    st.lowPiv.push(out.low);
  }
  if (b.h > a.h && b.h >= c.h) {
    out.high = { k: b.k, t: b.t, level: b.h, confirmedK: c.k, confirmedT: c.t };
    st.highPiv.push(out.high);
  }
  return out;
}

/** Maior máxima (side "up") ou menor mínima ("down") dos candles de 5 min de kA a kB, inclusive. */
export function extremeBetween(st, kA, kB, side = "up") {
  let x = side === "up" ? -Infinity : Infinity;
  let complete = true;
  for (let k = kA; k <= kB; k++) {
    const f = st.fives.get(k);
    if (!f) {
      complete = false;
      continue;
    }
    if (!f.complete) complete = false;
    x = side === "up" ? Math.max(x, f.h) : Math.min(x, f.l);
  }
  return { level: Number.isFinite(x) ? x : null, complete };
}

/**
 * Escada que termina no bloco k. side "up": lows e highs estritamente crescentes e close(C3) > high(C1), nível =
 * low(C1); "down": espelho (lows e highs decrescentes, close(C3) < low(C1), nível = high(C1)).
 */
export function escadaAt(st, tape, k, side = "up") {
  const tri = tripleOk(st, tape, k);
  if (!tri) return { ok: false, why: "triade_incompleta" };
  const [c1, c2, c3] = tri;
  const ok =
    side === "up"
      ? c1.l < c2.l && c2.l < c3.l && c1.h < c2.h && c2.h < c3.h && c3.c > c1.h
      : c1.h > c2.h && c2.h > c3.h && c1.l > c2.l && c2.l > c3.l && c3.c < c1.l;
  return ok
    ? { ok: true, level: side === "up" ? c1.l : c1.h, k1: c1.k, k3: c3.k, t: c3.t }
    : { ok: false, why: "regra" };
}

/** Último fundo ascendente (M3 b): pivô de fundo mais recente acima do pivô de fundo anterior; null se não houver. */
export function lastAscendingLow(st) {
  for (let i = st.lowPiv.length - 1; i >= 1; i--)
    if (st.lowPiv[i].level > st.lowPiv[i - 1].level) return st.lowPiv[i];
  return null;
}
