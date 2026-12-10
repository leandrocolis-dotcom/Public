// Stop móvel ligado à intensidade (10/12/2026, pedido do usuário: "o aviso de subir o stop sugere um stop que faz
// sentido para cima, otimizando ganho e proteção"). Puro (sem DOM). Distância do stop = k × ATR de 5 min abaixo da
// MÁXIMA desde a entrada; k depende da leitura do IFR: tendência forte folga, exaustão/reversão aperta.
// O stop nunca desce. Modo sombra: k escolhido à mão; ver docs/ESTUDO-IFR-NOTA.md (backtest).

export const STOP_K = Object.freeze({
  base: 2, // sem condição especial
  strong: 2.5, // tendência ≥ 50 e momento ≥ 30: deixa a alta correr
  warn: 1.25, // exaustão ≥ 50, Atenção ou risco de correção ≥ 70
  tight: 0.75, // exaustão ≥ 70, Exaustão, Possível reversão
  deter: 1, // Deterioração / Correção / movimento virou vendedor
  minGap: 0.1, // só sugere subir se ganhar ≥ 0,1 ATR (evita mexer na ordem por centavos)
});

/** k (múltiplo do ATR) e o motivo, pela leitura e estado da máquina. */
export function stopK(read, st = null, K = STOP_K) {
  if (!read?.ok) return { k: K.base, why: "sem leitura: distância padrão" };
  const exh = (read.exh?.side ?? read.side ?? 0) >= 0 ? (read.exh?.score ?? 0) : 0;
  if (exh >= 70 || st === "EXAUSTAO" || st === "REVERSAO") return { k: K.tight, why: "alta esticada ou possível reversão: stop colado" }; // prettier-ignore
  if (st === "DETERIORACAO" || st === "CORRECAO" || (read.side ?? 0) < 0) return { k: K.deter, why: "força virou contra: stop apertado" }; // prettier-ignore
  if (exh >= 50 || st === "ATENCAO" || (read.corr?.score ?? 0) >= 70) return { k: K.warn, why: "começando a cansar: stop mais perto" }; // prettier-ignore
  if ((read.reg?.score ?? 0) >= 50 && (read.mom?.score ?? 0) >= 30) return { k: K.strong, why: "tendência forte: stop com folga para a alta correr" }; // prettier-ignore
  return { k: K.base, why: "normal: 2 ATR abaixo da máxima" };
}

/**
 * Stop sugerido: max(stop atual, máxima desde a entrada − k × ATR). Devolve
 * { stop, k, why, raise (vale subir na corretora), gain (US$ por ação travados acima da entrada) } ou null.
 */
export function suggestStop(
  { high, atr, cur = null, entry = null, read = null, st = null },
  K = STOP_K,
) {
  if (!(high > 0) || !(atr > 0)) return null;
  const { k, why } = stopK(read, st, K);
  const raw = high - k * atr;
  const stop = Number.isFinite(cur) ? Math.max(cur, raw) : raw;
  const raise = Number.isFinite(cur) ? raw - cur >= K.minGap * atr : true;
  return { stop: Math.round(stop * 100) / 100, k, why, raise, gain: Number.isFinite(entry) ? stop - entry : null }; // prettier-ignore
}
