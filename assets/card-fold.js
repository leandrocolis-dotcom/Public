// Quadros recolhíveis da Carteira (07/12/2026, pedido do usuário): todo quadro (.card) das abas da Carteira
// ganha "–/+" para recolher até o título, e as tabelas com linha de totais (tfoot) ganham "Σ", que esconde as
// linhas dos ativos e deixa só cabeçalho + totais (forma resumida). Estado em prefs.walletFold
// ({ chave: "min" | "sum" }), que sincroniza na nuvem com as prefs.
import { BASE_GROUPS, savePrefs, state } from "./state.js";

/** Chave estável do quadro: aba + título (sem números, que mudam com o preço); sem título, a posição. */
export function foldKey(tab, title, idx) {
  const t = String(title ?? "")
    .replace(/[\d.,%$R]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .slice(0, 40);
  return `${tab}:${t || `q${idx}`}`;
}

/** Próximo estado ao tocar num botão: o mesmo botão de novo volta ao normal. */
export const nextFold = (cur, btn) => (cur === btn ? undefined : btn);

// quadros: cartões (.card) e os blocos próprios da Carteira (topo, termômetro, painéis, seções das tabelas)
const QUAD = ".card, .pf-kpis, .pf-bias, .pf-panel, .pf-sec";
const NAME = {
  "pf-kpis": "Resumo da carteira",
  "pf-bias": "Termômetro da carteira",
  "pf-panel": "Painel",
};
const HEAD = ":scope > h2, :scope > h3, :scope > .lab, :scope > .pf-btg-head, :scope > .pf-bar, :scope > .pf-ph, :scope > header, :scope > .card-head, :scope > div:first-child > h3, :scope > div:first-child > h2"; // prettier-ignore

/** Ticker do quadro quando ele é de um ativo só (data-sym, data-asym ou .cv-sym), ou null. */
export function tickerOf(c) {
  // só quadro de UM ativo: tabela com vários ativos não ganha o nome do primeiro
  const set = new Set(
    [...c.querySelectorAll(".cv-sym, [data-sym], [data-asym]")]
      .map((el) => (el.dataset.sym || el.dataset.asym || el.textContent || "").trim())
      .filter((t) => /^[A-Z0-9^][A-Z0-9.=^-]{0,11}$/.test(t)),
  );
  return set.size === 1 ? [...set][0] : null;
}

/** Depois de cada render: põe os botões e aplica o estado salvo. Só nas abas da Carteira. */
export function foldCards(root, tab) {
  // pela seção de ORIGEM da aba: vale também com a aba promovida ou levada a outra seção (navMove, 14/12/2026)
  const home = BASE_GROUPS.find((g) => g.tabs.includes(tab))?.id;
  if (!root || !["wallet", "ifr"].includes(home)) return; // Carteira e aba IFR (10/12/2026)
  const saved = state.prefs.walletFold ?? {};
  const cards = [...root.querySelectorAll(QUAD)].filter(
    // avisos fecháveis (.dismissible) já têm o ✕ no mesmo canto: não recebem –/Σ (ficavam um em cima do outro)
    (c) =>
      !c.matches("form, .dismissible") &&
      !c.parentElement?.closest(QUAD) &&
      !c.classList.contains("empty"),
  );
  cards.forEach((c, i) => {
    const hd = c.querySelector(HEAD);
    const name = Object.keys(NAME).find((k) => c.classList.contains(k));
    // quadro de um ativo sem título (ex. cartões da aba Velas): recolhido mostra o ticker, e o estado fica preso
    // ao ativo, não à posição na lista (que muda com a ordenação) — pedido do usuário, 14/12/2026
    const tk = hd ? null : tickerOf(c);
    // ticker vai inteiro na chave (foldKey tira dígitos e "R": ARKK e AKK não podem dividir o estado)
    const key = tk
      ? `${tab}:@${tk.toLowerCase()}`
      : foldKey(
          tab,
          (hd && (hd.querySelector("h2, h3, .lab, b, strong") ?? hd).textContent) ||
            (name && NAME[name]),
          i,
        );
    c.classList.add("fold-q");
    if (!hd) c.dataset.foldName = tk || (name && NAME[name]) || "Quadro";
    c.dataset.foldKey = key;
    hd?.classList.add("fold-hd");
    const hasSum = !!c.querySelector("table tfoot");
    if (!c.querySelector(":scope > .fold-ctl")) {
      const bar = document.createElement("span");
      bar.className = "fold-ctl";
      bar.innerHTML = `${hasSum ? `<button type="button" class="fold-btn" data-fold="sum" title="Forma resumida: só a linha de totais">Σ</button>` : ""}<button type="button" class="fold-btn" data-fold="min" title="Recolher ou expandir o quadro"></button>`; // prettier-ignore
      c.prepend(bar);
    }
    const st = saved[key];
    c.classList.toggle("fold-min", st === "min");
    c.classList.toggle("fold-sum", st === "sum" && hasSum);
    c.classList.toggle("fold-nohd", !hd);
    const minBtn = c.querySelector(':scope > .fold-ctl [data-fold="min"]');
    if (minBtn) {
      minBtn.textContent = st === "min" ? "+" : "–";
      minBtn.setAttribute("aria-expanded", String(st !== "min"));
    }
    c.querySelector(':scope > .fold-ctl [data-fold="sum"]')?.setAttribute("aria-pressed", String(st === "sum")); // prettier-ignore
  });
}

let bound = false;
/** Um ouvinte só (delegado): troca o estado do quadro, salva e reaplica sem refazer a tela. */
export function initCardFold() {
  if (bound) return;
  bound = true;
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.(".fold-ctl [data-fold]");
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const card = b.closest(".fold-q");
    const key = card?.dataset.foldKey;
    if (!key) return;
    const all = { ...(state.prefs.walletFold ?? {}) };
    const nxt = nextFold(all[key], b.dataset.fold);
    if (nxt) all[key] = nxt;
    else delete all[key];
    state.prefs.walletFold = all;
    savePrefs();
    foldCards(document.getElementById("view"), state.prefs.tab);
  });
}
