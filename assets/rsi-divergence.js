// IFR inteligente — 2/5: divergências preço × IFR (puro). Só pivôs CONFIRMADOS: o pivô em i só existe depois de
// `right` barras fechadas (nunca usa barra futura). Regular de baixa: preço topo mais alto, IFR topo mais baixo;
// regular de alta: preço fundo mais baixo, IFR fundo mais alto; ocultas: o inverso (continuação da tendência).
// Parâmetros REGISTRADOS em 10/12/2026 antes do estudo (scripts/rsi-study.mjs); não ajustar pelo resultado.

export const DIV_CFG = Object.freeze({
  left: 3, // barras à esquerda do pivô
  right: 2, // barras à direita (confirmação)
  minGap: 5, // distância mínima entre os dois pivôs (barras)
  maxGap: 40, // distância máxima
  minRsi: 3, // diferença mínima do IFR (pontos)
  minPx: 0.0005, // diferença mínima do preço (0,05%)
  maxAge: 24, // idade máxima depois da confirmação (barras) — depois expira
  minAtr: 0.25, // com ATR: diferença de preço entre os pivôs ≥ 0,25 ATR (insignificante para a volatilidade = ignora)
});

export const DIV_LABEL = Object.freeze({
  bear: "baixista",
  bull: "altista",
  hbear: "baixista oculta",
  hbull: "altista oculta",
});

/** Índices de pivôs de máxima (kind "h") ou mínima ("l") confirmados até a última barra. */
export function pivots(x, kind, left = DIV_CFG.left, right = DIV_CFG.right) {
  const out = [];
  for (let i = left; i < x.length - right; i++) {
    let ok = true;
    for (let j = i - left; j <= i + right && ok; j++) {
      if (j === i) continue;
      ok = kind === "h" ? x[j] < x[i] || (j > i && x[j] <= x[i]) : x[j] > x[i] || (j > i && x[j] >= x[i]); // prettier-ignore
    }
    if (ok) out.push(i);
  }
  return out;
}

/** Força 0–1: tamanho da diferença do IFR, do preço, zona do IFR e distância entre pivôs. */
function strengthOf(dr, dp, rZone, gap) {
  const a = Math.min(1, Math.abs(dr) / 12); // 12 pontos de IFR = máximo
  const b = Math.min(1, Math.abs(dp) / 0.01); // 1% de preço = máximo
  const zone = rZone ? 1 : 0.5;
  const g = gap <= 25 ? 1 : 0.7;
  return 0.45 * a + 0.25 * b + 0.2 * zone + 0.1 * g;
}

export const divClass = (s) => (s >= 0.7 ? "forte" : s >= 0.45 ? "moderada" : "fraca");

/**
 * Divergências ativas numa série fechada { t, h, l, c, r }. Retorna a lista (mais nova primeiro) com
 * { id, type, i1, i2, age, strength, cls, confirmed: true }. Invalida: baixista se o IFR passa do IFR do 1º pivô
 * (o momento confirmou a alta); altista se o IFR cai abaixo do 1º fundo.
 */
export function divergences(s, tf = "m5", cfg = DIV_CFG, atr = null) {
  const r = s?.r ?? [];
  const n = r.length;
  if (n < cfg.left + cfg.right + cfg.minGap + 2) return [];
  const hi = s.h ?? s.c;
  const lo = s.l ?? s.c;
  const out = [];
  const scan = (kind) => {
    const px = kind === "h" ? hi : lo;
    const pv = pivots(px, kind, cfg.left, cfg.right).filter((i) => r[i] != null);
    for (let k = pv.length - 1; k >= 1; k--) {
      const i2 = pv[k];
      const age = n - 1 - (i2 + cfg.right);
      if (age > cfg.maxAge) break;
      for (let m = k - 1; m >= 0; m--) {
        const i1 = pv[m];
        const gap = i2 - i1;
        if (gap < cfg.minGap) continue;
        if (gap > cfg.maxGap) break;
        const dp = px[i2] / px[i1] - 1;
        const dr = r[i2] - r[i1];
        if (Math.abs(dp) < cfg.minPx || Math.abs(dr) < cfg.minRsi) continue;
        if (Number.isFinite(atr) && atr > 0 && Math.abs(px[i2] - px[i1]) < cfg.minAtr * atr)
          continue;
        let type = null;
        if (kind === "h" && dp > 0 && dr < 0) type = "bear";
        else if (kind === "h" && dp < 0 && dr > 0) type = "hbear";
        else if (kind === "l" && dp < 0 && dr > 0) type = "bull";
        else if (kind === "l" && dp > 0 && dr < 0) type = "hbull";
        if (!type) continue;
        // invalidação depois do 2º pivô
        const after = r.slice(i2 + 1).filter((x) => x != null);
        const bad =
          (type === "bear" && after.some((x) => x > r[i1])) ||
          (type === "bull" && after.some((x) => x < r[i1])) ||
          (type === "hbear" && after.some((x) => x > r[i2])) ||
          (type === "hbull" && after.some((x) => x < r[i2]));
        if (bad) continue;
        const zone = type === "bear" ? r[i1] >= 60 : type === "bull" ? r[i1] <= 40 : true;
        const strength = strengthOf(dr, dp, zone, gap);
        out.push({ id: `${tf}|${type}|${s.t[i1]}|${s.t[i2]}`, tf, type, i1, i2, t1: s.t[i1], t2: s.t[i2], age, dr, dp, strength, cls: divClass(strength), confirmed: true }); // prettier-ignore
        break; // um par por pivô novo (sem sinais repetidos para a mesma estrutura)
      }
    }
  };
  scan("h");
  scan("l");
  return out.sort((a, b) => a.age - b.age);
}

