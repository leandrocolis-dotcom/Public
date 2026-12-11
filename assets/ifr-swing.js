// Swing de 2 a 5 pregões pelo IFR 2 diário (11/12/2026, research do IFR, pedido do usuário). Puro (sem DOM).
// Regra de Connors/Alvarez (a única do research com vantagem fora da amostra sobre entradas sorteadas):
// COMPRA quando o IFR 2 de fechamentos DIÁRIOS < 10 com o preço acima da MM200 (queda curta dentro de alta longa);
// SAÍDA no 1º fechamento acima da MM5 ou depois de 5 pregões; sem stop curto (o stop apertado vende no pânico,
// logo antes do repique); só comprado. A leitura vale no FECHAMENTO (a partir de 15h45 de NY); antes disso é
// prévia com o preço de agora. Estudo: scripts/ifr2-swing-study.mjs → docs/ESTUDO-SWING-IFR2.md (modo sombra).
import { rsi } from "./chart-ta.js";

export const SWING_CFG = Object.freeze({ n: 2, buy: 10, sma: 200, exitSma: 5, maxDays: 5 });

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

/**
 * Leitura do swing. `closes` = fechamentos diários ANTERIORES a hoje (mais velho → mais novo); `px` = preço de
 * agora (vira o fechamento de hoje). `final` = já é o fechamento (ou depois de 15h45 NY).
 * Devolve { key: "buy" | "exit" | "below" | "none" | "nodata", r2, sma200, sma5, label, tip }.
 */
export function swingRead(closes, px, { final = false, cfg = SWING_CFG } = {}) {
  const c = (closes ?? []).filter((x) => Number.isFinite(x) && x > 0);
  if (Number.isFinite(px) && px > 0) c.push(px);
  if (c.length < cfg.sma + 1) return { key: "nodata", label: "–", tip: `Precisa de ${cfg.sma + 1} pregões de histórico.` }; // prettier-ignore
  const r2 = rsi(c, cfg.n).at(-1);
  const sma200 = mean(c.slice(-cfg.sma));
  const sma5 = mean(c.slice(-cfg.exitSma));
  const last = c.at(-1);
  const when = final ? "" : " (prévia: confirma no fechamento, a partir de 15h45 NY)";
  const base = { r2, sma200, sma5 };
  if (last <= sma200)
    return { ...base, key: "below", label: "Fora (< MM200)", tip: `Preço abaixo da média de 200 dias: a regra do swing não compra em tendência longa de baixa. IFR 2 = ${Math.round(r2)}.` }; // prettier-ignore
  if (r2 < cfg.buy)
    return { ...base, key: "buy", label: `Comprar p/ 2–5 pregões${final ? "" : " ⋯"}`, tip: `IFR 2 diário = ${Math.round(r2)} (< ${cfg.buy}) com o preço acima da MM200: queda curta dentro de alta longa. Compre perto do fechamento e saia no 1º fechamento acima da MM5 (hoje US$ ${sma5.toFixed(2)}) ou em 5 pregões. Sem stop curto: o risco se controla pelo TAMANHO da posição.${when}` }; // prettier-ignore
  if (last > sma5)
    return { ...base, key: "exit", label: "Saída do swing", tip: `Fechamento acima da MM5 (US$ ${sma5.toFixed(2)}): se você entrou pelo swing, é o ponto de saída. Não é sinal para quem não entrou pelo swing.${when}` }; // prettier-ignore
  return { ...base, key: "none", label: "Sem sinal", tip: `IFR 2 diário = ${Math.round(r2)}: sem queda curta suficiente (compra só abaixo de ${cfg.buy}).` }; // prettier-ignore
}

/**
 * Operações da regra numa série diária (estudo e teste). Entrada no fechamento do dia do sinal; saída no 1º
 * fechamento acima da MM5 ou no 5º pregão. Devolve [{ i (entrada), j (saída), ret (bruto) }], sem sobreposição.
 */
export function swingTrades(c, cfg = SWING_CFG, buyLt = cfg.buy) {
  const r = rsi(c, cfg.n);
  const out = [];
  for (let i = cfg.sma; i < c.length - 1; i++) {
    const sma200 = mean(c.slice(i - cfg.sma + 1, i + 1));
    if (!(r[i] < buyLt) || !(c[i] > sma200)) continue;
    let j = i + 1;
    for (; j < c.length; j++) {
      const sma5 = mean(c.slice(j - cfg.exitSma + 1, j + 1));
      if (c[j] > sma5 || j - i >= cfg.maxDays) break;
    }
    if (j >= c.length) break; // operação ainda aberta no fim da série: fora da conta
    out.push({ i, j, ret: c[j] / c[i] - 1 });
    i = j; // sem sobreposição
  }
  return out;
}
