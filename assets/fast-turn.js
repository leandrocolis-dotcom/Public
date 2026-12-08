// Virada rápida do pêndulo (puro, sem DOM). Pedido do usuário (08/12/2026): "o pêndulo avisa bem atrasado a
// virada de regime". Diagnóstico no diário de assertividade (14.435 pontos de 5 min): a NOTA não atrasa (pico da
// correlação com o SPY em 0 min), o atraso está nos GATILHOS. A troca de faixa chega 90 min depois do extremo do
// SPY e o radar (⚠/‼, médias de 15/60 min + t + força) chega 55–65 min depois. Isso não é melhor que avisar num
// horário sorteado (60 min). Este detector tira as médias e as confirmações: zigue-zague na nota CRUA, com os
// limites medidos no ruído do momento.
//
// Regra (por ponto, na ordem do tempo):
//  • σ = desvio absoluto mediano das variações das últimas 36 leituras × 1,4826 (piso 1 ponto);
//  • perna = do pivô anterior ao extremo de agora; só vale com ≥ max(LEG_MIN, LEG_SIG·σ) pontos;
//  • virada = a nota volta ≥ max(RET_MIN, RET_SIG·σ) pontos do extremo de uma perna que vale. O extremo vira o
//    pivô novo e a perna nova começa no sentido da volta;
//  • perna grande = ≥ BIG_LEG pontos (o estudo mostrou que, depois de perna grande, a volta curta costuma ser só
//    um recuo: ver HV2).
//
// Hipóteses registradas em 08/12/2026, ANTES de rodar no trecho de teste (último 1/3 dos pregões do diário).
// O treino (primeiros 2/3) foi usado para explorar: 33 combinações de parâmetros vistas (perna 3/4/6/8σ e mín.
// 10/15/20/25; volta 1,5/2/3σ), contam para superajuste. Parâmetros fixados: perna max(15, 4σ), volta max(5, 2σ),
// perna grande 20.
//  HV1 — virada rápida como gatilho de virada. Aprova se, no teste: (a) chega ≥ 15 min antes do radar ⚠ à virada
//        do SPY (mediana de minutos desde o extremo); (b) sobra ≥ 5 p.p. a mais do movimento que no radar ⚠;
//        (c) o SPY segue o sentido da virada em 30 min em ≥ 55% das vezes, com ≥ 20 eventos.
//  HV2 — recuo em perna grande = continuação. Depois de perna ≥ 20 pontos, a volta rápida é recuo: o SPY retoma
//        o sentido da perna em 30 min. Aprova se, no teste: (a) retoma em ≥ 60% com ≥ 20 eventos; (b) movimento
//        médio do SPY em 30 min no sentido da perna > 0; (c) bootstrap por pregão (2000 sorteios) de "retoma −
//        50%" com p < 0,05.
// Modo sombra: aprovar não vira ordem. Material educacional; não é recomendação de investimento.

export const FT = {
  SIG_N: 36,
  LEG_SIG: 4,
  LEG_MIN: 15,
  RET_SIG: 2,
  RET_MIN: 5,
  BIG_LEG: 20,
  FRESH: 30 * 60, // a virada de agora "vale" por 30 min (na tela e no aviso)
};

const median = (xs) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Ruído robusto das variações das últimas n leituras até i (inclusive), piso 1 ponto. */
export function sigmaAt(xs, i, n = FT.SIG_N) {
  const d = [];
  for (let k = Math.max(1, i - n + 1); k <= i; k++) d.push(Math.abs(xs[k] - xs[k - 1]));
  return Math.max(1, median(d) * 1.4826);
}

/**
 * Zigue-zague na nota crua. xs = notas em ordem do tempo. Devolve as viradas { i, dir, iExt, iPiv, leg, back,
 * sigma, big } (dir = sentido da volta: +1 rumo ao risco, −1 rumo à defesa).
 */
export function fastTurns(xs, o = FT) {
  const out = [];
  if (!xs || xs.length < 3) return out;
  let dir = 0;
  let piv = 0;
  let ext = 0;
  for (let i = 1; i < xs.length; i++) {
    const v = xs[i];
    const sd = sigmaAt(xs, i, o.SIG_N);
    const legMin = Math.max(o.LEG_MIN, o.LEG_SIG * sd);
    const retMin = Math.max(o.RET_MIN, o.RET_SIG * sd);
    if (dir === 0) {
      // primeira perna: o extremo mais distante do começo, em qualquer sentido
      if (Math.abs(v - xs[piv]) >= retMin) {
        dir = Math.sign(v - xs[piv]);
        ext = i;
      }
      continue;
    }
    if (dir * (v - xs[ext]) >= 0) {
      ext = i;
      continue;
    }
    const back = Math.abs(v - xs[ext]);
    if (back < retMin) continue;
    const leg = Math.abs(xs[ext] - xs[piv]);
    if (leg >= legMin) out.push({ i, dir: -dir, iExt: ext, iPiv: piv, leg, back, sigma: sd, big: leg >= o.BIG_LEG }); // prettier-ignore
    // a volta vira a perna nova (valendo ou não), a partir do extremo
    piv = ext;
    ext = i;
    dir = -dir;
  }
  return out;
}

/**
 * Leitura de agora numa trilha [{ t, score, px? }]: a última virada rápida se ainda fresca (≤ FRESH s), com o
 * que já andou desde ela. null sem virada fresca.
 */
export function fastTurnNow(pts, o = FT) {
  if (!pts?.length || pts.length < 4) return null;
  const xs = pts.map((p) => p.score);
  const ev = fastTurns(xs, o).at(-1);
  if (!ev) return null;
  const L = pts.length - 1;
  const tNow = pts[L].t;
  const tTurn = pts[ev.i].t;
  if (tNow - tTurn > o.FRESH) return null;
  const ext = pts[ev.iExt];
  const piv = pts[ev.iPiv];
  // se a nota já passou do extremo de novo, a virada desfez (o zigue-zague teria aberto outra perna)
  const moved = ev.dir * (xs[L] - ext.score);
  const pxExt = ext.px;
  const pxNow = pts[L].px;
  return {
    dir: ev.dir,
    big: ev.big,
    leg: Math.round(ev.leg),
    back: Math.round(moved),
    sigma: Math.round(ev.sigma * 10) / 10,
    t: tTurn,
    tExt: ext.t,
    extScore: ext.score,
    pivScore: piv.score,
    tPiv: piv.t,
    score: xs[L],
    minsSinceExt: Math.round((tNow - ext.t) / 60),
    pxRet: Number.isFinite(pxExt) && Number.isFinite(pxNow) && pxExt > 0 ? pxNow / pxExt - 1 : null,
  };
}
