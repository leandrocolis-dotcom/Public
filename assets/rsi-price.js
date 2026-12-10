// IFR inteligente — matriz CAUSA da variação do IFR (preço × IFR), puro. O IFR é derivado do preço: a informação está
// na relação temporal. Ponto central: IFR caindo com preço LATERAL é a suavização de Wilder devolvendo o IFR ao
// centro (NORMALIZAÇÃO) — não é pressão vendedora e não eleva risco de reversão. Limiares REGISTRADOS em 10/12/2026.
import { priceDir } from "./rsi-context.js";

export const PR_CFG = Object.freeze({
  k: 3, // janela da relação: 3 barras fechadas de 5 min
  rsiFlat: 3, // |ΔIFR| < 3 pontos em k barras = IFR estável
  normMin: 1, // preço lateral: IFR andando ≥ 1 ponto rumo a 50 em k barras já é normalização
  hi: 70,
  lo: 30,
  look: 6, // "saiu da sobrecompra" = esteve ≥ 70 nas 6 barras anteriores
  decel: 0.5, // perda de aceleração: deslocamento das 3 últimas < 50% das 3 anteriores
});

/** Códigos da matriz (relação crua, sem lado). */
export const PR_CODES = Object.freeze({
  confirmUp: "preço ↑ e IFR ↑: alta confirmada",
  confirmDn: "preço ↓ e IFR ↓: queda confirmada (deterioração)",
  bearDiv: "preço ↑ e IFR ↓: possível divergência baixista",
  bullDiv: "preço ↓ e IFR ↑: possível divergência altista",
  normDn: "preço lateral e IFR ↓: normalização (suavização de Wilder)",
  normUp: "preço lateral e IFR ↑: recuperação/normalização",
  consol: "preço e IFR laterais: consolidação (risco de sinal falso)",
  effLoss: "preço ↑ e IFR estável: perda de eficiência",
  stab: "preço ↓ e IFR estável: estabilização",
});

const fin = (x) => Number.isFinite(x);

/**
 * Relação preço × IFR nas últimas k barras fechadas do 5 min. ctx = priceContext(...). Devolve
 * { code, label, px (−1/0/1), rd (−1/0/1), dpx (ATR), dr (pontos), from, to, extreme, healthy, exhWarn,
 *   leftOb, leftOs, normalization, deterioration } ou null sem dados.
 */
export function priceRsi(f5, ctx, cfg = PR_CFG) {
  const r = (f5?.closed?.r ?? []).filter(fin);
  const c = f5?.closed?.c ?? [];
  if (r.length <= cfg.look || !ctx?.ok) return null;
  const p = priceDir(c, cfg.k, ctx.atr);
  if (!p) return null;
  const dr = r.at(-1) - r.at(-1 - cfg.k);
  const px = p.dir;
  // com preço lateral, qualquer deriva do IFR rumo a 50 (≥ normMin) já é a suavização de Wilder: normalização
  const toward = px === 0 && Math.abs(dr) >= cfg.normMin && Math.sign(dr) === Math.sign(50 - r.at(-1 - cfg.k)); // prettier-ignore
  const rd = dr >= cfg.rsiFlat || (toward && dr > 0) ? 1 : dr <= -cfg.rsiFlat || (toward && dr < 0) ? -1 : 0; // prettier-ignore
  const key =
    px > 0 ? (rd > 0 ? "confirmUp" : rd < 0 ? "bearDiv" : "effLoss")
    : px < 0 ? (rd < 0 ? "confirmDn" : rd > 0 ? "bullDiv" : "stab")
    : rd < 0 ? "normDn" : rd > 0 ? "normUp" : "consol"; // prettier-ignore
  const now = r.at(-1);
  const prevR = r.slice(-1 - cfg.look, -1);
  const from = rd < 0 ? Math.max(...r.slice(-1 - cfg.k)) : rd > 0 ? Math.min(...r.slice(-1 - cfg.k)) : r.at(-1 - cfg.k); // prettier-ignore
  // extremos: aceleração do PREÇO (não do IFR, que satura perto de 100/0)
  const accelOk = fin(ctx.accel) && fin(ctx.prev3);
  const extreme = now >= cfg.hi ? 1 : now <= cfg.lo ? -1 : 0;
  const pushing = extreme && px === extreme; // preço ainda andando para o lado do extremo
  const decel = accelOk && extreme && Math.sign(ctx.prev3) === extreme && Math.abs(p.mag) < cfg.decel * Math.abs(ctx.prev3); // prettier-ignore
  const healthy = !!(pushing && !decel && (!accelOk || ctx.accel * extreme >= 0));
  const leftOb = now < cfg.hi && prevR.some((x) => x >= cfg.hi);
  const leftOs = now > cfg.lo && prevR.some((x) => x <= cfg.lo);
  return {
    code: key,
    label: PR_CODES[key],
    px,
    rd,
    dpx: p.mag,
    dr,
    from,
    to: now,
    extreme,
    healthy, // IFR extremo + preço acelerando = estendido mas saudável: não antecipar correção
    exhWarn: !!(extreme && decel), // IFR extremo + perda de aceleração do preço
    leftOb: leftOb ? (px < 0 ? "com queda" : "sem queda (normalização)") : null,
    leftOs: leftOs
      ? px > 0
        ? "com recuperação"
        : "sem recuperação (não é reversão altista)"
      : null,
    normalization: key === "normDn" || key === "normUp" || ((leftOb || leftOs) && px === 0),
    deterioration: key === "confirmDn" ? 1 : key === "confirmUp" ? -1 : 0, // contra a alta (1) / contra a baixa (−1)
  };
}

/** Relação vista do lado dominante (1 alta, −1 baixa): favor | contra | normalização | divergência | neutro. */
export function prVsSide(pr, side) {
  if (!pr || !side) return null;
  if (pr.px === 0) return pr.normalization ? "normalização" : "consolidação";
  if (pr.px === side) return pr.rd === side ? "favor" : pr.rd === -side ? "divergência" : "perda de eficiência"; // prettier-ignore
  return pr.rd === -side ? "contra" : pr.rd === side ? "divergência a favor" : "estabilização";
}
