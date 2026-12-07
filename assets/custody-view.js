// Cartão "🌎 Exterior por custódia" na Carteira: total do exterior somando BTG + IBKR (+ futuras), uma linha por
// custódia (some a que está vazia), exposição por ativo com a quebra por custódia e a saúde da leitura de cada MCP.
// Contas em assets/custody.js (puro). Ver docs/CUSTODIAS.md.
import { esc, fmtDT, num } from "./format.js";
import { custodyHealth, offshoreCustodies } from "./custody.js";

const usd = (x, d = 2) => (x == null || !Number.isFinite(x) ? "–" : `${x < 0 ? "−" : ""}US$ ${num(Math.abs(x), d)}`); // prettier-ignore
const share = (w) => (w == null || !Number.isFinite(w) ? "–" : `${num(w * 100, 1)}%`);

/** Botões de atualizar das custódias além do BTG (hoje só IBKR). sync = state.custodySync. */
export function custodyButtons(brokers = ["IBKR"], sync = {}, now = Date.now()) {
  return brokers
    .map((b) => {
      const s = sync?.[b];
      const busy = !!s?.busy;
      const secs = busy && s.startedAt ? Math.max(0, Math.round((now - s.startedAt) / 1000)) : 0;
      const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
      return `<button class="btn small" data-action="custody-refresh" data-broker="${esc(b)}" ${busy ? 'disabled aria-busy="true"' : ""} title="Buscar agora posições e caixa na ${esc(b)} (leitura na nuvem, ~1–2 min; desiste em 4 min com o motivo)">${busy ? `Lendo a ${esc(b)}… ${clock}` : `Atualizar ${esc(b)}`}</button>`; // prettier-ignore
    })
    .join(" ");
}

const LEVEL = {
  ok: ["ok", "em dia"],
  late: ["warn", "atrasada"],
  failing: ["warn", "falhando"],
  down: ["bad", "parada"],
};

/** Saúde do BTG no mesmo formato (a linha de pendulo_broker não guarda falhas seguidas: recusa conta como 1). */
export function btgHealth(row, now = Date.now()) {
  if (!row) return null;
  return custodyHealth(
    { lastOkAt: row.asOf, lastAttemptAt: row.syncedAt, failCount: row.status === "ok" ? 0 : 1, status: row.status, statusDetail: row.statusDetail }, // prettier-ignore
    now,
  );
}

function healthLine(name, h) {
  if (!h) return "";
  const [tone, txt] = LEVEL[h.level] ?? LEVEL.down;
  const bits = [`última leitura boa ${h.lastOk ? fmtDT(h.lastOk) : "nunca"}`];
  if (h.lastTry && (!h.lastOk || h.lastTry - h.lastOk > 60000))
    bits.push(`última tentativa ${fmtDT(h.lastTry)}`);
  if (h.fails)
    bits.push(`${h.fails} falha${h.fails > 1 ? "s" : ""} seguida${h.fails > 1 ? "s" : ""}`);
  if (h.error) bits.push(`motivo: ${esc(h.error)}`);
  if (h.missing?.length) bits.push(`faltou: ${esc(h.missing.join(", "))}`);
  return `<li><span class="cu-dot ${tone}" aria-hidden="true"></span><b>${esc(name)}</b> · <span class="cu-${tone}">${txt}</span> · ${bits.join(" · ")}</li>`; // prettier-ignore
}

/**
 * Cartão consolidado. btg = saída de brokerView (ou null); broker = linha do BTG; rows = state.custody;
 * live = { SYM: { price } }; act = botões a mostrar no cabeçalho (quando não há cartão do BTG para eles).
 */
export function custodyCard({
  btg = null,
  broker = null,
  rows = [],
  live = {},
  now = Date.now(),
  act = "",
} = {}) {
  if (!rows?.length) return "";
  const o = offshoreCustodies({ btg, rows, live, now });
  const bh = btgHealth(broker, now);
  const lines = o.custodies
    .map(
      (c) =>
        `<tr><td><b>${esc(c.name)}</b><small class="c2s">${c.positions.length} ativo${c.positions.length === 1 ? "" : "s"}${c.asOf ? ` · foto de ${fmtDT(c.asOf instanceof Date ? c.asOf : new Date(c.asOf))}` : ""}</small></td><td class="num">${usd(c.invested, 2)}</td><td class="num">${usd(c.cash, 2)}</td><td class="num"><b>${usd(c.total, 2)}</b><small class="c2s">${share(c.weight)}</small></td></tr>`,
    ) // prettier-ignore
    .join("");
  const custCols = o.custodies.filter((c) => c.positions.length);
  const expo = o.exposure.length
    ? `<div class="tw"><table class="cu-t"><thead><tr><th>Ativo</th>${o.multi ? custCols.map((c) => `<th class="num">${esc(c.key)}</th>`).join("") : ""}<th class="num">Total</th><th class="num">Peso</th></tr></thead><tbody>${o.exposure
        .map((e) => `<tr><td><span class="tk">${esc(e.sym)}</span></td>${o.multi ? custCols.map((c) => `<td class="num">${e.by[c.key] ? usd(e.by[c.key], 0) : "–"}</td>`).join("") : ""}<td class="num">${usd(e.value, 0)}</td><td class="num">${share(e.weight)}</td></tr>`)
        .join("")}</tbody></table></div>` // prettier-ignore
    : `<p class="muted cu-none">Sem ativos fora do caixa nas custódias do exterior.</p>`;
  const health = [
    bh ? healthLine("BTG Pactual", bh) : "",
    ...o.custodies.filter((c) => c.key !== "BTG").map((c) => healthLine(c.name, c.health)),
    ...o.hidden
      .filter((c) => c.key !== "BTG")
      .map((c) => healthLine(`${c.name} (vazia, fora do total)`, c.health)),
  ].join("");
  return `<section class="card pf-btg pf-cust">
    <div class="pf-btg-head"><span class="lab">🌎 Exterior por custódia</span><small class="muted">${usd(o.total, 2)} · ${o.custodies.length} custódia${o.custodies.length === 1 ? "" : "s"} · caixa ${usd(o.cash, 2)}</small>${act ? `<span class="pf-btg-act">${act}</span>` : ""}</div>
    <div class="tw"><table class="cu-t"><thead><tr><th>Custódia</th><th class="num">Investido</th><th class="num">Caixa</th><th class="num">Total · peso</th></tr></thead><tbody>${lines}</tbody>
    <tfoot><tr><td><b>Exterior total</b></td><td class="num">${usd(o.invested, 2)}</td><td class="num">${usd(o.cash, 2)}</td><td class="num"><b>${usd(o.total, 2)}</b><small class="c2s">100%</small></td></tr></tfoot></table></div>
    <div class="cu-sub lab">Exposição somada${o.multi ? " por custódia" : ""}</div>
    ${expo}
    <details class="cu-health"${o.custodies.some((c) => c.health && c.health.level !== "ok") || (bh && bh.level !== "ok") ? " open" : ""}><summary>Saúde das leituras (MCP)</summary><ul>${health}</ul><p class="muted">Em dia = leitura boa nas últimas 8 h úteis; atrasada até 30 h; parada depois disso; falhando = 3+ tentativas seguidas sem foto. Fim de semana não conta.</p></details>
  </section>`; // prettier-ignore
}