/** A divergência mais relevante: a mais nova; ganha força se o tempo gráfico maior tem a mesma (confirmação). */
export function bestDivergence(d5 = [], d15 = []) {
  const all = [...d5, ...d15].map((d) => {
    const conf = (d.tf === "m5" ? d15 : d5).some((x) => x.type === d.type);
    const strength = Math.min(1, d.strength + (conf ? 0.15 : 0));
    return { ...d, multiTf: conf, strength, cls: divClass(strength) };
  });
  return all.sort((a, b) => b.strength - a.strength)[0] ?? null;
}

/**
 * Divergência EM FORMAÇÃO (só exibição; nunca entra em score nem aviso): o extremo das 2 últimas barras ainda não é
 * pivô confirmado, mas já supera o último pivô confirmado no preço com IFR menor (baixista) / maior (altista).
 */
export function formingDivergence(s, tf = "m5", cfg = DIV_CFG) {
  const r = s?.r ?? [];
  const n = r.length;
  if (n < cfg.left + cfg.right + cfg.minGap + 2 || r.at(-1) == null) return null;
  const hi = s.h ?? s.c;
  const lo = s.l ?? s.c;
  const last = n - 1 - (hi.at(-1) >= hi.at(-2) ? 0 : 1);
  const lastL = n - 1 - (lo.at(-1) <= lo.at(-2) ? 0 : 1);
  const ph = pivots(hi, "h", cfg.left, cfg.right).filter((i) => last - i >= cfg.minGap && last - i <= cfg.maxGap).at(-1); // prettier-ignore
  const pl = pivots(lo, "l", cfg.left, cfg.right).filter((i) => lastL - i >= cfg.minGap && lastL - i <= cfg.maxGap).at(-1); // prettier-ignore
  if (ph != null && hi[last] > hi[ph] * (1 + cfg.minPx) && r[last] < r[ph] - cfg.minRsi) return { tf, type: "bear", confirmed: false }; // prettier-ignore
  if (pl != null && lo[lastL] < lo[pl] * (1 - cfg.minPx) && r[lastL] > r[pl] + cfg.minRsi) return { tf, type: "bull", confirmed: false }; // prettier-ignore
  return null;
}

/**
 * Leitura da divergência para a coluna da aba IFR (10/12/2026, pedido do usuário: sinalizar forte quando a força
 * confirma a tendência para comprar). dir +1 = a favor da compra (altista: regular = virada para cima; oculta =
 * alta continua), −1 = contra (baixista). hot = compra com força: classe forte ou confirmada nos dois tempos (✓✓).
 * Failure swing confirmado entra quando não há divergência. Em formação só informa (dir 0).
 */
export function divSignal(read) {
  const d = read?.div;
  if (d) {
    const dir = d.type === "bull" || d.type === "hbull" ? 1 : -1;
    const hidden = d.type === "hbull" || d.type === "hbear";
    const hot = dir > 0 && (d.cls === "forte" || !!d.multiTf);
    const what = dir > 0 ? (hidden ? "alta deve continuar" : "virada para cima") : hidden ? "queda deve continuar" : "alta perdendo força"; // prettier-ignore
    return { dir, hot, hidden, cls: d.cls, multiTf: !!d.multiTf, score: dir * (d.strength ?? 0.5), label: `${dir > 0 ? "Altista" : "Baixista"}${hidden ? " oculta" : ""} ${d.cls}`, what }; // prettier-ignore
  }
  const fs = read?.fs;
  if (fs?.confirmed) {
    const dir = fs.kind === "bull" ? 1 : -1;
    return { dir, hot: dir > 0 && fs.cls === "forte", hidden: false, cls: fs.cls, multiTf: false, score: dir * 0.5, label: `Failure swing ${dir > 0 ? "de alta" : "de baixa"}`, what: dir > 0 ? "virada para cima" : "virada para baixo" }; // prettier-ignore
  }
  const f = read?.divForming;
  if (f) return { dir: 0, hot: false, forming: true, score: 0, label: `${DIV_LABEL[f.type]} em formação`, what: "ainda não confirmada" }; // prettier-ignore
  return null;
}
