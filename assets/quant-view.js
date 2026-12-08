// Quant Aberto na aba Análise: notas do S&P 500 (estilo Seeking Alpha), carteira Top 20 do mês (estilo ProPicks),
// diário fora da amostra e calibração. Dados de data/quant*.json (cron diário). Cálculo em assets/quant.js.
import { FACTORS, healthLabel, ratingOf } from "./quant.js";
import { esc, num } from "./format.js";
import { fetchJSON } from "./net.js";
import { hooks, state } from "./state.js";

export const qv = { data: null, journal: null, calib: null, at: 0, loading: false, sector: "", rating: "", q: "", more: 0 }; // prettier-ignore

/** Carrega os arquivos do Quant Aberto (no máximo a cada 30 min). */
let qvP = null; // carga em andamento: quem chamar junto espera a mesma
export function ensureQuant(force = false) {
  if (qvP) return qvP;
  if (!force && Date.now() - qv.at < 30 * 60000) return Promise.resolve();
  qvP = loadQuantFiles().finally(() => (qvP = null));
  return qvP;
}

async function loadQuantFiles() {
  qv.loading = true;
  qv.at = Date.now();
  const [d, j, c] = await Promise.allSettled([
    fetchJSON("data/quant.json"),
    fetchJSON("data/quant-journal.json"),
    fetchJSON("data/quant-calib.json"),
  ]);
  const v = (x) => (x.status === "fulfilled" ? x.value : null);
  qv.data = v(d) ?? qv.data;
  qv.journal = v(j) ?? qv.journal;
  qv.calib = v(c) ?? qv.calib;
  qv.loading = false;
  if (["analysis", "signals", "screener"].includes(state.prefs.tab)) hooks.render();
}

const KEYS = Object.keys(FACTORS);
const gtone = (g) => (!g ? "neutral" : /^A/.test(g) ? "buy" : /^B/.test(g) ? "buy" : /^C/.test(g) ? "wait" : "sell"); // prettier-ignore
const gtag = (g) => `<span class="tag ${gtone(g)} q-grade">${esc(g ?? "–")}</span>`;
const rtag = (r) => {
  const x = ratingOf(r.score);
  return x
    ? `<span class="tag ${x.tone}">${esc(x.label)}</span>${r.capped ? ' <span class="muted" title="Algum fator fraco demais: teto em Manter">⛔</span>' : ""}`
    : `<span class="tag neutral">Sem nota</span>`;
};
const PT_SECTOR = {
  "Information Technology": "Tecnologia",
  "Health Care": "Saúde",
  Financials: "Financeiro",
  "Consumer Discretionary": "Consumo discricionário",
  "Consumer Staples": "Consumo básico",
  "Communication Services": "Comunicação",
  Industrials: "Indústria",
  Energy: "Energia",
  Materials: "Materiais",
  Utilities: "Utilidades públicas",
  "Real Estate": "Imobiliário",
};
const sec = (s) => PT_SECTOR[s] ?? s ?? "–";

/** Bloco de notas quant no detalhe de uma ação (vazio se ela não está no S&P 500). */
export function quantDetailHtml(sym) {
  ensureQuant();
  const r = qv.data?.rows?.find((x) => x.sym === sym);
  if (!r) return "";
  const inTop = (qv.data.top ?? []).includes(sym);
  return `<div class="card"><h3>Quant Aberto${inTop ? ' <span class="tag buy">Top 20 do mês</span>' : ""}</h3>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="font-size:1.6rem;font-weight:700;font-family:var(--mono)">${num(r.score, 2)}</span>${rtag(r)}<span class="muted">Saúde ${esc(healthLabel(r.health) ?? "–")} · ${esc(sec(r.sector))}</span></div>
    <div class="kv" style="margin-top:8px">${KEYS.map((k) => `<div><span>${FACTORS[k].label}</span><b>${gtag(r.g?.[k])} <span class="muted">p${r.f?.[k] ?? "–"}</span></b></div>`).join("")}</div>
    <p class="note">Percentil (p) dentro do setor. Estilo das notas quant do Seeking Alpha, com dados públicos. Material educacional.</p></div>`;
}

/** Filtros e cliques (ligados uma vez). `open(sym)` abre a análise completa. */
export function initQuant(open) {
  document.addEventListener("input", (e) => {
    if (e.target.id === "qSearch") {
      qv.q = e.target.value;
      qv.more = 0;
      hooks.render();
      const el = document.getElementById("qSearch");
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "qSector" || e.target.id === "qRating") {
      qv[e.target.id === "qSector" ? "sector" : "rating"] = e.target.value;
      qv.more = 0;
      hooks.render();
    }
  });
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-q-sym],[data-q-act]");
    if (!t) return;
    if (t.dataset.qAct === "more") {
      qv.more += 50;
      return hooks.render();
    }
    if (t.dataset.qSym) open(t.dataset.qSym);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.dataset?.qSym) open(e.target.dataset.qSym);
  });
}

/** Linha do Quant Aberto de um ticker e o rótulo da nota (para a Decisão do trader). [] se não houver. */
let qIndex = null;
export function quantOf(sym) {
  if (!qv.data?.rows) return [];
  if (qIndex?.d !== qv.data)
    qIndex = { d: qv.data, m: new Map(qv.data.rows.map((r) => [r.sym, r])) };
  const r = qIndex.m.get(sym);
  return r ? [r, ratingOf(r.score)?.label ?? null] : [];
}
