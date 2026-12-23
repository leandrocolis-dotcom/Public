// Velocidade de alta na aba IFR (23/12/2026, pedido do usuário: "uma métrica para reconhecer e ranquear os que estão
// subindo mais rápido que outros"). Puro.
// Velocidade = ritmo × regularidade nos últimos 30 min SEGUIDOS (barras de 1 min fechadas; pré, pregão e pós):
//   ritmo        = inclinação da reta do log do preço, em % por hora (não depende só do primeiro e do último preço)
//   regularidade = R² da reta (0 a 1): salto único ou zigue-zague perde pontos, subida firme mantém
// Mesma ideia da inclinação ajustada de Clenow (inclinação × R²), aqui em 30 min. Negativa = caindo.
// Posição (1º, 2º…) só entre os que sobem de fato (velocidade ≥ 0,05%/h) na lista aberta. ETF alavancado anda mais por construção: `x` compara o
// ritmo com o sobe e desce normal de 1 h do PRÓPRIO ativo (desvio dos retornos de 1 min ANTES da janela × √60), para
// separar "rápido para ele" de "rápido porque é 3x". Só no balão; o ranking é pela velocidade.
// Regra registrada antes do estudo (scripts/escadinha-hora-study.mjs); descreve, não é sinal de compra.
import { closed1m } from "./escadinha.js";
import { signed } from "./format.js";

export const SPD = Object.freeze({
  win: 30, // minutos da reta
  minBars: 10, // barras com negócio na janela
  fast: 10, // ritmo recente (min) para dizer se acelera ou perde força
  up: 1.3,
  slow: 0.5,
  fresh: 900, // leitura vale até 15 min depois da última barra
  freshBr: 1500, // B3: a fonte chega com ~15 min de atraso (a ficha do ativo avisa)
  min: 0.05, // abaixo disso aparece 0.0: parado, não ganha posição
});

/** Reta do log do preço nos índices j..i: { pctH, r2 }. */
function fit(t, c, j, i) {
  const n = i - j + 1;
  let mx = 0;
  let my = 0;
  for (let k = j; k <= i; k++) {
    mx += (t[k] - t[j]) / 3600;
    my += Math.log(c[k] / c[j]);
  }
  mx /= n;
  my /= n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let k = j; k <= i; k++) {
    const x = (t[k] - t[j]) / 3600 - mx;
    const y = Math.log(c[k] / c[j]) - my;
    sxy += x * y;
    sxx += x * x;
    syy += y * y;
  }
  if (!(sxx > 0)) return null;
  return { pctH: Math.expm1(sxy / sxx) * 100, r2: syy > 0 ? (sxy * sxy) / (sxx * syy) : 0 };
}

/** Sobe e desce normal de 1 h (%): desvio dos retornos de 1 min nas até 240 barras antes de j; null com < 60. */
function normalHour(t, c, j) {
  let n = 0;
  let q = 0;
  for (let k = j; k > Math.max(0, j - 240); k--)
    if (t[k] - t[k - 1] === 60) {
      q += Math.log(c[k] / c[k - 1]) ** 2;
      n++;
    }
  return n >= 60 && q > 0 ? Math.sqrt((q / n) * 60) * 100 : null;
}

/** Velocidade no índice i de { t, c } (barras de 1 min fechadas); null sem barras bastantes na janela. */
export function speedAt(t, c, i, p = SPD) {
  const from = (min) => {
    let j = i;
    while (j > 0 && t[j - 1] >= t[i] - min * 60) j--;
    return j;
  };
  const j = from(p.win);
  if (i - j < p.minBars || t[i] - t[j] < p.win * 60 * 0.8) return null;
  const f = fit(t, c, j, i);
  if (!f) return null;
  const k = from(p.fast);
  const g = i - k >= p.fast / 2 ? fit(t, c, k, i) : null;
  // acelerando/freando só faz sentido em alta: ritmo dos últimos 10 min contra o dos 30
  const acc = !g || !(f.pctH > 0) ? 0 : g.pctH >= p.up * f.pctH ? 1 : g.pctH <= p.slow * f.pctH ? -1 : 0; // prettier-ignore
  const nh = normalHour(t, c, j);
  return { v: f.pctH * f.r2, pctH: f.pctH, r2: f.r2, fast: g?.pctH ?? null, acc, x: nh ? f.pctH / nh : null }; // prettier-ignore
}

/** Leitura de agora de um ativo (s1 = win=m1); null = sem barras ou parada há > 15 min. */
export function speedRead(s1, nowS, asOf = null, fresh = SPD.fresh) {
  const s = closed1m(s1, nowS, asOf ?? s1?.at ?? null);
  const i = s.t.length - 1;
  if (i < 0 || nowS - (s.t[i] + 60) > fresh) return null;
  return speedAt(s.t, s.c, i);
}

/** Explicação do balão, igual na tabela do IFR e na janela do ativo. n = posição na lista (só na tabela). */
export function speedTip(x, n = null) {
  const norm = x.x != null ? ` É ${Math.abs(x.x).toFixed(1)}x o sobe e desce normal de 1 h deste ativo.` : ""; // prettier-ignore
  const acc = x.acc > 0 ? " Acelerando: os últimos 10 min estão mais rápidos." : x.acc < 0 ? " Perdendo força: os últimos 10 min estão bem mais lentos." : ""; // prettier-ignore
  const head = n ? `${n}º mais rápido desta lista. ` : x.v >= SPD.min ? "Subindo. " : x.v > -SPD.min ? "Praticamente parado. " : "Caindo. "; // prettier-ignore
  return `${head}Últimos 30 min: ritmo de ${signed(x.pctH, 2)}% por hora × regularidade ${Math.round(x.r2 * 100)}% = ${signed(x.v, 2)}.${acc}${norm} Só descreve; não é sinal de compra.`;
}

/** Ficha "Velocidade" da janela do ativo: { text, tone, tip }. x = speedRead; st = "loading" | "error" | null. */
export function speedChip(x, st = null) {
  if (!x)
    return {
      text: st === "loading" ? "calculando…" : "sem leitura",
      tone: "",
      tip: st === "loading" ? "Buscando as barras de 1 min para calcular." : st === "error" ? "As barras de 1 min não chegaram. Nova tentativa em até 1 min." : "Precisa de 30 min seguidos de negócios e do último há menos de 15 min. Mercado fechado, ativo pouco negociado ou fonte atrasada ficam sem leitura.", // prettier-ignore
    };
  const word = x.v >= SPD.min ? (x.acc > 0 ? " ↑ acelerando" : x.acc < 0 ? " ↓ perdendo força" : "") : x.v > -SPD.min ? " parado" : " caindo"; // prettier-ignore
  return {
    text: `${signed(x.v, 2)}%/h${word}`,
    tone: x.v >= SPD.min ? "pos" : x.v > -SPD.min ? "" : "neg",
    tip: speedTip(x),
  };
}

/** Posição de cada linha entre as que sobem (≥ SPD.min; abaixo disso é parado, não ranqueia): Map(sym → 1, 2, 3…). rows = [{ sym, spd }]. */
export function speedRank(rows) {
  return new Map(
    rows
      .filter((r) => r.spd?.v >= SPD.min)
      .sort((a, b) => b.spd.v - a.spd.v)
      .map((r, i) => [r.sym, i + 1]),
  );
}
