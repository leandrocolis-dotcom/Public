// Raio-X da carteira no cartão Contas BTG ("Alavanca Visível", docs/design/RAIO-X.md + raio-x-canvas.png).
// Exterior pela carteira avaliada (as mesmas linhas da tabela, preço ao vivo/pré/pós): exposição nocional em
// torno do zero, por estratégia e por subjacente; Brasil por indexador; moeda. Só HTML: as contas estão em
// assets/exposure.js.
import { esc, num } from "./format.js";
import { currencyMix, offshoreExposure, onshoreIndexers } from "./exposure.js";

const xTxt = (x, sign = true) =>
  x == null ? "–" : `${sign && x > 0.005 ? "+" : x < -0.005 ? "−" : ""}${num(Math.abs(x), 1)}x`;
const usdK = (v) => {
  const a = Math.abs(v ?? 0);
  const s = (v ?? 0) < 0 ? "−" : "";
  return a >= 1000 ? `${s}US$ ${num(a / 1000, 1)} mil` : `${s}US$ ${num(a, 0)}`;
};
const brlK = (v) => (v >= 1000 ? `R$ ${num(v / 1000, 1)} mil` : `R$ ${num(v ?? 0, 0)}`);
const pctTxt = (w) => (w == null ? "–" : `${num(w * 100, 0)}%`);
const IDX_TONE = { cdi: 1, ipca: 2, pre: 3, fx: 4, cash: 5, other: 6 };

/** Balança em torno do zero: vendido à esquerda, comprado à direita, marcas a cada 1x. */
function balance(ex) {
  const eq = ex.equity || 1;
  const longX = ex.long / eq;
  const shortX = ex.short / eq;
  const maxL = Math.max(3, Math.ceil(longX));
  const maxS = Math.max(1, Math.ceil(shortX));
  const span = maxL + maxS;
  const at = (k) => ((maxS + k) / span) * 100;
  const segs = (rows, sign) =>
    rows
      .filter((r) => Math.sign(r.notional) === sign)
      .sort((a, b) => Math.abs(b.notional) - Math.abs(a.notional))
      .map((r, i) => {
        const w = (Math.abs(r.notional) / eq / span) * 100;
        return `<span class="rx-seg ${sign > 0 ? "l" : "s"}${i ? " k" : ""}" style="width:${w.toFixed(3)}%" title="${esc(r.sym)} · ${usdK(r.notional)} nocional (${xTxt(r.notional / eq)})"></span>`; // prettier-ignore
      })
      .join("");
  const ticks = Array.from({ length: span + 1 }, (_, i) => i - maxS)
    .map(
      (k) =>
        `<i class="rx-tk${k ? "" : " z"}" style="left:${at(k).toFixed(3)}%"><b>${k ? `${k < 0 ? "−" : ""}${Math.abs(k)}x` : "0"}</b></i>`,
    ) // prettier-ignore
    .join("");
  return `<div class="rx-bal" role="img" aria-label="Exposição: ${xTxt(longX, false)} comprado, ${xTxt(shortX, false)} vendido">
    <div class="rx-side"><span>vendido</span><span>comprado</span></div>
    <div class="rx-track">${ticks}
      <div class="rx-clip"><div class="rx-l" style="left:${at(0).toFixed(3)}%">${segs(ex.rows, 1)}</div>
      <div class="rx-s" style="right:${(100 - at(0)).toFixed(3)}%">${segs(ex.rows, -1)}</div></div>
    </div>
  </div>`;
}

/**
 * positions: [{ sym, value, name? }] (US$, carteira avaliada); cashUsd; items: produtos do Brasil
 * [{ name, value }]; fx: dólar em reais; onshore: total do Brasil em reais. Devolve "" sem nada para mostrar.
 */
