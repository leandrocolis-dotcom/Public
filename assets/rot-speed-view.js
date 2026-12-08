// Fluxo › Rotação relativa: tabela "Velocidade do fluxo" e contas da transição entre janelas (puros, sem DOM). Extraído de flow-view.js.
import { esc, num, signed } from "./format.js";
import { SPEED_LEVELS } from "./rot-intraday.js";

/**
 * Tabela de velocidade: board = linhas de speedBoard já ordenadas; qOf = quadrante por ativo;
 * sel = ativos focados (Set); color = cor do quadrante; intra = janela intradiária (unidade /h).
 */
export function speedTableHtml(board, { intra, qOf, sel, color }) {
  const unit = intra ? "h" : "pregão";
  const dd = 2;
  const max = Math.max(3, ...board.map((r) => r.rel));
  return `<table class="rspd-t"><thead><tr><th>Ativo</th><th>Intensidade <span class="dim">(× ritmo típico)</span></th><th class="num">Força /${unit}</th><th class="num">Momento /${unit}</th></tr></thead><tbody>${board
    .map((r) => {
      const col = color(qOf[r.sym]);
      return `<tr class="click${sel.has(r.sym) ? " sel" : ""}" data-rspd="${esc(r.sym)}" title="${esc(`${r.label}: ${qOf[r.sym]} · ${r.level.label}`)}">
          <td><span class="rspd-dot" style="--q:${col}"></span>${esc(r.label)}</td>
          <td><span class="rspd-bar"><span class="rspd-fill lv-${r.level.id}" style="width:${Math.min(100, (r.rel / max) * 100).toFixed(1)}%;--q:${col}"></span></span> <b>${num(r.rel, 1)}x</b> <span class="rspd-lv lv-${r.level.id}">${r.level.label}</span></td>
          <td class="num ${r.vx >= 0 ? "pos" : "neg"}">${signed(r.vx, dd)}</td>
          <td class="num ${r.vy >= 0 ? "pos" : "neg"}">${signed(r.vy, dd)}</td></tr>`;
    })
    .join("")}</tbody></table>
      <p class="note">Velocidade medida no próprio gráfico, nos 2 últimos trechos: <b>força /${unit}</b> = pontos de força relativa ganhos ou perdidos por ${intra ? "hora" : "pregão"} (1 ponto ≈ 1% de desempenho contra o benchmark, suavizado; ▲ ganhando, ▼ perdendo); <b>momento /${unit}</b> = aceleração (▲) ou freio (▼). <b>Intensidade</b> = distância percorrida no gráfico ÷ ritmo típico do grupo nesta janela (mediana de todos os trechos): ${SPEED_LEVELS.slice()
        .reverse()
        .map((l) => `${l.label} ${l.min ? `≥ ${num(l.min, 1)}x` : "< 0,5x"}`)
        .join(
          " · ",
        )}. Não é preço por minuto: preço em dólares não se compara entre ativos; força relativa sim (ações, moedas e juros na mesma régua). Toque numa linha para focar.</p>`;
}

const lerp = (a, b, e) => a + (b - a) * e;
/** Curva da transição entre janelas (entra e sai devagar), p de 0 a 1. */
export const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
/** Cauda no meio da transição: cada ponto vai do desenho anterior (reamostrado) ao novo; sem anterior, o novo. */
export const tweenTail = (from, to, e) =>
  from.length
    ? to.map((p, k) => ({ ...p, x: lerp(from[k].x, p.x, e), y: lerp(from[k].y, p.y, e) }))
    : to;
/** Faixa do eixo [min, max] no meio da transição. */
export const tweenRange = (a, b, e) => [lerp(a[0], b[0], e), lerp(a[1], b[1], e)];
