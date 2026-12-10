// IFR inteligente — failure swings de Wilder (puro). Diferente de divergência: olha SÓ o IFR.
//   Alta: IFR < 30 (A) → volta acima de 30 e faz um topo intermediário (B) → recua SEM voltar abaixo de 30 (C)
//         → confirma quando o IFR rompe o topo B. Invalida se o IFR volta abaixo de 30 antes da confirmação.
//   Baixa: espelhado em 70. Pivôs B e C confirmados com `right` barras fechadas (nunca usa barra futura).
// Parâmetros REGISTRADOS em 10/12/2026; não ajustar pelo resultado.
import { divClass, pivots } from "./rsi-divergence.js";

export const FS_CFG = Object.freeze({
  lo: 30,
  hi: 70,
  left: 2,
  right: 2,
  span: 40, // A, B e C dentro de 40 barras
  maxAge: 12, // confirmado vale por 12 barras; em formação expira 12 barras depois de C
});

const fin = (x) => Number.isFinite(x);

function scan(r, t, tf, kind, cfg) {
  const bull = kind === "bull";
  const lim = bull ? cfg.lo : cfg.hi;
  const beyond = (x) => (bull ? x < lim : x > lim);
  const n = r.length;
  const Cs = pivots(r, bull ? "l" : "h", cfg.left, cfg.right).filter((i) => n - 1 - i <= cfg.span); // prettier-ignore
  const Bs = pivots(r, bull ? "h" : "l", cfg.left, cfg.right);
  for (let k = Cs.length - 1; k >= 0; k--) {
    const C = Cs[k];
    if (beyond(r[C]) || r[C] === lim) continue; // C precisa ficar do lado de dentro
    const B = [...Bs].reverse().find((i) => i < C && (bull ? r[i] > r[C] : r[i] < r[C]));
    if (B == null || C - B > cfg.span) continue;
    if (r.slice(B, C + 1).some(beyond)) continue; // voltou além do limite entre B e C
    let A = null;
    for (let i = B - 1; i >= Math.max(0, C - cfg.span); i--) {
      if (beyond(r[i])) { A = A == null || (bull ? r[i] < r[A] : r[i] > r[A]) ? i : A; } // prettier-ignore
      else if (A != null) break; // fim do trecho além do limite mais próximo de B
    }
    if (A == null) continue;
    let conf = null;
    let invalid = null;
    for (let j = C + 1; j < n; j++) {
      if (beyond(r[j])) { invalid = j; break; } // prettier-ignore
      if (bull ? r[j] > r[B] : r[j] < r[B]) { conf = j; break; } // prettier-ignore
    }
    if (invalid != null) return { id: `${tf}|fs${bull ? "Bull" : "Bear"}|${t[A]}|${t[C]}`, tf, kind, A, B, C, state: "invalidado", invalid }; // prettier-ignore
    const age = conf != null ? n - 1 - conf : n - 1 - C;
    if (age > cfg.maxAge) return null;
    const depth = Math.min(1, Math.abs(r[A] - lim) / 10); // quanto foi além do limite
    const margin = Math.min(1, Math.abs(r[C] - lim) / 10); // folga de C ao limite
    const brk = conf != null ? Math.min(1, Math.abs(r[conf] - r[B]) / 5) : 0;
    const strength = Math.min(1, 0.35 * depth + 0.3 * margin + 0.2 * brk + (tf === "m15" ? 0.15 : 0.05)); // prettier-ignore
    return {
      id: `${tf}|fs${bull ? "Bull" : "Bear"}|${t[A]}|${t[C]}`,
      tf,
      kind,
      A,
      B,
      C,
      levels: { a: r[A], b: r[B], c: r[C] },
      state: conf != null ? "confirmado" : "em formação",
      confirmed: conf != null,
      conf,
      age,
      strength,
      cls: divClass(strength),
    };
  }
  return null;
}

/** Failure swings ativos ({ bull, bear }) numa série fechada { t, r }. Invalidados aparecem com state "invalidado". */
export function failureSwings(s, tf = "m5", cfg = FS_CFG) {
  const r = (s?.r ?? []).map((x) => (fin(x) ? x : null));
  const k = r.findIndex((x) => x != null);
  if (k < 0 || r.length - k < cfg.left + cfg.right + 6) return { bull: null, bear: null };
  const rr = r.slice(k);
  const tt = (s.t ?? []).slice(k);
  return { bull: scan(rr, tt, tf, "bull", cfg), bear: scan(rr, tt, tf, "bear", cfg) };
}

/** O failure swing mais relevante (confirmado primeiro, depois o mais forte) entre 5 e 15 min. */
export function bestFailureSwing(...lists) {
  const all = lists.flatMap((x) => [x?.bull, x?.bear]).filter((x) => x && x.state !== "invalidado"); // prettier-ignore
  return all.sort((a, b) => b.confirmed - a.confirmed || b.strength - a.strength)[0] ?? null;
}
