// Carteira › IBKR: conta da Interactive Brokers (foto do MCP + preço ao vivo), escada de pré-ordens por ativo
// (gatilho em %, US$ ou preço; tamanho em % da posição, ações ou US$), envio em lote para aprovação no app da IBKR
// e a fila com o estado de cada pré-ordem. Vigia no app os degraus "armados" (stop/rompimento) e, quando o preço
// bate, manda a pré-ordem. Contas em assets/ibkr-ladder.js (puro). O app nunca envia ordem viva: cada pré-ordem só
// vira ordem depois que o usuário aprova no app da IBKR. Ver docs/IBKR-ORDENS.md.
import { esc, fmtDT, num, pct } from "./format.js";
import { hooks, state, store } from "./state.js";
import { toast } from "./widgets.js";
import * as cloud from "./cloud.js";
import { quoteOf } from "./asset-pop.js";
import { fetchQuotes } from "./quote-hub.js";
import { osNotify } from "./signal-center.js";
import { custodyButtons } from "./custody-view.js";
import { custodyHealth } from "./custody.js";
import {
  armedHit,
  planLadder,
  PRESETS,
  queueRow,
  SIZES,
  TIF_NAME,
  TIFS,
  TRIGGERS,
} from "./ibkr-ladder.js";

const KEY = "pendulo.ibkrLadder"; // { [SYM]: { rungs, qty?, avg? } } — sincronizado na nuvem (WHOLE)
const ib = (state.ibkr ??= { orders: [], loadedAt: 0, sym: null, sending: false, firing: false });
const usd = (x, d = 2) => (x == null || !Number.isFinite(x) ? "–" : `${x < 0 ? "−" : ""}US$ ${num(Math.abs(x), d)}`); // prettier-ignore
const px = (x) => (x == null ? "–" : num(x, x < 1 ? 4 : 2));
const STATUS = {
  armed: ["warn", "vigiada pelo app"],
  queued: ["info", "na fila"],
  sending: ["info", "criando na IBKR"],
  sent: ["ok", "aguardando sua aprovação na IBKR"],
  error: ["bad", "erro"],
  cancelled: ["mut", "cancelada"],
};

const drafts = () => store.get(KEY, {}) ?? {};
const saveDrafts = (d) => store.set(KEY, d);
const draftOf = (sym) => drafts()[sym] ?? { rungs: [] };
function setDraft(sym, patch) {
  const d = drafts();
  d[sym] = { ...(d[sym] ?? { rungs: [] }), ...patch };
  saveDrafts(d);
}

const ibkrRow = () => (state.custody ?? []).find((r) => r.broker === "IBKR") ?? null;
const livePrice = (sym, fallback = null) => {
  const q = quoteOf(sym);
  return q?.p > 0 ? q.p : fallback;
};

/** Posição usada na escada: a da IBKR, com qtd/médio editáveis para simular ou para ativo fora da conta. */
function editorPos(sym, positions) {
  const p = positions.find((x) => x.sym === sym);
  const d = draftOf(sym);
  const qty = Number.isFinite(d.qty) ? d.qty : (p?.qty ?? 0);
  const avg = Number.isFinite(d.avg) ? d.avg : (p?.avg ?? null);
  return { sym, qty, avg, price: livePrice(sym, p?.price ?? null), inAccount: !!p, sim: Number.isFinite(d.qty) || Number.isFinite(d.avg) }; // prettier-ignore
}

let quotesAt = 0;
function wantQuotes(syms) {
  if (!syms.length || Date.now() - quotesAt < 30000) return;
  quotesAt = Date.now();
  fetchQuotes(syms, { id: "ibkr" })
    .then(() => hooks.render())
    .catch(() => {});
}

async function loadOrders(force = false) {
  if (!cloud.cloudUser()) return;
  if (!force && Date.now() - ib.loadedAt < 20000) return;
  ib.loadedAt = Date.now();
  try {
    ib.orders = await cloud.pullIbkrOrders();
    ib.err = null;
  } catch (e) {
    ib.err = cloud.authMessage(e);
  }
  hooks.render();
}

