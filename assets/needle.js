// Nota "agulha no palheiro" 0–10 (07/12/2026, pedido do usuário): achar quem está SUBINDO de forma firme hoje,
// sem andar de lado. Junta as variáveis do motor da Watchlist, cada parte 0–1:
//  I  inclinação do dia (%/h) × confiança da reta (R²); cheia com +0,5%/h e R² 1          (peso 30)
//  E  estrelas: janelas de 1 min a 5 h subindo (0–9)                                       (peso 20)
//  L  não lateral = 1 − nota Lateral ÷ 100                                                (peso 20)
//  R  resiliência (menor variação das janelas): 0 em −1%, cheia em +1%                     (peso 15)
//  A  aceleração U (−100 a +100): 0 em −50, cheia em +50                                    (peso 15)
// Travas: inclinação ≤ 0 ou LATERAL → nota no máximo 3 (não é agulha). Parte que falta sai da conta.
// Puro; modo sombra, sem estudo de vantagem.
export const NEEDLE = { w: { I: 30, E: 20, L: 20, R: 15, A: 15 }, cap: 3, top: 7 };
const cl = (x) => Math.min(1, Math.max(0, x));

export function needleScore({ slope, side, stars, starsMax = 9, res, U } = {}) {
  const parts = {
    I: slope && !slope.short ? cl(slope.pctH / 0.5) * slope.r2 : null,
    E: stars == null ? null : cl(stars / starsMax),
    L: side && !side.wait ? 1 - side.score / 100 : null,
    R: res == null ? null : cl((res + 0.01) / 0.02),
    A: U == null ? null : cl((U + 50) / 100),
  };
  let s = 0;
  let w = 0;
  for (const [k, v] of Object.entries(parts))
    if (v != null) ((s += v * NEEDLE.w[k]), (w += NEEDLE.w[k]));
  if (w < 50) return null; // pouca informação para dar nota
  let nota = (10 * s) / w;
  const blocked = (slope && !slope.short && slope.pctH <= 0) || side?.level === "lateral";
  if (blocked) nota = Math.min(nota, NEEDLE.cap);
  return { nota: Math.round(nota * 10) / 10, parts, blocked };
}
