// Termômetro bull/bear da CARTEIRA (puro, testado). Direcional = exposição líquida ao mercado:
// soma de peso ao vivo × beta de cada posição contra o S&P 500 (beta do histórico de 1 ano, `portfolioRisk`).
// Escala −100 (muito bear) a +100 (muito bull): score = 50 × beta líquido (beta 1 = carteira "igual ao S&P" = +50).
// Aderência: compara com a intensidade do regime de mercado (−100 risk-off a +100 risk-on, `regimeStrength`).
// Leitura em modo sombra; material educacional, não é recomendação.

export const BIAS_LEVELS = [
  { min: 60, key: "vbull", label: "Muito bull" },
  { min: 25, key: "bull", label: "Bull" },
  { min: -25, key: "flat", label: "Neutra" },
  { min: -60, key: "bear", label: "Bear" },
  { min: -Infinity, key: "vbear", label: "Muito bear" },
];

/** Faixa de folga entre carteira e cenário que ainda conta como aderente (pontos da escala). */
export const FIT_BAND = 25;

const clamp = (x, lo = -100, hi = 100) => Math.max(lo, Math.min(hi, x));
export const biasLevel = (s) => BIAS_LEVELS.find((l) => s >= l.min);

/** Beta estimado pelo nome quando não há histórico: ETFs alavancados/inversos (ex.: "-3x", "Bear 3X"). */
export function nameBeta(name = "") {
  const n = String(name);
  const m = n.match(/(-?)([123])x\b/i);
  const lev = m ? +m[2] : /\bultra\b/i.test(n) ? 2 : null;
  const inv = /\b(bear|inverse|short)\b/i.test(n) || m?.[1] === "-";
  if (lev == null && !inv) return null;
  return (lev ?? 1) * (inv ? -1 : 1);
}

/**
 * Quem mais puxa a nota, pelo TAMANHO do efeito (sinal tanto faz), em pontos da escala (50 × peso × beta ÷
 * cobertura), mais o resto somado: as pílulas fecham exatamente com a nota sem trava. Antes eram "3 altistas + 1
 * baixista" e a 2ª maior aposta (vendida) sumia da tela (02/12/2026: HIBL, CRWU, QPUX e SOXS à mostra, SNDQ −85
 * escondido, agulha em −100: parecia que a carteira era altista).
 */
export function pulls(parts, coverage = 1, n = 4, total = null) {
  const pts = (p) => (50 * p.contrib) / (coverage || 1);
  const ranked = [...parts].sort((a, b) => Math.abs(pts(b)) - Math.abs(pts(a)));
  const top = ranked.slice(0, n).map((p) => ({ ...p, pts: Math.round(pts(p)) }));
  const others = ranked.slice(n);
  // fecha contra a MESMA nota arredondada da tela (52,5 podia virar 52 de um lado e 53 do outro)
  if (total == null) total = Math.round(parts.reduce((a, p) => a + pts(p), 0));
  // o resto fecha a conta com o total arredondado (sem sobrar 1 ponto de arredondamento)
  let rest = total - top.reduce((a, p) => a + p.pts, 0);
  if (!others.length && rest !== 0) {
    // sem "outros": a sobra do arredondamento vai para a pílula cujo valor exato ficou mais longe do arredondado
    const k = top.reduce((best, p, i) => {
      const err = (x) => Math.abs(pts(x) - x.pts);
      return err(p) > err(top[best]) ? i : best;
    }, 0);
    top[k].pts += rest;
    rest = 0;
  }
  return {
    top,
    rest: others.length ? { n: others.length, syms: others.map((p) => p.sym), pts: rest } : null,
  };
}

/**
 * rows: linhas da valuation ({ sym, name, weight }); risk: saída de portfolioRisk (positions com beta);
 * market: score do regime (−100 a +100) ou null.
 */
export function portfolioBias(rows, risk, market = null) {
  const betaBy = Object.fromEntries((risk?.positions ?? []).filter((p) => Number.isFinite(p.beta)).map((p) => [p.sym, p.beta])); // prettier-ignore
  const parts = [];
  const missing = [];
  for (const r of rows ?? []) {
    if (!(r.weight > 0)) continue;
    let beta = betaBy[r.sym];
    let est = false;
    if (!Number.isFinite(beta)) {
      beta = nameBeta(r.name);
      est = beta != null;
    }
    if (beta == null) missing.push(r.sym);
    else parts.push({ sym: r.sym, weight: r.weight, beta, est, contrib: r.weight * beta });
  }
  const coverage = parts.reduce((a, p) => a + p.weight, 0);
  if (!parts.length || coverage < 0.5) return { ok: false, coverage, missing };
  // pesos renormalizados no que tem beta (o resto fica de fora e é listado)
  const netBeta = parts.reduce((a, p) => a + p.contrib, 0) / coverage;
  // raw = 50 × beta sem a trava de ±100: carteira alavancada passa do fim da escala (beta −2,36 = −118) e a tela
  // precisa dizer isso em vez de mostrar −100 como se fosse o valor (02/12/2026)
  const raw = Math.round(50 * netBeta);
  const score = Math.round(clamp(50 * netBeta));
  const lvl = biasLevel(score);
  const sorted = [...parts].sort((a, b) => b.contrib - a.contrib);
  let fit = null;
  if (Number.isFinite(market)) {
    const gap = score - market;
    fit = {
      market: Math.round(market),
      marketLevel: biasLevel(market).label,
      gap: Math.round(gap),
      key: Math.abs(gap) <= FIT_BAND ? "ok" : gap > 0 ? "hot" : "cold",
      label:
        Math.abs(gap) <= FIT_BAND
          ? "Aderente ao cenário"
          : gap > 0
            ? "Mais agressiva que o cenário"
            : netBeta < 0
              ? "Vendida: aposta na queda" // beta negativo não é "defensiva": a alta do S&P dá prejuízo
              : "Mais defensiva que o cenário",
    };
  }
  return {
    ok: true,
    score,
    netBeta,
    level: lvl.label,
    key: lvl.key,
    coverage,
    missing,
    parts,
    raw,
    bull: sorted.filter((p) => p.contrib > 0).slice(0, 3),
    bear: sorted.filter((p) => p.contrib < 0).reverse().slice(0, 3), // prettier-ignore
    ...pulls(parts, coverage, 4, raw),
    fit,
  };
}
