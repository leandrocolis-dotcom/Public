// Ajudantes numéricos puros usados em vários módulos (antes copiados arquivo a arquivo; auditoria de 01/12/2026).

/** Número de verdade (não NaN, não ±Infinity, não string). */
export const fin = Number.isFinite;

/** Média simples; lista vazia → NaN (mesmo comportamento das cópias que este módulo substituiu). */
export const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Sinal para texto: "+", "−" (menos tipográfico) ou "" no zero. */
export const sgn = (x) => (x > 0 ? "+" : x < 0 ? "−" : "");
