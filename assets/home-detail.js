// Início: leitura e detalhe do pêndulo (linhas agrupadas, janela, fim de semana). Extraído de home-view.js.
// Início: o cockpit do dia. Em uma tela: a sessão de NY, o pulso do mercado, a carteira, o fluxo, a agenda e as
// manchetes. Só lê o estado; não busca nada novo.
// Partes de cálculo puras e testadas: sessionLine, pulseTiles, agendaNext, portfolioBrief, pendulumReading,
// sparkPath, donutArcs, regimeWord. Direção visual: docs/design/measured-equilibrium-philosophy.md.
import { esc, num, pct } from "./format.js";
import { state } from "./state.js";
import { PEND_ZONES } from "./regime-zones.js";
import { UP_W } from "./weekend-pulse.js";
import { revDetailHtml } from "./reversal-view.js";
import { it } from "./info-tips.js";

import { HMS, measuredAt, movesHtml, speedHtml } from "./home-regime.js";

/** Detalhe do pêndulo em linhas: rótulo à esquerda, valor à direita, nota curta embaixo; agrupadas por tema. */
import { BLOCK_SHORT, PEND_WIN } from "./home-view.js";

// Gaveta do detalhe: a escolha do usuário vale até recarregar a página.
let heroDetailOpen = null;
globalThis.document?.addEventListener(
  "toggle",
  (e) => e.target.matches?.("[data-hero-detail]") && (heroDetailOpen = e.target.open),
  true,
);

export const dRow = (label, value, note = "", cls = "") =>
  `<div class="hm-dr"><span class="hm-dl">${label}</span><b class="hm-dv ${cls}">${value}</b>${note ? `<small class="hm-dn">${note}</small>` : ""}</div>`; // prettier-ignore
