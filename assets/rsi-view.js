// IFR inteligente — 5/5: seção "IFR inteligente" na Carteira › Alocação (a tela de gestão de risco) + avisos com o
// app aberto (osNotify, transição de estado com cooldown). Ativos = posições do exterior + lista ativa da Watchlist.
// Barras pela central (bars-hub): api/intraday?symbols=…&win=rsi (5 min, 5 pregões) e win=m1 (1 min). Modo sombra:
// não gera ordem nem bloqueia operação; o filtro LONG/SHORT só informa.
import { barsKey, useBars } from "./bars-hub.js";
import { esc } from "./format.js";
import { nameTip } from "./info-tips.js";
import { rsiFrame } from "./rsi-calc.js";
import { corrLabel, momLabel, regimeLabel, rsiFilter, rsiRead } from "./rsi-scores.js";
import { DIV_LABEL } from "./rsi-divergence.js";
import { RSI_ALERT_CFG, rsiNarrative, rsiTransitions } from "./rsi-alerts.js";
import { usSession } from "./sessions.js";
import { osNotify } from "./signal-center.js";
import { hooks, state } from "./state.js";

const STATE_KEY = "pendulo.rsiState"; // estado dos avisos (só no aparelho: evita gravação a cada cotação na nuvem)
const LOG_KEY = "pendulo.rsiLog"; // eventos registrados para validação posterior
const MAX_SYMS = 40;
const rerender = () => hooks.render();
const offshore = (s) => !/\.SA$|[\^=]/.test(s);

/** Ativos acompanhados: posições do exterior primeiro, depois a lista ativa da Watchlist. */
export function rsiSymbols() {
  const pos = (state.valuation?.rows ?? []).filter((r) => r.qty > 0).map((r) => r.sym);
  const wl = state.prefs?.watchlists ?? [];
  const act = wl.find((l) => l.id === state.prefs?.watchActive) ?? wl[0];
  return [...new Set([...pos, ...(act?.syms ?? [])])].filter(offshore).slice(0, MAX_SYMS);
}

function seriesFor(syms, win) {
  if (!syms.length) return { series: {}, loading: false, at: null };
  const e = useBars(barsKey({ symbols: syms, win }), { bg: true, onUpdate: rerender });
  return { series: e.data?.series ?? {}, loading: !e.data && (e.loading || !e.err), err: e.err, at: e.data?.fetched_at }; // prettier-ignore
}

/** Leituras de todos os ativos acompanhados (sincrono; barras chegam em segundo plano). */
export function rsiReads(now = Date.now()) {
  const syms = rsiSymbols();
  const b5 = seriesFor(syms, "rsi");
  const b1 = seriesFor(syms, "m1");
  const regular = usSession(now) === "open";
  const nowS = Math.floor(now / 1000);
  const rows = syms.map((sym) => {
    const s5 = b5.series[sym];
    const s1 = b1.series[sym];
    const frames = s5
      ? {
          m1: s1 ? rsiFrame(regOnly(s1), "m1", nowS, { regular }) : null,
          m5: rsiFrame(s5, "m5", nowS, { regular }),
          m15: rsiFrame(s5, "m15", nowS, { regular }),
          m60: rsiFrame(s5, "m60", nowS, { regular }),
        }
      : null;
    const read = frames ? rsiRead(frames) : { ok: false, reason: b5.loading ? "carregando" : "sem barras", values: {} }; // prettier-ignore
    return { sym, read };
  });
  return { rows, regular, loading: b5.loading, at: b5.at, src: "Yahoo (api/intraday)" };
}

/** 1 min: só o pregão regular entra no IFR 9 (pré/pós distorcem). */
function regOnly(s) {
  if (!s.s) return s;
  const k = s.s.map((x, i) => (x === "reg" ? i : -1)).filter((i) => i >= 0);
  return { t: k.map((i) => s.t[i]), c: k.map((i) => s.c[i]), g: s.g };
}

const n0 = (x) => (Number.isFinite(x) ? Math.round(x) : "–");
const sgn = (x) => (Number.isFinite(x) ? `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(Math.round(x))}` : "–"); // prettier-ignore
const tone = (x, a = 25) =>
  !Number.isFinite(x) ? "dim" : x >= a ? "up" : x <= -a ? "down" : "dim";
const risk = (x) => (!Number.isFinite(x) ? "dim" : x >= 70 ? "down" : x >= 50 ? "wait" : "dim");
const rsiCell = (v) => {
  if (!v) return `<td class="dim">–</td>`;
  const x = v.v;
  const cls = x >= 70 ? "down" : x <= 30 ? "up" : "";
  const live = Number.isFinite(v.live) && Math.round(v.live) !== Math.round(x) ? `<small class="dim" title="Valor intrabar (barra ainda aberta), muda até fechar"> ${n0(v.live)}*</small>` : ""; // prettier-ignore
  return `<td class="${cls}${v.stale ? " dim" : ""}" title="${v.stale ? "Desatualizado" : "Barra fechada"}">${n0(x)}${live}</td>`; // prettier-ignore
};

