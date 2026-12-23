// Incluir/retirar um ativo do Raio X de qualquer tela (23/12/2026, pedido do usuário): com o mouse em cima do ativo
// aparece o botão "＋ Incluir no Raio X" ou "− Tirar do Raio X". No toque não existe passar o mouse: a janela do ativo
// tem o mesmo botão (rxButton). A lista é a da aba Carteira › Raio X (prefs.raiox.syms, nuvem com as prefs).
import { esc } from "./format.js";
import { RX_MAX } from "./raiox.js";
import { hooks, savePrefs, state } from "./state.js";
import { toast } from "./widgets.js";

/** O Raio X só lê ações e ETFs dos EUA: fora bolsas de fora/B3 (ponto), índices, futuros/câmbio, cestas e cripto. */
export const rxAble = (sym) => /^[A-Z][A-Z0-9-]*$/.test(sym ?? "") && !/-USD$/.test(sym);

/** Ativos do Raio X gravados nas preferências. */
export const rxSyms = (prefs) => (Array.isArray(prefs?.raiox?.syms) ? prefs.raiox.syms : []);

/** Inclui (se está fora) ou tira (se está dentro). Puro: { syms, on, full }; full = lista cheia, nada muda. */
export function rxToggle(list, sym, max = RX_MAX) {
  if (list.includes(sym)) return { syms: list.filter((s) => s !== sym), on: false, full: false };
  if (list.length >= max) return { syms: [...list], on: false, full: true };
  return { syms: [...list, sym], on: true, full: false };
}

const label = (on, sym) => (on ? `− Tirar ${sym} do Raio X` : `＋ Incluir ${sym} no Raio X`);

/** Botão da janela do ativo (PC e celular); vazio para ativo que o Raio X não lê. */
export function rxButton(sym) {
  if (!rxAble(sym)) return "";
  const on = rxSyms(state.prefs).includes(sym);
  return `<button type="button" class="ap-ctl-btn" data-rx-tg="${esc(sym)}" aria-pressed="${on}" title="Lista da aba Carteira › Raio X">${esc(label(on, sym))}</button>`;
}

/** Aplica, grava e atualiza os botões à vista. Devolve true se mudou. */
function toggle(sym) {
  const r = rxToggle(rxSyms(state.prefs), sym);
  if (r.full) {
    toast(`Raio X cheio (${RX_MAX} ativos): tire um para incluir ${sym}.`, "warn");
    return false;
  }
  state.prefs.raiox = { ...state.prefs.raiox, syms: r.syms };
  savePrefs();
  for (const b of document.querySelectorAll("[data-rx-tg]"))
    if (b.dataset.rxTg === sym) {
      b.textContent = label(r.on, sym);
      b.setAttribute("aria-pressed", String(r.on));
    }
  if (state.prefs.tab === "raiox") hooks.render();
  return true;
}

const HOST = "[data-sym],[data-an-sym],[data-hold],[data-home-sym]";
/** Ativo debaixo do mouse: { sym, box } (box = área que mantém o botão aberto) ou null. */
function assetAt(target) {
  const h = target.closest?.(HOST);
  // blocos inteiros da página do ativo (com id) e o botão "Gráfico completo" não são "um ativo" na tela
  if (!h || h.id || h.matches(".rx-full")) return null;
  const sym = h.dataset.sym ?? h.dataset.anSym ?? h.dataset.hold ?? h.dataset.homeSym;
  if (!rxAble(sym)) return null;
  if (h.tagName !== "TR") return { sym, box: h.closest("td") ?? h };
  // linha clicável: só a célula do ticker (a linha inteira abriria o botão a cada passada do mouse)
  const cell = [...h.cells].find((c) => c.textContent.includes(sym)) ?? h.cells[0];
  return cell?.contains(target) ? { sym, box: cell } : null;
}

const SHOW_MS = 180;
const HIDE_MS = 250;
let pop = null; // botão aberto
let cur = null; // { sym, box }
let showT = 0;
let hideT = 0;
let watchT = 0;
const mouse = { x: 0, y: 0 };

function close() {
  clearTimeout(showT);
  clearTimeout(hideT);
  clearInterval(watchT);
  pop?.remove();
  pop = null;
  cur = null;
}

function open(a) {
  close();
  if (!a.box.isConnected) return; // a tela redesenhou na espera
  cur = a;
  const on = rxSyms(state.prefs).includes(a.sym);
  pop = document.createElement("button");
  pop.type = "button";
  pop.className = `rx-hov${on ? " on" : ""}`;
  pop.textContent = label(on, a.sym);
  pop.addEventListener("click", (e) => {
    e.stopPropagation(); // não abre a janela do ativo nem fecha o que está aberto
    if (!toggle(a.sym)) return close();
    const now = rxSyms(state.prefs).includes(a.sym);
    pop.textContent = now ? `✓ ${a.sym} no Raio X` : `✓ ${a.sym} fora do Raio X`;
    pop.classList.toggle("on", now);
    clearInterval(watchT); // confirma e some
    clearTimeout(hideT);
    hideT = setTimeout(close, 1200);
  });
  document.body.appendChild(pop);
  place(a.box);
  watchT = setInterval(follow, 200);
}

function place(box) {
  const r = box.getBoundingClientRect();
  const { width: w, height: h } = pop.getBoundingClientRect();
  const z = w / pop.offsetWidth || 1; // zoom da tela (− 100% +): as medidas vêm ampliadas, o left/top não
  // tabela: à direita da célula, para o mouse seguir livre para a linha de cima ou de baixo; resto: em cima do ativo
  const side = box.matches("td, th") && r.right + w + 4 < innerWidth;
  const left = side ? r.right - 6 : Math.max(4, Math.min(r.left, innerWidth - w - 4));
  const top = side ? r.top + (r.height - h) / 2 : r.top - h + 2 > 4 ? r.top - h + 2 : r.bottom - 2;
  pop.style.left = `${left / z}px`;
  pop.style.top = `${top / z}px`;
}

/** A tela se redesenha com o mouse parado: o botão segue o mesmo ativo ou troca para o que ficou embaixo do mouse. */
function follow() {
  const el = document.elementFromPoint(mouse.x, mouse.y);
  if (!el || pop.contains(el)) return;
  const a = assetAt(el);
  if (a?.sym === cur.sym) place((cur = a).box);
  else if (a) open(a);
  else if (!cur.box.isConnected) close();
}

/** Liga o passar do mouse e o botão da janela do ativo (uma vez). */
export function initRxHover() {
  if (typeof document === "undefined" || initRxHover.done) return;
  initRxHover.done = true;
  document.addEventListener(
    "pointermove",
    (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    },
    { passive: true },
  );
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse" || e.buttons) return;
    if (pop && (pop.contains(e.target) || cur.box.contains(e.target))) return clearTimeout(hideT);
    clearTimeout(showT);
    const a = assetAt(e.target);
    if (a) showT = setTimeout(() => open(a), SHOW_MS);
    else if (pop) {
      clearTimeout(hideT);
      hideT = setTimeout(close, HIDE_MS);
    }
  });
  document.addEventListener("pointerdown", (e) => !pop?.contains(e.target) && close(), true);
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
  document.documentElement.addEventListener("mouseleave", close);
  addEventListener("scroll", close, { passive: true, capture: true });
  addEventListener("resize", close);
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-rx-tg]");
    if (b) toggle(b.dataset.rxTg);
  });
}
