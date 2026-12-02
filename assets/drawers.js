// Painéis laterais de detalhe: ativo e atualização manual.
import { dateBR, esc, num, pct } from "./format.js";
import { state, store } from "./state.js";
import { openDrawer, seriesOf } from "./charts.js";
import { apChip, assetPanelHtml, mountAssetPanel } from "./asset-pop.js";
import { ASSETS } from "./universe.js";

export function openAsset(code) {
  const a = state.snap.assets[code];
  const s = seriesOf(code);
  if (!a?.ok || !s) return;
  const pane = { dates: state.prices.dates, close: s };
  const sym = ASSETS[code]?.yahoo ?? code;
  const chips = [
    apChip("Momentum", `${Math.round(a.momentum)}`, `Faixa: ${a.band}`),
    apChip("Fluxo", esc(a.flow)),
    apChip("IFR", num(a.rsi, 0), a.timing ? `Momento: ${a.timing}` : ""),
    apChip("vs MM50", pct(a.vsMa50)),
    apChip("Do topo 52s", pct(a.fromHigh)),
    apChip("Mais", "⋯", [`Preço: ${num(a.price, 2)} ${a.unit}`, `No ano: ${pct(a.ytd)} · 1 ano: ${pct(a.r1y)}`, `Último preço real: ${dateBR(a.lastReal)}`].join("\n")), // prettier-ignore
  ].join("");
  openDrawer(
    `<h2 style="padding-right:30px"><span class="tk">${a.code}</span> ${esc(a.name)} ${a.stale ? `<span class="tag sell">defasado</span>` : ""}</h2>
    ${assetPanelHtml(sym, pane, null, `<div class="ap-chips">${chips}</div>`)}`,
    () => mountAssetPanel(sym, pane),
  );
}

export function openManual() {
  const stored = store.get("pendulo.manual", null);
  openDrawer(`<h2 style="padding-right:30px">Atualização manual de preços</h2>
    <div class="card"><p>Cole linhas <code>TICKER;preço</code> (ex.: <code>SPY;774,14</code>). O preço <b>sobrescreve o último pregão</b> do ticker e o resultado é recalculado na hora. Fica salvo só neste navegador e é descartado quando um <code>prices.json</code> novo for publicado.</p>
      <textarea id="manualTxt" placeholder="SPY;774,14&#10;GLD;412,30" aria-label="Preços manuais"></textarea>
      <p><button class="btn primary" data-action="apply-manual">Aplicar</button> <button class="btn" data-action="export-prices">Exportar prices.json</button>
      ${stored ? `<button class="btn" data-action="reset-manual">Descartar ajustes</button>` : ""}</p><p id="manualMsg" class="note" role="status"></p></div>`);
}
