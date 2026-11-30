// Aceleração unificada de um ativo (puro). Pedido do usuário em 30/11/2026: uma métrica só de velocidade, para
// entrar em quem está ganhando força antes da subida e sair na reversão. Substitui, na Watchlist, a leitura em
// quatro colunas (quadrante, força, momento, velocidade).
// Conta (barras em ordem, `c` = fechamentos; mesma conta em 60 min no estudo e em 5 min ao vivo, com janelas em barras):
//   σ  = desvio dos retornos de 1 barra nas últimas `vol` barras;
//   vS = inclinação (MQO) de ln(preço) nas últimas `fast` barras ÷ σ  (velocidade curta, em σ por barra);
//   vL = idem nas últimas `slow` barras                                   (velocidade da tendência);
//   acc = vS − vL                                                          (aceleração);
//   U  = 100 × tanh((vS + acc) ÷ 2)  → −100 a +100.
// Sinal: ENTRAR quando U cruza para cima de +ENTER (estava abaixo na barra anterior) com vS > 0;
// SAIR quando U < 0 (perdeu a velocidade = reversão) ou na barra limite. Parâmetros REGISTRADOS antes do estudo
// (scripts/accel-study.mjs); não ajustar pelo resultado. Material educacional; não é recomendação.

export const ACC = Object.freeze({ fast: 6, slow: 24, vol: 120, enter: 40, exit: 0, maxBars: 14 });

const fin = (x) => typeof x === "number" && Number.isFinite(x);

function slope(ys) {
  const n = ys.length;
  if (n < 3) return null;
  const mx = (n - 1) / 2;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (i - mx) * (ys[i] - my);
    sxx += (i - mx) ** 2;
  }
  return sxx > 0 ? sxy / sxx : null;
}

/** Leitura no índice i da série de fechamentos `c`. null sem barras suficientes. */
export function accelAt(c, i, p = ACC) {
  if (i < Math.max(p.slow, p.vol) || !(c[i] > 0)) return null;
  const r = [];
  for (let k = i - p.vol + 1; k <= i; k++)
    if (c[k] > 0 && c[k - 1] > 0) r.push(Math.log(c[k] / c[k - 1]));
  if (r.length < p.vol * 0.8) return null;
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  const sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1));
  if (!(sd > 0)) return null;
  const lg = (a, b) => c.slice(a, b + 1).map((x) => Math.log(x));
  const vS = slope(lg(i - p.fast + 1, i)) / sd;
  const vL = slope(lg(i - p.slow + 1, i)) / sd;
  if (!fin(vS) || !fin(vL)) return null;
  const acc = vS - vL;
  const U = 100 * Math.tanh((vS + acc) / 2);
  return { vS, vL, acc, U, sd };
}

/** Série de U para todos os índices (null onde não dá). */
export function accelSeries(c, p = ACC) {
  return c.map((_, i) => accelAt(c, i, p));
}

/**
 * Estado agora a partir das duas últimas leituras: "entrar" (cruzou +ENTER para cima), "segurar" (U ≥ 0 depois de
 * uma entrada ou acima de ENTER), "sair" (U < 0), "aguardar" (sem força).
 */
export function accelSignal(prev, now, p = ACC) {
  if (!now) return null;
  if (now.U >= p.enter && (prev?.U ?? -Infinity) < p.enter && now.vS > 0) return "entrar";
  if (now.U < p.exit) return prev && prev.U >= p.exit ? "sair" : "aguardar";
  return now.U >= p.enter ? "segurar" : "aguardar";
}