// ---------- tela ----------

function accountCard(row, positions) {
  const s = row?.snap ?? {};
  const h = row ? custodyHealth(row) : null;
  const rows = positions
    .map((p) => {
      const now = livePrice(p.sym, p.price);
      const val = now != null ? now * p.qty : p.value;
      const pl = now != null && p.avg != null ? (now - p.avg) * p.qty : p.pl;
      return `<tr class="${ib.sym === p.sym ? "ib-sel" : ""}"><td><button class="linkish tk" data-ib="pick" data-sym="${esc(p.sym)}" title="Montar a escada deste ativo">${esc(p.sym)}</button></td><td class="num">${num(p.qty, 0)}</td><td class="num">${px(p.avg)}</td><td class="num">${px(now)}</td><td class="num">${usd(val, 0)}</td><td class="num ${pl >= 0 ? "pos" : "neg"}">${usd(pl, 0)}</td></tr>`; // prettier-ignore
    })
    .join("");
  return `<section class="card ib-card">
    <div class="pf-btg-head"><span class="lab">🏦 Conta IBKR</span><small class="muted">${row ? `foto de ${fmtDT(new Date(row.asOf ?? row.lastOkAt))}${h?.level && h.level !== "ok" ? ` · leitura ${esc(h.level)}` : ""}` : "sem leitura ainda"}</small><span class="pf-btg-act">${custodyButtons(["IBKR"], state.custodySync ?? {})}</span></div>
    <div class="ib-kpis"><div><small class="muted">Patrimônio líquido</small><b>${usd(s.netLiq)}</b></div><div><small class="muted">Caixa</small><b>${usd(s.cashUsd)}</b></div><div><small class="muted">Investido</small><b>${usd(s.investedUsd)}</b></div><div><small class="muted">Poder de compra</small><b>${usd(s.margin?.buyingPower)}</b></div></div>
    ${positions.length ? `<div class="tw"><table class="ib-t"><thead><tr><th>Ativo</th><th class="num">Qtd</th><th class="num">Médio</th><th class="num">Agora</th><th class="num">Valor</th><th class="num">Resultado</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted">Sem ações na conta da IBKR. Para planejar compras, digite um ticker na escada abaixo.</p>`}
  </section>`; // prettier-ignore
}

const opt = (map, v) =>
  Object.entries(map)
    .map(([k, t]) => `<option value="${k}"${k === v ? " selected" : ""}>${esc(t)}</option>`)
    .join("");

function rungRow(r, i) {
  const armedOnly = `title="Só vale para degrau vigiado (venda abaixo do preço ou compra acima). Limitada já sai no preço do gatilho."`;
  return `<tr>
    <td><select data-ibf="side" data-i="${i}" aria-label="Lado">${opt({ SELL: "Vender", BUY: "Comprar" }, r.side)}</select></td>
    <td><select data-ibf="trig" data-i="${i}" aria-label="Gatilho">${opt(TRIGGERS, r.trig)}</select></td>
    <td><input data-ibf="v" data-i="${i}" type="number" step="any" inputmode="decimal" value="${r.v ?? ""}" aria-label="Valor do gatilho" class="ib-n"></td>
    <td><input data-ibf="s" data-i="${i}" type="number" step="any" min="0" inputmode="decimal" value="${r.s ?? ""}" aria-label="Tamanho" class="ib-n"><select data-ibf="size" data-i="${i}" aria-label="Unidade do tamanho">${opt(SIZES, r.size)}</select></td>
    <td><select data-ibf="type" data-i="${i}" aria-label="Tipo quando vigiada" ${armedOnly}>${opt({ LIMIT: "Limitada", MARKET: "A mercado" }, r.type ?? "LIMIT")}</select><input data-ibf="off" data-i="${i}" type="number" step="any" min="0" value="${r.off ?? 1}" aria-label="Folga do limite em %" class="ib-n ib-s" ${armedOnly}><small class="muted">%</small></td>
    <td><select data-ibf="tif" data-i="${i}" aria-label="Validade"><option value="">Automática</option>${TIFS.map((t) => `<option value="${t}"${r.tif === t ? " selected" : ""}>${esc(TIF_NAME[t])}</option>`).join("")}</select></td>
    <td><button class="btn small ghost" data-ib="del" data-i="${i}" aria-label="Remover degrau">×</button></td>
  </tr>`; // prettier-ignore
}

function previewTable(plan, pos) {
  if (!plan.orders.length) return "";
  const lines = plan.orders
    .map((o) => {
      const env = o.kind === "armed" ? `<span class="ib-chip warn" title="A IBKR não aceita limitada parada desse lado do preço: o app vigia e manda a pré-ordem quando o preço bater (com o app aberto)">vigiada</span>` : o.kind === "limit" ? `<span class="ib-chip info" title="Vai já para aprovação no app da IBKR e fica no livro até executar ou vencer">já</span>` : "–"; // prettier-ignore
      const ord = o.orderType === "MARKET" ? "a mercado" : `limitada ${px(o.limit)}`;
      return `<tr class="${o.ok ? "" : "ib-bad"}"><td class="${o.side === "SELL" ? "neg" : "pos"}">${o.side === "SELL" ? "Venda" : "Compra"}</td><td class="num">${px(o.trigger)}<small class="c2s">${pct(o.move, 1)} do agora</small></td><td>${env}</td><td>${ord}</td><td class="num">${num(o.qty, 0)}</td><td class="num">${usd(o.value, 0)}</td><td class="num ${o.pl == null ? "" : o.pl >= 0 ? "pos" : "neg"}">${o.pl == null ? "–" : usd(o.pl, 0)}</td><td>${esc(TIF_NAME[o.tif] ?? o.tif)}</td></tr>${o.warn.length ? `<tr class="ib-warn"><td colspan="8">⚠ ${o.warn.map(esc).join(" · ")}</td></tr>` : ""}`; // prettier-ignore
    })
    .join("");
  const left = Math.max(0, (pos.qty ?? 0) - plan.sellQty);
  return `<div class="tw"><table class="ib-t"><thead><tr><th>Lado</th><th class="num">Gatilho</th><th>Envio</th><th>Ordem</th><th class="num">Qtd</th><th class="num">Valor</th><th class="num">Resultado da venda</th><th>Validade</th></tr></thead><tbody>${lines}</tbody></table></div>
    <p class="ib-sum">Vende ${num(plan.sellQty, 0)} (${usd(plan.sellValue, 0)}) · compra ${num(plan.buyQty, 0)} (${usd(plan.buyValue, 0)}) · resultado somado das vendas ${usd(plan.plSum, 0)} · sobra ${num(left, 0)} ações se todas as vendas executarem</p>
    ${plan.warn.length ? `<p class="ib-warn">⚠ ${plan.warn.map(esc).join(" · ")}</p>` : ""}`; // prettier-ignore
}

function ladderCard(positions) {
  const sym = ib.sym;
  const choices = positions.map((p) => `<option value="${esc(p.sym)}"${p.sym === sym ? " selected" : ""}>${esc(p.sym)} · ${num(p.qty, 0)} ações</option>`).join(""); // prettier-ignore
  const head = `<div class="ib-pick"><label>Ativo <select data-ibf="sym" aria-label="Ativo da conta"><option value="">—</option>${choices}</select></label><label>ou ticker <input data-ibf="ticker" placeholder="ex.: NVDA" value="${sym && !positions.some((p) => p.sym === sym) ? esc(sym) : ""}" maxlength="12" autocapitalize="characters" class="ib-tk"></label></div>`; // prettier-ignore
  if (!sym)
    return `<section class="card ib-card"><div class="lab">🪜 Escada de pré-ordens</div>${head}<p class="muted">Escolha um ativo da conta ou digite um ticker para montar degraus de venda e compra.</p></section>`; // prettier-ignore
  const pos = editorPos(sym, positions);
  const d = draftOf(sym);
  const plan = planLadder(pos, d.rungs);
  const nOk = plan.orders.filter((o) => o.ok).length;
  const nArm = plan.orders.filter((o) => o.ok && o.kind === "armed").length;
  return `<section class="card ib-card">
    <div class="pf-btg-head"><span class="lab">🪜 Escada de pré-ordens · ${esc(sym)}</span><small class="muted">agora ${px(pos.price)}${pos.avg ? ` · médio ${px(pos.avg)} · resultado ${usd(pos.price && pos.qty ? (pos.price - pos.avg) * pos.qty : null, 0)}` : ""}</small></div>
    ${head}
    <div class="ib-pos"><label>Qtd <input data-ibf="qty" type="number" step="1" min="0" value="${pos.qty ?? 0}" class="ib-n"></label><label>Preço médio <input data-ibf="avg" type="number" step="any" min="0" value="${pos.avg ?? ""}" class="ib-n"></label>${pos.sim ? `<button class="btn small ghost" data-ib="reset-pos">Voltar à posição da conta</button><small class="ib-warn">simulação: qtd/médio diferentes da conta</small>` : ""}${!pos.inAccount ? `<small class="muted">fora da conta IBKR</small>` : ""}</div>
    <div class="ib-presets"><small class="muted">Modelos:</small>${PRESETS.map((p) => `<button class="btn small ghost" data-ib="preset" data-id="${p.id}">${esc(p.label)}</button>`).join("")}</div>
    ${d.rungs.length ? `<div class="tw"><table class="ib-t ib-ed"><thead><tr><th>Lado</th><th>Gatilho</th><th>Valor</th><th>Tamanho</th><th>Se vigiada</th><th>Validade</th><th></th></tr></thead><tbody>${d.rungs.map(rungRow).join("")}</tbody></table></div>` : ""}
    <div class="ib-act"><button class="btn small" data-ib="add" data-side="SELL">+ degrau de venda</button><button class="btn small" data-ib="add" data-side="BUY">+ degrau de compra</button>${d.rungs.length ? `<button class="btn small ghost" data-ib="clear">Limpar degraus</button>` : ""}</div>
    ${previewTable(plan, pos)}
    ${nOk ? `<div class="ib-act"><button class="btn primary" data-ib="send" ${ib.sending ? "disabled" : ""}>${ib.sending ? "Enviando…" : `Enviar ${nOk} pré-ordem${nOk > 1 ? "s" : ""} para aprovação${nArm ? ` (${nArm} vigiada${nArm > 1 ? "s" : ""})` : ""}`}</button></div>` : ""}
    <p class="muted ib-note">Gatilho de venda acima do preço (realizar) e de compra abaixo (comprar na queda) vão já como limitadas para aprovação. Venda abaixo do preço (proteção) e compra acima (rompimento) não existem como limitada na IBKR: o app vigia e, quando o preço bater, manda a pré-ordem — só com o app aberto em algum aparelho. Nenhuma ordem vira real sem você aprovar no app da IBKR.</p>
  </section>`; // prettier-ignore
}

function queueCard() {
  if (!cloud.cloudUser()) return `<section class="card ib-card"><div class="lab">📬 Pré-ordens</div><p class="muted">Entre na sua conta para enviar e acompanhar as pré-ordens.</p></section>`; // prettier-ignore
  const open = ib.orders.filter((o) => o.status !== "cancelled");
  const cancelled = ib.orders.length - open.length;
  const lines = open
    .slice(0, 60)
    .map((o) => {
      const [tone, txt] = STATUS[o.status] ?? ["mut", o.status];
      const can = ["armed", "queued", "error"].includes(o.status);
      return `<tr><td>${fmtDT(new Date(o.created_at))}</td><td><span class="tk">${esc(o.sym)}</span></td><td class="${o.side === "SELL" ? "neg" : "pos"}">${o.side === "SELL" ? "Venda" : "Compra"}</td><td class="num">${num(+o.qty, 0)}</td><td>${o.order_type === "MARKET" ? "a mercado" : `limitada ${px(+o.limit_price)}`}${o.kind === "armed" ? `<small class="c2s">gatilho ${px(+o.trigger)}</small>` : ""}</td><td><span class="ib-chip ${tone}">${txt}</span>${o.error ? `<small class="c2s neg">${esc(o.error)}</small>` : ""}</td><td>${o.url ? `<a class="btn small" href="${esc(o.url)}" target="_blank" rel="noopener">Aprovar na IBKR</a>` : ""}${can ? ` <button class="btn small ghost" data-ib="cancel" data-id="${o.id}">Cancelar</button>` : ""}</td></tr>`; // prettier-ignore
    })
    .join("");
  const queued = open.filter((o) => o.status === "queued").length;
  return `<section class="card ib-card">
    <div class="pf-btg-head"><span class="lab">📬 Pré-ordens</span><small class="muted">${open.length} ativa${open.length === 1 ? "" : "s"}${cancelled ? ` · ${cancelled} cancelada${cancelled > 1 ? "s" : ""}` : ""}</small><span class="pf-btg-act"><button class="btn small" data-ib="reload">Atualizar</button>${queued ? ` <button class="btn small" data-ib="fire" ${ib.firing ? "disabled" : ""}>Mandar ${queued} da fila à IBKR</button>` : ""}</span></div>
    ${ib.err ? `<p class="ib-warn">⚠ ${esc(ib.err)}</p>` : ""}
    ${open.length ? `<div class="tw"><table class="ib-t"><thead><tr><th>Criada</th><th>Ativo</th><th>Lado</th><th class="num">Qtd</th><th>Ordem</th><th>Estado</th><th></th></tr></thead><tbody>${lines}</tbody></table></div>` : `<p class="muted">Nenhuma pré-ordem ainda.</p>`}
    <p class="muted ib-note">"Aguardando sua aprovação" = a instrução já está no app da IBKR (aba de instruções/ordens) e no link ao lado. Cancelar aqui só tira da fila o que ainda não foi criado; instrução já criada se descarta no app da IBKR.</p>
  </section>`; // prettier-ignore
}

const MCP_CAN = [
  ["Conta", "resumo, saldos por moeda, posições, ordens e execuções (só leitura)"],
  [
    "Pré-ordens",
    "cria instrução de compra/venda (a mercado ou limitada, validade até cancelar, dia, pré, noite, abertura) que você aprova no app da IBKR; lista e apaga instruções",
  ],
  ["Alertas de preço", "cria, liga/desliga e apaga alertas (aparecem no app/IBKR Desktop)"],
  ["Mercado", "cotação, histórico (com pré/pós), opções, futuros, screeners, temas e listas"],
  ["Não faz", "ordem stop, ordem viva sem sua aprovação, OCO/bracket"],
];

export function viewIbkr() {
  initIbkr();
  const row = ibkrRow();
  const positions = (row?.snap?.positions ?? []).filter((p) => p.sym && p.qty);
  if (!ib.sym && positions.length) ib.sym = positions[0].sym;
  const syms = [...new Set([...positions.map((p) => p.sym), ...(ib.sym ? [ib.sym] : [])])];
  wantQuotes(syms);
  loadOrders();
  return `<div class="ib-view">
    <p class="ib-banner">O app não envia ordens: cada pré-ordem vai para <b>aprovação no app da IBKR</b> e só vira ordem quando você aprova lá. Material educacional; não é recomendação de investimento.</p>
    ${accountCard(row, positions)}
    ${ladderCard(positions)}
    ${queueCard()}
    <details class="card ib-card"><summary class="lab">🔌 O que o conector da IBKR faz</summary><ul class="ib-mcp">${MCP_CAN.map(([a, b]) => `<li><b>${esc(a)}:</b> ${esc(b)}</li>`).join("")}</ul></details>
  </div>`;
}

// ---------- ações ----------

function editRung(i, field, raw) {
  const sym = ib.sym;
  const d = draftOf(sym);
  const r = { ...(d.rungs[i] ?? {}) };
  if (["v", "s", "off"].includes(field)) r[field] = raw === "" ? null : Number(raw);
  else r[field] = raw || undefined;
  d.rungs[i] = r;
  setDraft(sym, { rungs: d.rungs });
}

async function sendLadder() {
  const sym = ib.sym;
  const row = ibkrRow();
  const positions = (row?.snap?.positions ?? []).filter((p) => p.sym && p.qty);
  const pos = editorPos(sym, positions);
  const plan = planLadder(pos, draftOf(sym).rungs);
  const ok = plan.orders.filter((o) => o.ok);
  if (!ok.length) return;
  if (!cloud.cloudUser()) return toast("Entre na sua conta para enviar pré-ordens.", "err");
  if (pos.sim && !confirm("A escada usa qtd/preço médio de SIMULAÇÃO (diferentes da conta). Enviar mesmo assim?")) return; // prettier-ignore
  const list = ok
    .map(
      (o) =>
        `• ${o.side === "SELL" ? "Vender" : "Comprar"} ${o.qty} ${sym} ${o.orderType === "MARKET" ? "a mercado" : `limitada ${px(o.limit)}`}${o.kind === "armed" ? ` quando o preço ${o.side === "SELL" ? "cair a" : "subir a"} ${px(o.trigger)} (vigiada)` : ""} · ${TIF_NAME[o.tif]}`,
    ) // prettier-ignore
    .join("\n");
  if (!confirm(`Mandar para aprovação no app da IBKR:\n\n${list}\n\nNada executa sem você aprovar lá.`)) return; // prettier-ignore
  ib.sending = true;
  hooks.render();
  try {
    const batch = `${sym}-${Date.now().toString(36)}`;
    await cloud.pushIbkrOrders(ok.map((o) => queueRow(o, batch)));
    await loadOrders(true);
    const now = ok.filter((o) => o.kind === "limit").length;
    if (now) await fire(true);
    toast(`${ok.length} pré-ordem(ns) registrada(s)${now ? `; ${now} indo já para a IBKR` : ""}.`, "ok"); // prettier-ignore
  } catch (e) {
    toast(`Pré-ordens não gravadas: ${cloud.authMessage(e)}`, "err", 12000);
  } finally {
    ib.sending = false;
    hooks.render();
  }
}

async function fire(quiet = false) {
  ib.firing = true;
  hooks.render();
  try {
    const r = await cloud.fireIbkrOrders();
    if (!r?.ok) {
      const why = r?.why === "nuvem_off" ? "falta a rotina das pré-ordens na nuvem (ver docs/IBKR-ORDENS.md); as ordens ficam na fila" : r?.why; // prettier-ignore
      toast(`IBKR: ${why}.`, "warn", 14000);
    } else if (!quiet) toast("Fila enviada à rotina da IBKR (~1–2 min).", "ok");
    pollUntilDone();
  } catch (e) {
    toast(`IBKR: ${cloud.authMessage(e)}`, "err");
  } finally {
    ib.firing = false;
    hooks.render();
  }
}

let polling = false;
async function pollUntilDone() {
  if (polling) return;
  polling = true;
  const until = Date.now() + 5 * 60000;
  try {
    while (Date.now() < until) {
      await new Promise((r) => setTimeout(r, 8000));
      await loadOrders(true);
      if (!ib.orders.some((o) => o.status === "queued" || o.status === "sending")) break;
    }
  } finally {
    polling = false;
  }
}

/** Vigia: degrau armado cujo preço bateu passa à fila e dispara a rotina (só com o app aberto). */
let watching = false;
async function watchArmed() {
  if (watching || !cloud.cloudUser()) return;
  const armed = ib.orders.filter((o) => o.status === "armed");
  if (!armed.length) return;
  watching = true;
  try {
    await fetchQuotes([...new Set(armed.map((o) => o.sym))], { id: "ibkr-armed", ttl: 15000 });
    const hit = armed.filter((o) => armedHit({ side: o.side, trigger: +o.trigger }, livePrice(o.sym))); // prettier-ignore
    if (!hit.length) return;
    await cloud.setIbkrOrderStatus(
      hit.map((o) => o.id),
      "queued",
    );
    for (const o of hit)
      osNotify(`🪜 Gatilho IBKR: ${o.sym}`, `${o.side === "SELL" ? "Venda" : "Compra"} de ${num(+o.qty, 0)} a ${px(livePrice(o.sym))} (gatilho ${px(+o.trigger)}). Pré-ordem indo para aprovação no app da IBKR.`, "./?tab=ibkr", { always: true }); // prettier-ignore
    await loadOrders(true);
    await fire(true);
  } catch (e) {
    console.warn("ibkr: vigia", e);
  } finally {
    watching = false;
  }
}

let inited = false;
export function initIbkr() {
  if (inited || typeof document === "undefined") return;
  inited = true;
  // vigia em qualquer aba: carrega a fila de vez em quando e confere as armadas a cada 15 s
  setInterval(() => {
    if (document.hidden || !cloud.cloudUser()) return;
    if (Date.now() - ib.loadedAt > 120000) loadOrders(true);
    watchArmed();
  }, 15000);
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ib]");
    if (!b) return;
    const a = b.dataset.ib;
    const sym = ib.sym;
    if (a === "pick") ib.sym = b.dataset.sym;
    else if (a === "add") {
      const d = draftOf(sym);
      d.rungs.push(b.dataset.side === "BUY" ? { side: "BUY", trig: "pct_now", v: -5, size: "usd", s: 1000 } : { side: "SELL", trig: "pct_avg", v: -20, size: "pct", s: 25, type: "LIMIT", off: 1 }); // prettier-ignore
      setDraft(sym, { rungs: d.rungs });
    } else if (a === "del") {
      const d = draftOf(sym);
      d.rungs.splice(+b.dataset.i, 1);
      setDraft(sym, { rungs: d.rungs });
    } else if (a === "clear") {
      if (!confirm(`Apagar os degraus de ${sym}?`)) return;
      setDraft(sym, { rungs: [] });
    } else if (a === "preset") {
      const p = PRESETS.find((x) => x.id === b.dataset.id);
      if (p) setDraft(sym, { rungs: [...draftOf(sym).rungs, ...p.rungs.map((r) => ({ ...r }))] });
    } else if (a === "reset-pos") setDraft(sym, { qty: undefined, avg: undefined });
    else if (a === "send") return void sendLadder();
    else if (a === "fire") return void fire();
    else if (a === "reload") return void loadOrders(true);
    else if (a === "cancel") {
      cloud
        .setIbkrOrderStatus(+b.dataset.id, "cancelled")
        .then(() => loadOrders(true))
        .catch((err) => toast(`Não cancelou: ${cloud.authMessage(err)}`, "err"));
      return;
    }
    hooks.render();
  });
  document.addEventListener("change", (e) => {
    const t = e.target.closest("[data-ibf]");
    if (!t) return;
    const f = t.dataset.ibf;
    if (f === "sym") ib.sym = t.value || null;
    else if (f === "ticker") {
      const v = t.value
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9.-]/g, "");
      if (v) ib.sym = v;
    } else if (f === "qty" || f === "avg")
      setDraft(ib.sym, { [f]: t.value === "" ? undefined : Number(t.value) });
    else if (t.dataset.i != null) editRung(+t.dataset.i, f, t.value);
    setTimeout(() => hooks.render(), 0); // fora do blur: redesenhar no meio dele troca um nó que o navegador ainda usa
  });
}