export function raioXHtml({
  positions = [],
  cashUsd = 0,
  items = [],
  fx = null,
  onshore = 0,
} = {}) {
  const ex = offshoreExposure(positions, cashUsd);
  const idx = onshoreIndexers(items);
  const cur = fx > 0 ? currencyMix(ex.equity * fx, idx, onshore) : null;
  const parts = [];
  if (ex.equity > 0) {
    const side = ex.netX > 0.05 ? "comprado" : ex.netX < -0.05 ? "vendido" : "neutro";
    parts.push(`<section class="rx-sec">
      <span class="rx-lab">Exposição do exterior</span>
      <div class="rx-hero"><b title="Exposição líquida: nocional comprado menos vendido, sobre o patrimônio do exterior (posições + caixa)">${xTxt(ex.netX)}</b><small>${side} · ${usdK(ex.net)} sobre ${usdK(ex.equity)}</small></div>
      ${balance(ex)}
      <div class="rx-cells">
        <div title="Comprado + vendido, sobre o patrimônio do exterior"><small>Bruta</small><b>${xTxt(ex.grossX, false)}</b></div>
        <div title="Comprado − vendido, sobre o patrimônio do exterior"><small>Líquida</small><b>${xTxt(ex.netX)}</b></div>
        <div title="Caixa em dólar sobre o patrimônio do exterior"><small>Caixa</small><b>${pctTxt(ex.cashW)}</b></div>
      </div>
    </section>`); // prettier-ignore
    parts.push(`<section class="rx-sec">
      <span class="rx-lab">Por estratégia</span>
      <ul class="rx-rows">${ex.strategies
        .map(
          (s) =>
            `<li><i class="rx-dot ${s.k}"></i><span class="rx-n">${esc(s.label)}${s.syms.length ? `<small>${esc(s.syms.join(" · "))}</small>` : ""}</span><span class="rx-v">${usdK(s.value)}<small>${pctTxt(s.w)} · ${xTxt(ex.equity ? s.notional / ex.equity : 0)}</small></span></li>`,
        )
        .join("")}</ul>
    </section>`); // prettier-ignore
    const top = Math.max(1, ...ex.unders.map((u) => Math.abs(u.x ?? 0)));
    if (ex.unders.length)
      parts.push(`<section class="rx-sec">
      <span class="rx-lab">Por subjacente · nocional</span>
      <ul class="rx-unders">${ex.unders
        .map(
          (u) =>
            `<li title="${esc(u.syms.join(", "))}: ${usdK(u.notional)} de exposição"><div class="rx-uh"><span>${esc(u.name)} <small>${esc(u.syms.join(" · "))}</small></span><span class="rx-uv">${usdK(u.notional)} · ${xTxt(u.x)}</span></div><div class="rx-ub"><span class="${u.notional < 0 ? "s" : "l"}" style="width:${((Math.abs(u.x ?? 0) / top) * 100).toFixed(2)}%"></span></div></li>`,
        )
        .join("")}</ul>
    </section>`); // prettier-ignore
  }
  if (idx.length) {
    const total = idx.reduce((a, r) => a + r.value, 0);
    parts.push(`<section class="rx-sec">
      <div class="rx-labrow"><span class="rx-lab">Brasil por indexador</span><small>${brlK(total)}</small></div>
      <div class="rx-stack" role="img" aria-label="${idx.map((r) => `${esc(r.label)} ${pctTxt(r.w)}`).join(", ")}">${idx.map((r) => `<span class="ix t${IDX_TONE[r.k]}" style="flex:${r.w.toFixed(4)}" title="${esc(r.label)} · ${brlK(r.value)} · ${pctTxt(r.w)}"></span>`).join("")}</div>
      <ul class="rx-leg">${idx.map((r) => `<li><i class="ix t${IDX_TONE[r.k]}"></i>${esc(r.label)} <b>${pctTxt(r.w)}</b></li>`).join("")}</ul>
    </section>`); // prettier-ignore
  }
  if (cur)
    parts.push(`<section class="rx-sec">
      <div class="rx-labrow"><span class="rx-lab">Moeda</span><small>exterior + fundo cambial</small></div>
      <div class="rx-cur"><b>${pctTxt(cur.w)} em dólar</b><small>${brlK(cur.usdBrl)} de ${brlK(cur.usdBrl + cur.brlBrl)}</small></div>
      <div class="rx-fx" role="img" aria-label="${pctTxt(cur.w)} em dólar, ${pctTxt(1 - cur.w)} em real"><span class="usd" style="flex:${cur.w.toFixed(4)}"></span><span class="brl" style="flex:${(1 - cur.w).toFixed(4)}"></span></div>
      <div class="rx-fxl"><span>US$</span><span>R$</span></div>
    </section>`); // prettier-ignore
  return parts.length ? `<div class="rx">${parts.join("")}</div>` : "";
}
