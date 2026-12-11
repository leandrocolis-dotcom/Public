// Escala do VIX na Início (11/12/2026, pedido do usuário): linha igual à do Medo & Ganância, logo embaixo dela,
// que acompanha a janela do pêndulo (1h/3h/5h/1D/5D/1M/3M). Mesmo sentido visual: medo (VIX alto) à esquerda,
// calma (VIX baixo) à direita. Faixas usuais de mercado (não estudadas aqui): < 15 calmo, 15–20 normal, 20–25
// atenção, 25–30 medo, ≥ 30 pânico. Puro: a tela passa o valor de agora e o de referência da janela.
import { esc } from "./format.js";

export const VIX_BANDS = Object.freeze([
  [15, "Calmo", "up"],
  [20, "Normal", "up"],
  [25, "Atenção", "mid"],
  [30, "Medo", "dn"],
  [Infinity, "Pânico", "dn"],
]);
const LO = 10;
const HI = 40;

/** Faixa do VIX: { label, tone }. */
export function vixBand(v) {
  const b = VIX_BANDS.find(([lim]) => v < lim) ?? VIX_BANDS.at(-1);
  return { label: b[1], tone: b[2] };
}

/** Posição na régua (0–100, esquerda = medo): VIX 40+ → 0, VIX 10 → 100. */
export const vixPos = (v) => Math.max(0, Math.min(100, ((HI - v) / (HI - LO)) * 100));

const fx = (x, d = 1) => x.toFixed(d);
function chg(now, ref) {
  if (!Number.isFinite(ref) || ref <= 0) return null;
  const d = now - ref;
  // VIX subindo = mais medo = rosado; caindo = verde
  const t = d > 0.05 ? "dn" : d < -0.05 ? "up" : "mid";
  return `<i class="${t}">${d >= 0 ? "+" : "−"}${fx(Math.abs(d))} (${d >= 0 ? "+" : "−"}${fx(Math.abs(d / ref) * 100)}%)</i>`; // prettier-ignore
}

/**
 * Linha do VIX. `v` = VIX agora; `ref` = VIX no começo da janela do pêndulo (`win` = rótulo, ex. "1D", "3h");
 * `fixed` = { ontem, sem, mes } (fechamentos) para a linha de baixo, como no Medo & Ganância. `src` = de onde
 * veio o valor (ex. "Cboe", "futuro"). Sem valor: aviso curto.
 */
export function vixHtml(v, { ref = null, win = "1D", fixed = {}, src = "Cboe", at = "" } = {}) {
  if (!Number.isFinite(v) || v <= 0)
    return `<div class="hm-fg hm-vix idle"><small class="muted">VIX: indisponível agora</small></div>`;
  const b = vixBand(v);
  const w = chg(v, ref);
  const f = [["ontem", fixed.ontem], ["1 sem", fixed.sem], ["1 mês", fixed.mes]].map(([k, r]) => { const c = chg(v, r); return c ? `${k} ${c}` : null; }).filter(Boolean).join(" · "); // prettier-ignore
  return `<div class="hm-fg hm-vix" title="VIX: volatilidade implícita de 30 dias do S&P 500 (o &quot;índice do medo&quot;). Faixas: abaixo de 15 calmo, 15–20 normal, 20–25 atenção, 25–30 medo, 30 ou mais pânico. Régua de 10 a 40, medo à esquerda como no Medo & Ganância. Variação na janela do pêndulo (${esc(win)}).">
    <span class="hm-fgl">VIX <small>${esc(src)}${at ? ` · ${esc(at)}` : ""}</small></span>
    <b class="hm-fgs ${b.tone}">${fx(v, 2)}</b><span class="hm-fgr ${b.tone}">${b.label}</span>
    <i class="hm-fgbar hm-vixbar" aria-hidden="true"><i style="left:${vixPos(v).toFixed(1)}%"></i></i>
    <small class="hm-fgc">${w ? `${esc(win)} ${w}` : `${esc(win)} –`}${f ? ` · ${f}` : ""}</small>
  </div>`;
}