export const dGroup = (title, rows) => (rows.filter(Boolean).length ? `<div class="hm-dg"><span class="hm-dgh">${title}</span>${rows.join("")}</div>` : ""); // prettier-ignore
export const sgnPts = (x) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(Math.round(x))}`;
export const toneOf = (x) => (x > 0 ? "up" : x < 0 ? "dn" : "mid");
/** Barrinha de −100 a +100 com marca no zero, para comparar blocos de um olhar. */
export const dBar = (x) =>
  `<i class="hm-dbar" aria-hidden="true"><i class="${toneOf(x)}" style="${x >= 0 ? `left:50%;width:${(Math.min(100, x) / 2).toFixed(1)}%` : `right:50%;width:${(Math.min(100, -x) / 2).toFixed(1)}%`}"></i></i>`; // prettier-ignore

export function pendWinHtml(hk) {
  const b = Object.entries(PEND_WIN)
    .map(
      ([k, w]) =>
        `<button data-pend-h="${k}" aria-pressed="${k === hk}" title="${esc(w.label)}">${w.btn}</button>`,
    ) // prettier-ignore
    .join("");
  const busy = !!state.pendBusy;
  const at = state.pendAt ? ` · última: ${new Date(state.pendAt).toLocaleTimeString("pt-BR")}` : "";
  const rf = `<button class="hm-prf${busy ? " spin" : ""}" data-action="pend-refresh" ${busy ? "disabled aria-busy=\"true\"" : ""} title="Atualizar só o pêndulo agora: cotações das razões de risco e barras de 5 min, sem esperar o ciclo${at}" aria-label="Atualizar só o pêndulo"><span aria-hidden="true">⟳</span></button>`; // prettier-ignore
  return `<div class="seg hm-pwin" role="group" aria-label="Janela do pêndulo">${rf}${b}</div>`;
}

export function pendReadHtml(r, hk = "1d") {
  if (!r) return `${pendWinHtml(hk)}<p class="hm-pread idle">Lendo as razões de risco…</p>`;
  const sign = r.score > 0 ? "+" : r.score < 0 ? "−" : "";
  return `${pendWinHtml(hk)}<div class="hm-pread" title="Nota do regime (−100 a +100), o humor do mercado agora: 15 razões de risco em 3 blocos de peso igual (EUA, mundo e câmbio/commodities), cada uma com o preço mais novo que existe no momento (pregão, pré/pós, futuros ou bolsa de fora aberta). Na janela de 1 dia pesam amplitude 40%, força em desvios 40% e VIX (nível, curva e rumo agora) 20%; o longo prazo fica na linha MM200 + crédito. Fora do padrão = razão que anda 1,5 desvio ou mais contra o contexto. Faixas: −100 a −60 defesa forte, −60 a −20 defesa, −20 a +20 neutro, +20 a +60 risco, +60 a +100 risco forte.">
    <b class="hm-pscore ${r.zone.tone}">${sign}${Math.abs(r.score)}</b>
    <div class="hm-pbar" aria-hidden="true">${PEND_ZONES.map((z) => `<span class="${z.tone}${z.key === r.zone.key ? " on" : ""}">${esc(z.label)}</span>`).join("")}<i style="left:${((r.score + 100) / 2).toFixed(1)}%"></i></div>
    <span class="hm-pzone"><b class="${r.zone.tone}">${esc(r.label)}</b> · ${esc(r.depth)}</span>
    ${r.at ? `<small class="hm-pat" title="Hora (Brasília) do dado mais novo que a nota considera${r.weekend ? ": cotação do cripto" : ""}">medido ${esc(measuredAt(r.at))}${r.weekend ? " · fds" : ""}</small>` : r.asOf ? `<small class="hm-pat">${esc(r.asOf)}</small>` : ""}
    ${r.feed ? `<small class="hm-pat hm-pfeed tt" title="${esc(r.feed)}. De onde vem cada dado da nota agora: no pregão, os preços do pregão; no pré e no pós, futuros e o pré/pós dos ETFs; de madrugada, futuros e bolsas de fora abertas. VIX pelos futuros de VIX (VIXY) no pré/pós; sem eles, estimado pelo S&P.">${esc(r.feed.split(" · ")[0])} ⓘ</small>` : ""}
    ${r.moves ? movesHtml(r.moves, r.steps) : ""}
    ${r.speed ? speedHtml(r.speed) : ""}
    ${r.move == null || r.moves ? "" : `<span class="hm-pmove ${r.move > 0 ? "up" : r.move < 0 ? "dn" : ""}">${r.move > 0 ? "▲" : r.move < 0 ? "▼" : "="} ${r.move ? `${Math.abs(Math.round(r.move))} ${Math.abs(Math.round(r.move)) === 1 ? "ponto" : "pontos"} na última hora (${r.move > 0 ? "rumo ao risco" : "rumo à defesa"})` : "estável na última hora"}</span>`}
  </div>`;
}

/** Linhas do fim de semana no detalhe: cada cripto desde sexta 16h e como entra na nota. */
export function weekendRows(r) {
  const wk = r.weekend;
  const rows = wk.items.map((x) => dRow(esc(x.label), `${pct(x.chg, 1)}`, `${num(x.z, 1)}σ desde sexta 16h (NY)`, toneOf(x.chg))); // prettier-ignore
  const note = `Nota de sexta: ${sgnPts(r.fri)} (agulha clara). Bitcoin e Ether meio a meio × correlação Bitcoin × S&P (${num(wk.rho, 2)}); queda pesa inteira, alta ${num(UP_W, 2)}. No estudo (2017–2026) o cripto do fds antecipou a ABERTURA de segunda (acerto de direção ~62%), não o fechamento. Domingo à noite voltam futuros, câmbio e Ásia.`; // prettier-ignore
  return { group: dGroup("Fim de semana · prévia pelo cripto", rows), note: `<span class="hm-pses" title="Estudo: Mourey, Shahrour e Șoiman (Finance Research Letters, 2025). Leitura em modo sombra.">${esc(note)}</span>` }; // prettier-ignore
}
/** Detalhe do pêndulo (blocos, fora do padrão, radar): no desktop fica à esquerda, embaixo do texto. */
/** Detalhe do pêndulo (blocos, fora do padrão, longo prazo): no desktop fica à esquerda, embaixo do texto. */
export function pendDetailHtml(r, rev = null) {
  if (!r) return "";
  const wk = r.weekend ? weekendRows(r) : null;
  // celular: recolhido (é estudo, não decisão; ocupava ~1.100 px acima da carteira); computador: aberto.
  // A escolha do usuário vale até recarregar a página (heroDetailOpen).
  const open = heroDetailOpen ?? !(globalThis.matchMedia?.("(max-width: 760px)").matches ?? false);
  return `<details class="hm-hero-d" data-hero-detail${open ? " open" : ""}>
    <summary class="hm-dsum">Detalhes do regime <small>módulos, razões e radar</small></summary>
    <div class="hm-dcol">${wk ? wk.group : ""}
    ${
      !r.weekend && r.parts?.length > 1
        ? dGroup(
            `Como a nota ${sgnPts(r.score)} se forma`,
            r.parts.map((x) => dRow(esc(x.label), `${dBar(x.pts)}${sgnPts(x.pts)}`, esc(x.hint), toneOf(Math.round(x.pts)))), // prettier-ignore
          )
        : ""
    }
    ${
      r.blocks.length > 1
        ? dGroup(
            r.weekend ? "Módulos · fechamento de sexta" : "Módulos",
            r.blocks.flatMap((b) => [
              dRow(
                esc(BLOCK_SHORT[b.id] ?? b.label),
                `${dBar(b.score)}${sgnPts(b.score)}`,
                "",
                toneOf(b.score),
              ),
              ...(b.groups ?? []).map(
                (g) =>
                dRow(`<span class="hm-dsub">${esc(g.label)}</span>`, `${dBar(g.score)}${sgnPts(g.score)}`, "", toneOf(g.score)), // prettier-ignore
              ),
            ]),
          )
        : ""
    }
    </div>${wk ? wk.note : ""}
    ${r.breadth ? `<span class="hm-pses">${esc(r.breadth)}</span>` : ""}
    ${
      r.outliers.length
        ? `<span class="hm-pout">Fora do padrão: ${r.outliers
            .slice(0, 3)
            .map((o) => `${esc(o.label)} (${o.z > 0 ? "+" : "−"}${num(Math.abs(o.z), 1)}σ)`)
            .join(" · ")}</span>`
        : ""
    }
    ${r.warn ? `<span class="hm-pwarn">⚠ ${esc(r.warn)}</span>` : ""}
    ${revDetailHtml(rev)}
    <em class="hm-pses">${r.at ? `dado de ${HMS.format(new Date(r.at * 1000))} ${it(r.session)}` : esc(r.session)}</em>
    <button class="hm-hist-btn" data-reg-hist>Como andou o regime <span aria-hidden="true">›</span></button>
  </details>`;
}
