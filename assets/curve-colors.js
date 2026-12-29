// Cor de cada curva dos gráficos escolhida pelo usuário (29/12/2026, pedido do usuário: ler melhor o gráfico).
// prefs.apCol = { curva: "#rrggbb" } (nuvem com as prefs); sem escolha = cor padrão do tema.
// Chaves: price (linha do preço), as curvas de INDICATORS (ma20…rsi) e "s:TICKER" (ativo na comparação: a cor é
// do ticker, não da posição na lista, então tirar um ativo não troca a cor dos outros).
import { esc } from "./format.js";
import { pal } from "./theme.js";

/** Paletas prontas, distintas entre si: tons claros para os temas escuros e fechados para os claros. */
export const SWATCHES = [
  ["#ef4444", "Vermelho"],
  ["#f97316", "Laranja"],
  ["#eab308", "Amarelo"],
  ["#84cc16", "Limão"],
  ["#22c55e", "Verde"],
  ["#14b8a6", "Turquesa"],
  ["#06b6d4", "Ciano"],
  ["#3b82f6", "Azul"],
  ["#8c9bff", "Lavanda"],
  ["#a855f7", "Roxo"],
  ["#ec4899", "Rosa"],
  ["#ffffff", "Branco"],
];
export const SWATCHES_LIGHT = [
  ["#dc2626", "Vermelho"],
  ["#c2410c", "Laranja"],
  ["#a16207", "Mostarda"],
  ["#4d7c0f", "Oliva"],
  ["#15803d", "Verde"],
  ["#0f766e", "Petróleo"],
  ["#0e7490", "Ciano"],
  ["#2563eb", "Azul"],
  ["#6366f1", "Lavanda"],
  ["#9333ea", "Roxo"],
  ["#db2777", "Rosa"],
  ["#111827", "Preto"],
];

const HEX = /^#[0-9a-f]{6}$/i;
const KEY = /^(price|ma20|ma50|ma200|ema20|ema50|vwap|bb|rsi|s:.+)$/;

/** Cor escolhida pelo usuário para a curva, ou null (valor inválido gravado = null). */
export const pickedColor = (prefs, key) => {
  const v = prefs?.apCol?.[key];
  return typeof v === "string" && HEX.test(v) ? v.toLowerCase() : null;
};

/** prefs.apCol com a cor nova (null ou inválida = volta ao padrão). Pura. */
export function withColor(prefs, key, color) {
  const all = { ...(prefs?.apCol ?? {}) };
  if (!KEY.test(key)) return all;
  if (HEX.test(color ?? "")) all[key] = color.toLowerCase();
  else delete all[key];
  return all;
}

/** Cor padrão de cada curva no tema atual. */
export const defaultColor = (key, p = pal()) =>
  ({ ma20: "#8c9bff", ma50: p.info, ma200: p.wait, ema20: "#ec4899", ema50: "#06b6d4", vwap: "#f97316", bb: p.text2, rsi: "#8c9bff" })[key] ?? p.text; // prettier-ignore

export const curveColor = (prefs, key) => pickedColor(prefs, key) ?? defaultColor(key);

/** Botão com a cor atual da curva (abre a paleta). `color` = cor desenhada agora. */
export const colorBtn = (key, label, color) =>
  `<button type="button" class="cv-btn" data-cv="${esc(key)}" data-cv-l="${esc(label)}" aria-label="Cor: ${esc(label)}" title="Trocar a cor: ${esc(label)}"><i style="background:${esc(color)}"></i></button>`;

/** Paleta de uma curva: cores prontas, cor livre e voltar ao padrão. `picked` = escolha atual ou null. */
export function paletteHtml(key, label, picked, color, light = false) {
  const sw = (light ? SWATCHES_LIGHT : SWATCHES)
    .map(
      ([c, n]) =>
        `<button type="button" class="cv-sw" data-cv-set="${c}" aria-pressed="${picked === c}" aria-label="${n}" title="${n}"><i style="background:${c}"></i></button>`,
    )
    .join("");
  return `<div class="cv-pal-h"><span>Cor: <b>${esc(label)}</b></span><button type="button" class="cv-reset" data-cv-reset${picked ? "" : " disabled"}>Voltar ao padrão</button></div><div class="cv-sws" role="group" aria-label="Cores para ${esc(label)}">${sw}</div><label class="cv-free">Outra cor <input type="color" data-cv-free value="${HEX.test(color) ? color : "#8c9bff"}"></label>`;
}

/** Curva do IFR no Raio X (SVG) segue a cor do IFR 14: variável lida pelo CSS. */
export function applyCurveVars(prefs, root = document.documentElement) {
  const c = pickedColor(prefs, "rsi");
  if (root.style.getPropertyValue("--cv-rsi") === (c ?? "")) return;
  if (c) root.style.setProperty("--cv-rsi", c);
  else root.style.removeProperty("--cv-rsi");
}
