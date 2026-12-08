// Início: cartões das seções (números, carteira, pulso, fluxo, agenda, manchetes, atalhos, mapa). Extraído de home-view.js.
// Início: o cockpit do dia. Em uma tela: a sessão de NY, o pulso do mercado, a carteira, o fluxo, a agenda e as
// manchetes. Só lê o estado; não busca nada novo.
// Partes de cálculo puras e testadas: sessionLine, pulseTiles, agendaNext, portfolioBrief, pendulumReading,
// sparkPath, donutArcs, regimeWord. Direção visual: docs/design/measured-equilibrium-philosophy.md.
import { esc, num, pct } from "./format.js";
import { ARCHIVE, GROUPS, TAB_INFO } from "./state.js";
import { marketClock, marketClockText } from "./sessions.js";
import { topHeadlines } from "./dash-extra.js";
import { ptTitle } from "./translate.js";
import { CC_PT } from "./calendar.js";
import { it } from "./info-tips.js";

import {
  A,
  HHMM,
  NAME,
  dayWord,
  donutArcs,
  pp,
  px,
  sUsd,
  sparkPath,
  tone,
  usd,
} from "./home-view.js";

export function kpiHtml(pb, now = Date.now()) {
  if (!pb)
    return `<section class="hm-kband card hm-empty-band ${A(2)}"><div><b>Sem carteira importada</b><p class="muted small">Cole a tabela Holdings do Investing e a Início passa a mostrar patrimônio, resultado do dia e avisos de cada posição.</p></div><button class="btn primary" data-tab="settings" data-sub="carteira">Importar carteira</button></section>`; // prettier-ignore
  const cell = (k, v, s, cls = "") =>
    `<div class="hm-kc"><span class="hm-k">${k}</span><b class="hm-kv ${cls}">${v}</b><span class="hm-ks ${cls}">${s}</span></div>`;
  return `<section class="hm-kband card ${A(2)}" aria-label="Carteira em números">
    ${cell("Patrimônio", usd(pb.total), `${pb.n} posições`)}
    ${cell("Hoje", pb.dayPLPct == null ? "–" : pct(pb.dayPLPct, 2), sUsd(pb.dayPL), tone(pb.dayPL))}
    ${cell("Contra o S&amp;P", pp(pb.vsSpy), `SPY ${pct(pb.spy, 2)}`, tone(pb.vsSpy))}
    ${cell("Resultado total", pct(pb.netPLPct, 1), sUsd(pb.netPL), tone(pb.netPL))}
    ${cell("Pregão NY", esc(marketClockText(now)), marketClock(now).open ? "aberto até o fechamento" : "até a abertura (9h30 de NY)", marketClock(now).open ? "up" : "")}
  </section>`;
}

export const SLICE = ["var(--accent)", "var(--buy)", "var(--info)", "var(--violet)", "var(--wait)", "var(--sell)", "var(--text-3)"]; // prettier-ignore

export function walletHtml(pb) {
  if (!pb) return "";
  const arcs = donutArcs(pb.slices);
  const segs = arcs
    .map(
      (s, i) =>
        `<circle cx="60" cy="60" r="42" stroke="${SLICE[i % SLICE.length]}" stroke-dasharray="${Math.max(0, s.len - 1.5).toFixed(2)} ${(s.C - Math.max(0, s.len - 1.5)).toFixed(2)}" stroke-dashoffset="${(-s.off).toFixed(2)}"><title>${esc(s.sym)} ${pct(s.w, 1).replace("+", "")}</title></circle>`,
    ) // prettier-ignore
    .join("");
  const leg = arcs
    .map(
      (s, i) =>
        `<li><i style="background:${SLICE[i % SLICE.length]}"></i><span>${esc(s.sym)}</span><b>${pct(s.w, 1).replace("+", "")}</b></li>`,
    ) // prettier-ignore
    .join("");
  const mv = (r) =>
    `<button class="hm-mv" data-hold="${esc(r.sym)}"><b>${esc(r.sym)}</b><span class="${tone(r.dayPLPct)}">${pct(r.dayPLPct, 2)}</span><em>${sUsd(r.dayPL)}</em></button>`;
  return `<section class="card hm-card hm-wallet ${A(5)}">
    <header class="hm-ch"><div><span class="hm-eyebrow">Carteira</span><h3>Onde está o dinheiro</h3></div><button class="linkish" data-tab="portfolio">Posições →</button></header>
    <div class="hm-donut-w">
      <svg class="hm-donut" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="42" class="hm-dtrack"/><g class="hm-dsegs ${A(6)}" transform="rotate(-90 60 60)">${segs}</g><text x="60" y="57" text-anchor="middle" class="hm-dn">${pb.n}</text><text x="60" y="72" text-anchor="middle" class="hm-dl">POSIÇÕES</text></svg>
      <ul class="hm-dleg">${leg}</ul>
    </div>
    <div class="hm-movers"><div><span class="hm-k">Sobem${pb.upCount ? ` · ${pb.upCount}` : ""}</span>${pb.best.map(mv).join("") || `<p class="muted small">Nenhuma em alta.</p>`}</div>
    <div><span class="hm-k">Caem${pb.downCount ? ` · ${pb.downCount}` : ""}</span>${pb.worst.map(mv).join("") || `<p class="muted small">Nenhuma em queda.</p>`}</div></div>
  </section>`;
}

