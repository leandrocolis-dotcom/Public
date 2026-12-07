// Detector de "andando de lado" no dia (07/12/2026, pedido do usuário: tirar da lista o que não anda).
// Barras de 5 min do pregão de hoje (win=trend, as mesmas da Inclinação). 4 medidas, cada uma 0–1 (1 = lateral):
//  E  eficiência de Kaufman = |último − primeiro| ÷ soma dos |passos|: < 0,15 vai e volta, > 0,45 anda    (peso 35)
//  F  faixa do dia comprimida = (máx − mín) ÷ abertura contra 2 × o movimento típico daquele horário
//     (média de 14 pregões, `sig` da faixa de ruído): ≤ 0,6 apertada, ≥ 1,2 normal ou larga              (peso 30)
//  R  R² da reta do log do preço: < 0,2 sem direção, > 0,6 direção clara                                (peso 20)
//  X  travessias da média do dia por hora: ≥ 3/h preço grudado na média, ≤ 0,5/h longe dela             (peso 15)
// Nota 0–100; LATERAL ≥ 65, "meio de lado" 45–64. Precisa de 1 h de pregão (12 barras). Puro, modo sombra.
import { slopeOf } from "./slope.js";

export const SIDE = { minBars: 12, cut: 65, mid: 45, w: { E: 35, F: 30, R: 20, X: 15 } };
const lerp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a))); // 0 em a, 1 em b

/** t (s), c, h, l das barras de hoje; sigNow = movimento típico (fração) no horário da última barra. */
export function sideways({ t, c, h, l }, sigNow) {
  const n = c?.length ?? 0;
  if (n < SIDE.minBars) return { wait: true };
  let path = 0;
  for (let i = 1; i < n; i++) path += Math.abs(c[i] - c[i - 1]);
  const er = path ? Math.abs(c[n - 1] - c[0]) / path : 0;
  const hi = Math.max(...(h ?? c));
  const lo = Math.min(...(l ?? c));
  const rng = (hi - lo) / c[0];
  const comp = sigNow > 0 ? rng / (2 * sigNow) : null;
  const r2 = slopeOf(t, c)?.r2 ?? 0;
  const m = c.reduce((a, x) => a + x, 0) / n;
  let cross = 0;
  for (let i = 1; i < n; i++) if ((c[i] - m) * (c[i - 1] - m) < 0) cross++;
  const xh = cross / ((n * 5) / 60);
  const parts = { E: lerp(er, 0.45, 0.15), F: comp == null ? null : lerp(comp, 1.2, 0.6), R: lerp(r2, 0.6, 0.2), X: lerp(xh, 0.5, 3) }; // prettier-ignore
  let s = 0;
  let w = 0;
  for (const [k, v] of Object.entries(parts))
    if (v != null) ((s += v * SIDE.w[k]), (w += SIDE.w[k]));
  const score = Math.round((100 * s) / w);
  const level = score >= SIDE.cut ? "lateral" : score >= SIDE.mid ? "meio" : "anda";
  return { score, level, er, rng, comp, r2, xh, parts };
}
