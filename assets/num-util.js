// Ajudantes numéricos puros usados em vários módulos (antes copiados arquivo a arquivo; auditoria de 01/12/2026).

/** Número de verdade (não NaN, não ±Infinity, não string). */
export const fin = Number.isFinite;

/** Média simples; lista vazia → NaN (mesmo comportamento das cópias que este módulo substituiu). */
export const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Sinal para texto: "+", "−" (menos tipográfico) ou "" no zero. */
export const sgn = (x) => (x > 0 ? "+" : x < 0 ? "−" : "");

/** Texto ou número → número; vazio, null ou inválido → null (leituras do BTG e da nuvem). */
export const toNum = (x) => (Number.isFinite(+x) && x !== null && x !== "" ? +x : null);

/** Média simples; lista vazia → null. */
export const meanOrNull = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Limita x a [lo, hi] (padrão −1 a +1). */
export const clamp = (x, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x));

/** Classe de cor do número: "up" (alta), "down" (queda) ou "" (zero/sem número). */
export const tone = (x) => (!fin(x) || Math.abs(x) < 1e-9 ? "" : x > 0 ? "up" : "down");
