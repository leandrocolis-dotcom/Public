// Carteira › Alocação: escada de stops por posição (pedido do usuário, 09/12/2026). Puro, sem DOM e sem rede.
// Três degraus de venda stop (20%, 30% e 50% da posição) que seguem a MÁXIMA a uma distância fixa em ATR: o preço
// sobe 10%, a escada sobe junto e a distância relativa se mantém. Um degrau só "arma" (vai para o BTG) quando o
// disparo dele já garante lucro acima do preço médio + custos; até lá a quantidade dele fica no hard stop
// (o stop de catástrofe do motor). Soma das quantidades = posição (o BTG rejeita venda maior que a posição).
// Linha "Comprar mais": recuo de addK ATR da máxima, só com tendência sã e folga de exposição/risco/caixa.
import { exitCost, minLot } from "./broker-costs.js";
import { fin } from "./num-util.js";

const r2 = (x) => Math.round(x * 100) / 100;

/** Divide a posição (inteira) nas frações dos degraus; o último fica com o resto. */
export function splitQty(Q, fr) {
  const q = Math.floor(Q + 1e-9);
  const out = fr.slice(0, -1).map((f) => Math.floor(f * q + 1e-9));
  out.push(Math.max(0, q - out.reduce((a, x) => a + x, 0)));
  return out;
}

/** Nível k ATR abaixo da máxima, com o mesmo teto proporcional do motor (k/kcat × catMax). */
export const trailAt = (peak, atr, k, P) =>
  peak - Math.min(k * atr, (k / P.kcat) * P.catMax * peak);

/** Máxima necessária para o nível k ATR chegar a `be` (preço em que o degrau arma). */
export function armPeak(be, atr, k, P) {
  const c = (k / P.kcat) * P.catMax;
  const p = be + k * atr;
  return k * atr <= c * p ? p : be / (1 - c);
}

/**
 * Escada de uma posição. r: linha avaliada pelo motor ({ qty, price, peak, atr, lv.cat, st }), avg = preço médio.
 * Devolve degraus { n, f, k, qty, price, armed, passed, be, armAt, gain }, hard { price, qty } e o total armado.
 */
export function ladderOf(r, avg, P) {
  if (r.noData || !(r.qty > 0) || !fin(r.atr) || !fin(r.peak) || !fin(r.lv?.cat)) return null;
  const ks = [P.lk1, P.lk2, P.lk3];
  const fr = [P.lf1, P.lf2, Math.max(0, 1 - P.lf1 - P.lf2)];
  const qs = splitQty(r.qty, fr);
  const prev = r.st?.ld ?? {};
  const hard = fin(r.hard) ? r.hard : r.lv.cat; // o mais alto entre catástrofe e limite de perda do principal
  const steps = ks.map((k, i) => {
    const n = i + 1;
    const qty = qs[i];
    const price = r2(Math.max(trailAt(r.peak, r.atr, k, P), prev[n] ?? -Infinity)); // só sobe
    const be = fin(avg) && avg > 0 && qty > 0 ? avg + exitCost(qty, price).total / qty : null;
    const armed = qty > 0 && be != null && price > hard && price >= be; // sem preço médio: tudo no hard stop
    const passed = armed && r.price <= price; // preço já abaixo do disparo: stop seria rejeitado, vender agora
    const gain = fin(avg) && qty > 0 ? qty * (price - avg) - exitCost(qty, price).total : null;
    const armAt = !armed && be != null && qty > 0 ? r2(armPeak(be, r.atr, k, P)) : null;
    return { n, f: fr[i], k, qty, price, armed, passed, be, armAt, gain };
  });
  const armedQty = steps.reduce((a, s) => a + (s.armed ? s.qty : 0), 0);
  const hq = Math.max(0, Math.floor(r.qty + 1e-9) - armedQty);
  const hgain = fin(avg) && hq > 0 ? hq * (hard - avg) - exitCost(hq, hard).total : null;
  return {
    steps,
    hard: { price: r2(hard), qty: hq, gain: hgain },
    armedQty,
    avg: fin(avg) ? avg : null,
  };
}

/**
 * Comprar mais (aumentar a posição de forma sustentável): limitada no recuo de addK ATR da máxima, só se a
 * tendência está sã (sem estágio, acima da MM50, índice do lado certo da MM200, regime ≥ 0,5) e há folga.
 * Tamanho = menor entre folga de exposição, risco até o hard stop ≤ r do patrimônio e caixa; abaixo do lote
 * mínimo de custo não compra.
 */
export function addOf(r, { exp, equity, cash, P, avg }) {
  if (r.noData || !fin(r.atr) || !fin(r.peak) || !fin(r.lv?.cat)) return null;
  const B = r2(Math.min(r.price, r.peak - P.addK * r.atr));
  const why = [];
  if (r.stage) why.push(`estágio S${r.stage} ativo`);
  if (r.emergency) why.push("emergência");
  if (!(fin(r.mma50) && fin(r.lastClose) && r.lastClose > r.mma50))
    why.push("abaixo da média de 50 dias");
  if (r.benchBad) why.push("índice abaixo da média de 200 dias");
  if ((exp?.reg?.f ?? 1) < 0.5) why.push("regime fraco");
  const beta = r.beta?.beta ?? 1;
  const roomUsd = Math.max(
    0,
    ((exp?.Estar ?? 0) - (exp?.band ?? 0) - (exp?.E ?? 0)) * (equity ?? 0),
  );
  if (!(roomUsd > 0)) why.push("exposição já no alvo");
  if (!(cash > 0)) why.push("sem caixa");
  const risk = B - (fin(r.hard) ? r.hard : r.lv.cat);
  if (!(risk > 0)) why.push("preço no hard stop");
  if (why.length) return { ok: false, price: B, qty: 0, why };
  const q = Math.floor(
    Math.min(roomUsd / (Math.abs(beta) * B), (P.r * equity) / risk, cash / B) + 1e-9,
  );
  const lot = minLot("buy", B, P.cmax)?.qty ?? Infinity;
  if (!(q > 0) || q < lot) return { ok: false, price: B, qty: 0, why: [`folga menor que o lote mínimo (${Number.isFinite(lot) ? lot : "–"} ações)`] }; // prettier-ignore
  const Q = Math.floor(r.qty + 1e-9);
  const newAvg = fin(avg) && Q + q > 0 ? (Q * avg + q * B) / (Q + q) : null;
  return { ok: true, price: B, qty: q, value: q * B, newAvg, now: B >= r.price, why: [] };
}

/** Situação de um stop informado × o alvo: ok / trocar / digitar / conferir (o preço passou do stop informado). */
export function bookStatus(cur, t, price, tol = 0) {
  if (!t || !(t.qty > 0)) return cur ? "cancelar" : "sem";
  if (!cur || !["ativo", "cruzou"].includes(cur.state)) return "digitar";
  if (cur.state === "cruzou" || (fin(price) && price <= cur.price)) return "conferir";
  const up = t.price - cur.price; // só pede para subir se subiu ≥ tol (cada troca = cancelar + digitar)
  return cur.qty === t.qty && up < Math.max(0.01, tol) ? "ok" : "trocar";
}