export function pulseHtml(tiles, close) {
  const body = tiles.length
    ? tiles
        .map((t, i) => {
          const hist = close?.[t.sym]?.slice(-22) ?? [];
          const d = sparkPath([...hist, t.p], 100, 28);
          const m = hist.length ? t.p / hist[0] - 1 : null;
          const val = t.kind === "yld" ? `${num(t.p, 2)}%` : px(t.p);
          const chg = t.kind === "yld" ? (t.bps == null ? "–" : `${t.bps > 0 ? "+" : t.bps < 0 ? "−" : ""}${num(Math.abs(t.bps), 0)} bps`) : pct(t.c, 2); // prettier-ignore
          return `<button class="hm-tile ${A(7 + i * 0.5)}" data-home-sym="${esc(t.sym)}" title="${esc(t.label)}: abrir"><span class="hm-tl">${esc(t.label)}</span><b>${val}</b><span class="hm-tc ${tone(t.kind === "yld" ? t.bps : t.c)}">${chg}</span>${d ? `<svg class="hm-spark ${tone(m)}" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" pathLength="1" class="hm-anim"/></svg>` : ""}</button>`; // prettier-ignore
        })
        .join("")
    : `<p class="muted small">Cotações chegando…</p>`;
  return `<section class="hm-pulse-w ${A(6)}"><header class="hm-ch"><div><span class="hm-eyebrow">Mercado</span><h3>Pulso agora</h3></div><span class="hm-hint">linha = último mês</span></header><div class="hm-pulse">${body}</div></section>`; // prettier-ignore
}

export function flowHtml(sum) {
  if (!sum)
    return `<section class="card hm-card ${A(8)}"><header class="hm-ch"><div><span class="hm-eyebrow">Fluxo</span><h3>Para onde vai o dinheiro</h3></div></header><p class="muted small">Fluxo indisponível no momento.</p></section>`; // prettier-ignore
  const T = { risk_on: ["up", "Apetite por risco"], risk_off: ["dn", "Aversão a risco"], mixed: ["mid", "Fluxo misto"] }[sum.tone] ?? ["mid", "Fluxo misto"]; // prettier-ignore
  const rows = [...sum.groups]
    .sort((a, b) => Math.abs(b.z) - Math.abs(a.z))
    .slice(0, 7)
    .sort((a, b) => b.z - a.z)
    .map((g) => {
      const w = (Math.min(Math.abs(g.z), 2) / 2) * 50;
      return `<button class="hm-fr" data-group="${esc(g.id)}" data-fh="1d"><span class="hm-fl">${esc(g.label)}</span><span class="hm-ftrack"><i class="hm-fbar hm-anim ${g.z >= 0 ? "up" : "dn"}" style="left:${g.z >= 0 ? 50 : 50 - w}%;width:${w}%;transform-origin:${g.z >= 0 ? "left" : "right"}"></i></span><b class="${g.z >= 0 ? "up" : "dn"}">${g.z > 0 ? "+" : g.z < 0 ? "−" : ""}${num(Math.abs(g.z), 1)}</b></button>`; // prettier-ignore
    })
    .join("");
  return `<section class="card hm-card hm-flow ${A(8)}">
    <header class="hm-ch"><div><span class="hm-eyebrow">Fluxo</span><h3>Para onde vai o dinheiro ${it("Força do grupo hoje em desvios-padrão; inferida por preço e volume.")}</h3></div><button class="linkish" data-tab="flow">Fluxo →</button></header>
    <p class="hm-tone ${T[0]}"><i></i>${T[1]}</p>
    <div class="hm-frs">${rows}</div>
  </section>`;
}

export function agendaHtml(items, nowSec) {
  const list = items.slice(0, 7);
  let marked = false;
  const li = [];
  for (const e of list) {
    if (!marked && e.t > nowSec) {
      li.push(`<li class="hm-nowmark"><span>agora · ${esc(HHMM.format(new Date(nowSec * 1000)))}</span></li>`); // prettier-ignore
      marked = true;
    }
    li.push(
      `<li class="hm-ev ${e.t <= nowSec ? "past" : ""} ${e.kind === "earnings" ? "earn" : e.impact}"><span class="hm-when"><b>${esc(HHMM.format(new Date(e.t * 1000)))}</b><em>${esc(dayWord(e.t, nowSec))}</em></span><span class="hm-evt"><b>${esc(e.title)}</b><em>${e.kind === "earnings" ? "posição da carteira" : esc(CC_PT[e.cc] ?? e.cc)}${e.forecast ? ` · proj. ${esc(e.forecast)}` : ""}${e.previous ? ` · ant. ${esc(e.previous)}` : ""}</em></span></li>`,
    );
  }
  const body = list.length
    ? `<ol class="hm-tline">${li.join("")}</ol>`
    : `<p class="muted small">Sem divulgação de alto impacto nas próximas 48 h.</p>`;
  return `<section class="card hm-card hm-cal ${A(9)}"><header class="hm-ch"><div><span class="hm-eyebrow">Agenda</span><h3>Próximas 48 h</h3></div><button class="linkish" data-tab="calendar">Agenda →</button></header>${body}</section>`; // prettier-ignore
}