/** Seção da Alocação. */
export function rsiSectionHtml(now = Date.now()) {
  const o = rsiReads(now);
  if (!o.rows.length) return "";
  const sorted = [...o.rows].sort(
    (a, b) => (b.read.corr?.score ?? -1) - (a.read.corr?.score ?? -1),
  );
  const body = sorted
    .map(({ sym, read: r }) => {
      const v = r.values ?? {};
      if (!r.ok)
        return `<tr><td class="al-tk">${esc(sym)}</td>${rsiCell(v.m1)}${rsiCell(v.m5)}${rsiCell(v.m15)}${rsiCell(v.m60)}<td colspan="7" class="dim">${esc(r.reason ?? "sem leitura")}</td></tr>`; // prettier-ignore
      const fl = rsiFilter(r, 1);
      const fs = rsiFilter(r, -1);
      const div = r.div
        ? `${DIV_LABEL[r.div.type]} ${r.div.cls}${r.div.multiTf ? " ✓✓" : ""}`
        : "–";
      return `<tr>
        <td class="al-tk">${esc(sym)}${nameTip(state.valuation?.rows?.find((x) => x.sym === sym)?.name)}</td>
        ${rsiCell(v.m1)}${rsiCell(v.m5)}${rsiCell(v.m15)}${rsiCell(v.m60)}
        <td class="${tone(r.mom?.score, 30)}" title="${esc(momLabel(r.mom?.score))}">${sgn(r.mom?.score)}</td>
        <td class="${tone(r.reg?.score)}" title="${esc(
          Object.entries(r.reg?.by ?? {})
            .map(([k, x]) => `${k}: ${x}`)
            .join(" · "),
        )}">${esc(regimeLabel(r.reg?.score))}</td>
        <td class="${risk(r.exh?.score)}" title="${esc(r.exh?.items.map((i) => `${i.why} (+${i.pts})`).join("\n") ?? "")}">${n0(r.exh?.score)}</td>
        <td class="${risk(r.corr?.score)}" title="${esc(`${corrLabel(r.corr?.score)} · ${r.corr?.stage ?? ""}\n${r.corr?.items.map((i) => `${i.why} (+${i.pts})`).join("\n") ?? ""}`)}">${n0(r.corr?.score)}</td>
        <td>${esc(div)}</td>
        <td class="${tone(r.comp?.score)}" title="${esc(r.comp?.parts.join(" · ") ?? "")}">${sgn(r.comp?.score)}</td>
        <td class="dim" title="${esc(`LONG: ${fl.why.join(", ")}\nSHORT: ${fs.why.join(", ")}`)}">L ${esc(fl.q)} · S ${esc(fs.q)}</td>
      </tr>
      <tr class="rsi-read"><td colspan="12" class="dim">${esc(rsiNarrative(r))}</td></tr>`;
    })
    .join("");
  const when = o.at ? new Date(o.at).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : "–"; // prettier-ignore
  return `<details class="card al-rsi" open><summary><b>IFR inteligente</b> <span class="dim">momento, regime, exaustão e risco de correção por ativo (modo sombra)</span></summary>
  <div class="tw"><table class="al-t rsi-t"><thead><tr>
    <th>Ativo</th><th title="IFR 9 em 1 min (complementar)">IFR 1m</th><th title="IFR 14, referência operacional">IFR 5m</th><th title="IFR 14, confirmação">IFR 15m</th><th title="IFR 14, contexto">IFR 60m</th>
    <th title="Momento −100..+100 (nível, inclinação 1/3/5 barras, aceleração, cruzamentos)">Momento</th><th title="Regime pelos 5/15/60 min">Tendência</th>
    <th title="Exaustão 0–100 (não é reversão)">Exaustão</th><th title="Risco de correção 0–100">Correção</th><th title="Divergência confirmada (✓✓ = nos dois tempos gráficos)">Divergência</th>
    <th title="Composto −100..+100: direção e qualidade do momento, não é sinal de compra/venda">Composto</th><th title="Qualidade para entrada comprada (L) e vendida (S); só informa">Filtro</th>
  </tr></thead><tbody>${body}</tbody></table></div>
  <p class="dim" data-keep>Fonte ${esc(o.src)} · barras de ${when} · ${o.regular ? "pregão aberto: valores com * são intrabar" : "pregão fechado: última leitura, sem avisos"}. Scores só com barras fechadas; tempo gráfico desatualizado não confirma. Pesos registrados sem validação aprovada (docs/ESTUDO-IFR-INTELIGENTE.md): leitura informativa, não bloqueia operação. Material educacional; não é recomendação de investimento.</p></details>`; // prettier-ignore
}

const loadJ = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
let lastTrack = 0;

/** Avisos com o app aberto: só no pregão regular, com dados frescos; no máximo a cada 60 s. */
export function trackRsi(now = Date.now()) {
  if (now - lastTrack < 60_000 || typeof localStorage === "undefined") return;
  lastTrack = now;
  const o = rsiReads(now);
  if (!o.regular || o.loading) return;
  const st = loadJ(STATE_KEY, {});
  const log = loadJ(LOG_KEY, []);
  let changed = false;
  for (const { sym, read } of o.rows) {
    if (!read.ok || read.stale) continue;
    const { alerts, next } = rsiTransitions(sym, read, st[sym], now);
    if (JSON.stringify(next) !== JSON.stringify(st[sym])) changed = true;
    st[sym] = next;
    for (const a of alerts) {
      log.push(a);
      osNotify(`${a.kind === "risco" ? "⚠" : "ℹ"} ${a.title}`, a.body, "./?tab=alloc", { tag: `rsi-${sym}-${a.ev}` }); // prettier-ignore
    }
  }
  if (changed) localStorage.setItem(STATE_KEY, JSON.stringify(st));
  if (log.length) localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(-RSI_ALERT_CFG.maxLog)));
}