export function newsHtml(news, nowSec) {
  const list = topHeadlines(news, nowSec, 5);
  const body = list.length
    ? `<ul class="hm-news">${list
        .map(
          (it) =>
            `<li><button data-news-pop="${esc(it.link ?? "")}"><span class="hm-nt">${it.t ? esc(HHMM.format(new Date(it.t * 1000))) : ""}</span><span class="hm-nx">${esc(ptTitle(it))}</span><span class="hm-ns">${esc(it.source ?? "")}${it.hits?.length ? ` <span class="hm-hit">${esc(it.hits[0].sym)}</span>` : ""}</span></button></li>`,
        )
        .join("")}</ul>`
    : `<p class="muted small">Manchetes chegando…</p>`;
  return `<section class="card hm-card hm-newsc ${A(10)}"><header class="hm-ch"><div><span class="hm-eyebrow">Notícias</span><h3>Manchetes</h3></div><button class="linkish" data-tab="news">Todas →</button></header>${body}</section>`; // prettier-ignore
}

export function stepsCard(steps) {
  const n = steps.filter((s) => s.done).length;
  if (n === steps.length) return "";
  const pct0 = Math.round((n / steps.length) * 100);
  return `<section class="card home-steps ${A(11)}"><div class="home-steps-h"><h2>Primeiros passos</h2><span class="muted small">${n} de ${steps.length}</span></div>
    <div class="home-bar" role="progressbar" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="${steps.length}"><i style="width:${pct0}%"></i></div>
    <ol class="home-step-list">${steps
      .map(
        (s, i) =>
          `<li class="${s.done ? "done" : ""}"><span class="home-num">${s.done ? "✓" : i + 1}</span><div><b>${esc(s.title)}</b><p class="muted small">${esc(s.text)}</p></div>${s.done ? "" : s.btn}</li>`,
      )
      .join("")}</ol></section>`;
}

export const SEC_ICO = { market: "◍", wallet: "◫", opps: "◎" };

export function shortcutsHtml() {
  const first = (g) => (g.segs ? g.segs[0].tabs[0] : g.tabs[0]);
  const sec = GROUPS.filter((g) => g.id !== "home")
    .map(
      (g) =>
        `<button class="hm-sc" data-tab="${esc(first(g))}"><span class="hm-ico" aria-hidden="true">${SEC_ICO[g.id] ?? "•"}</span><b>${esc(g.label)}</b><em>${esc(g.q.split(/[.?]/)[0])}?</em></button>`,
    )
    .join("");
  const quick = [
    ["watch", "Watchlist"],
    ["journal", "Diário"],
    ["risk", "Risco"],
    ["screener", "Scanner"],
    ["macro", "Macro"],
    ["local", "Brasil"],
  ]
    .filter(([id]) => NAME[id])
    .map(([id, l]) => `<button class="hm-q" data-tab="${id}">${l}</button>`)
    .join("");
  return `<section class="hm-shortcuts ${A(12)}"><header class="hm-ch"><div><span class="hm-eyebrow">Navegar</span><h3>Ir para</h3></div><span class="hm-hint">teclas 1–5 · <kbd>/</kbd> busca</span></header><div class="hm-scs">${sec}</div><div class="hm-quick">${quick}</div></section>`; // prettier-ignore
}

export function mapDetails() {
  const sections = GROUPS.filter((g) => g.id !== "home")
    .map(
      (g) =>
        `<article class="home-sec"><h3>${esc(g.label)}</h3>${(g.segs ?? [{ tabs: g.tabs }])
          .map(
            (m) =>
              `${m.label ? `<h4 class="home-side">${m.flag} ${esc(m.label)}</h4>` : ""}<ul>${m.tabs
                .filter((id) => id !== "entry" && !ARCHIVE.includes(id))
                .map(
                  (id) =>
                    `<li><button class="home-link" data-tab="${id}" title="${esc(TAB_INFO[id].replace(/^(Offshore|Onshore) · /, ""))}">${esc(NAME[id])}</button></li>`,
                )
                .join("")}</ul>`,
          )
          .join("")}</article>`,
    )
    .join("");
  return `<details class="card hm-more"><summary>Mapa completo do app e como ler os sinais</summary>
    <div class="home-grid2">${sections}</div>
    <dl class="hm-legend">
      <div><dt><span class="tag buy">Entrada</span></dt><dd>A regra vê ponto de compra (ex.: recuo dentro de uma tendência de alta).</dd></div>
      <div><dt><span class="tag sell">Saída</span></dt><dd>A regra sugere reduzir ou sair de uma posição que você já tem.</dd></div>
      <div><dt><span class="tag wait">Risco</span></dt><dd>Limite de perda atingido (ex.: perdeu a média de 200 dias). Serve para proteger, não para prever.</dd></div>
    </dl></details>`;
}
