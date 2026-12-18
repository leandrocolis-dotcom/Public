// Embaixo do painel do IFR da janela do ativo (17/12/2026, pedido do usuário): legenda das marcas da curva
// (as do Raio X, `rsiMarks`) que abre e fecha, e uma faixa com o IFR de cada janela já calculada no app — as do IFR
// inteligente (1/5/15/60 min, motor único `rsiFramesOf`) e as do Raio X (30 min e diário) — uma ao lado da outra,
// para ler ao longo do dia. Só barras FECHADAS (o diário leva o preço de agora no lugar do fechamento de hoje,
// como a coluna "IFR diário" da Watchlist). Descrição, não sinal. Puro.
import { rsi } from "./chart-ta.js";
import { RSI_CFG, regPart, rsiFrame, rsiFramesOf, withTail } from "./rsi-calc.js";
import { MARK } from "./raiox.js";

const fin = (x) => Number.isFinite(x);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); // prettier-ignore

/**
 * Legenda das marcas: uma linha por marca que o gráfico pode desenhar (as de `MARK` + FS + divergência + trecho
 * provisório). tone = cor no gráfico (up = verde, dn = vermelho). Textos com as MESMAS regras de `rsiMarks`.
 */
export const MARK_LEGEND = [
  { kind: "x50up", tone: "up", name: "Cruzou 50 para cima", text: "Compradores assumiram o comando.", use: "Confirma uma alta que já começou. Bom para manter ou ampliar; sozinho chega tarde para comprar no fundo." }, // prettier-ignore
  { kind: "x50dn", tone: "dn", name: "Cruzou 50 para baixo", text: "Vendedores assumiram o comando.", use: "Se você tem o ativo, aperte o stop ou reduza. Evite comprar até voltar acima de 50." }, // prettier-ignore
  { kind: "os-in", tone: "dn", name: "Entrou em sobrevenda (≤ 30)", text: "Queda forte e esticada.", use: "Não compre ainda: pode seguir caindo. Espere sair da sobrevenda." }, // prettier-ignore
  { kind: "os-out", tone: "up", name: "Saiu da sobrevenda", text: "A queda perdeu força.", use: "Primeiro sinal de repique. Compra pequena só com stop abaixo do fundo; aumente se cruzar 50." }, // prettier-ignore
  { kind: "ob-in", tone: "up", name: "Entrou em sobrecompra (≥ 70)", text: "Alta forte e esticada.", use: "Não é ordem de venda: em tendência forte fica lá. Não compre esticado; quem tem, sobe o stop." }, // prettier-ignore
  { kind: "ob-out", tone: "dn", name: "Saiu da sobrecompra", text: "A alta perdeu força.", use: "Bom momento para realizar parte do lucro ou subir o stop." }, // prettier-ignore
  { kind: "pullback", tone: "up", name: "Recuo na faixa de alta ★", text: "Em tendência de alta, o IFR recuou a 40–55 e virou para cima.", use: "O ponto clássico de compra na alta: entrar no recuo, não no topo. Stop abaixo do fundo do recuo." }, // prettier-ignore
  { kind: "bounce", tone: "dn", name: "Repique na faixa de baixa", text: "Em tendência de baixa, o IFR repicou a 50–65 e virou para baixo.", use: "O repique acabou. Se você tem o ativo, é ponto para vender ou reduzir; não compre." }, // prettier-ignore
  { kind: "fs", sym: "FS", tone: "", name: "Failure swing", text: "O IFR rompeu o próprio topo/fundo antes do preço.", use: "Antecipa a virada. Verde: prepare a compra e espere o preço confirmar. Vermelho: proteja a posição." }, // prettier-ignore
  { kind: "div", sym: "╌", tone: "", name: "Divergência (linha tracejada)", text: "Preço e IFR apontam para lados diferentes.", use: "Alerta de virada, não gatilho. Verde: a queda está perdendo força. Vermelho: a alta está perdendo força. \"Oculta\" = a tendência deve continuar." }, // prettier-ignore
  { kind: "prov", sym: "┄", tone: "", name: "Trecho tracejado", text: "Barra ainda aberta (valor provisório).", use: "Ignore até fechar: o valor ainda muda." }, // prettier-ignore
].map((x) => ({ ...x, sym: x.sym ?? MARK[x.kind] }));

/** Lista da legenda (uma linha por marca), também usada no Raio X. */
export function markLegendList() {
  const rows = MARK_LEGEND.map(
    (x) =>
      `<li><b class="ifr-leg-s" data-t="${x.tone}" aria-hidden="true">${x.kind === "div" || x.kind === "prov" ? `<i class="ifr-leg-dash" data-k="${x.kind}"></i>` : esc(x.sym)}</b><span><b>${esc(x.name)}.</b> ${esc(x.text)} <span class="ifr-leg-use">→ ${esc(x.use)}</span></span></li>`,
  ).join("");
  return `<ul class="ifr-leg-ul">${rows}</ul>`;
}

/** Legenda que abre e fecha (<details>). open = estado salvo. */
export function markLegendHtml(open = false) {
  return `<details class="ifr-leg" data-ap-markleg data-keep${open ? " open" : ""}><summary>Legenda das marcas do IFR <span class="ifr-leg-mini" aria-hidden="true">${MARK_LEGEND.filter((x) => x.kind !== "prov").map((x) => esc(x.sym)).join(" ")}</span></summary>${markLegendList()}<p class="muted small">Use as marcas junto com a tendência: no mesmo sentido dela pesam mais; contra ela, pedem confirmação. Só valem em barra fechada. Nos testes do app, nenhuma marca sozinha bateu o custo da operação: são apoio à decisão, não ordem de compra ou venda.</p></details>`; // prettier-ignore
}

/** Janelas da faixa: as do IFR inteligente (1/5/15/60 min) e as do Raio X (30 min e diário). */
export const IFR_WINS = [
  { id: "m1", short: "1m", label: "1 min", n: 9, src: "IFR" },
  { id: "m5", short: "5m", label: "5 min", n: 14, src: "IFR · RX" },
  { id: "m15", short: "15m", label: "15 min", n: 14, src: "IFR" },
  { id: "m30", short: "30m", label: "30 min", n: 14, src: "RX" },
  { id: "m60", short: "60m", label: "60 min", n: 14, src: "IFR · RX" },
  { id: "d1", short: "D", label: "Diário", n: 14, src: "RX" },
];
const CFG30 = Object.freeze({ ...RSI_CFG, tf: Object.freeze({ ...RSI_CFG.tf, m30: Object.freeze({ min: 30, n: 14 }) }) }); // prettier-ignore

/** Zona curta da faixa (mesmas fronteiras 30/50/70 do Raio X). */
export function winZone(v) {
  if (!fin(v)) return { id: "na", text: "sem leitura", tone: "" };
  if (v >= 70) return { id: "ob", text: "sobrecompra", tone: "dn" };
  if (v >= 50) return { id: "hi", text: "compradores", tone: "up" };
  if (v > 30) return { id: "lo", text: "vendedores", tone: "dn" };
  return { id: "os", text: "sobrevenda", tone: "up" };
}

const cell = (w, v, prev, extra = {}) => {
  const d = fin(v) && fin(prev) ? v - prev : null;
  return {
    id: w.id,
    short: w.short,
    label: w.label,
    n: w.n,
    src: w.src,
    v: fin(v) ? v : null,
    d,
    zone: winZone(v),
    ...extra,
  };
};
const fromFrame = (w, f) => {
  if (!f) return cell(w, null, null, { why: "carregando" });
  if (!f.ok) return cell(w, null, null, { why: f.reason ?? "poucas barras" });
  const r = f.closed.r;
  return cell(w, f.value, r.at(-2), { at: f.lastEnd, stale: !!f.stale, warming: !!f.warming });
};

/**
 * IFR de cada janela. s5 = barras de 5 min `win=rsix` (com pré/pós e h60), s1 = barras de 1 min `win=m1`,
 * daily = fechamentos diários (o último já com o preço de agora, `withLatestDay`), nowS = agora (s),
 * regular/ext como o IFR inteligente (pregão: só o regular; fora: regular + cauda de pré/pós).
 * Devolve [{ id, label, n, v, d (variação contra a barra fechada anterior), zone, at, stale, warming, why, live }].
 */
export function ifrWindows(s5, s1, daily, nowS, { regular = true, ext = false } = {}) {
  const fr = s5 ? rsiFramesOf(s5, s1, nowS, { regular, ext }) : null;
  let f30 = null;
  if (s5?.t?.length) {
    const b5 = ext ? withTail(s5) : regPart(s5);
    const asOf = fin(s5.at) ? Math.floor(s5.at / 1000) : null;
    f30 = rsiFrame(b5, "m30", nowS, { regular, asOf, cfg: CFG30 });
  }
  return IFR_WINS.map((w) => {
    if (w.id === "d1") {
      const c = (daily ?? []).filter((x) => fin(x) && x > 0);
      if (c.length <= w.n)
        return cell(w, null, null, { why: daily ? "poucos pregões" : "carregando" });
      const r = rsi(c, w.n);
      return cell(w, r.at(-1), r.at(-2), { live: true });
    }
    if (w.id === "m1" && !s1) return cell(w, null, null, { why: "carregando" });
    return fromFrame(w, w.id === "m30" ? f30 : fr?.[w.id]);
  });
}

const f0 = (x) => String(Math.round(x));
const arrow = (d) => (!fin(d) ? "" : d >= 1 ? "↗" : d <= -1 ? "↘" : "→");

/** Faixa com uma janela ao lado da outra (fundo simples). hhmm(t s) formata a hora da última barra fechada. */
export function ifrWinsHtml(rows, hhmm = () => "", tr = null) {
  const box = rows
    .map((w) => {
      const tip = !fin(w.v)
        ? `IFR ${w.n} de ${w.label}: ${w.why ?? "sem leitura"}`
        : `IFR ${w.n} de ${w.label} = ${f0(w.v)} (${w.zone.text})${fin(w.d) ? `, ${w.d >= 0 ? "+" : ""}${w.d.toFixed(1)} contra a barra anterior` : ""}${w.live ? "; com o preço de agora no dia de hoje" : w.at ? `; última barra fechada às ${hhmm(w.at)}` : ""}${w.stale ? "; desatualizado" : ""}${w.warming ? "; ainda aquecendo (poucas barras)" : ""}. Janela de ${w.src === "RX" ? "Raio X" : w.src === "IFR" ? "IFR inteligente" : "IFR inteligente e Raio X"}.`; // prettier-ignore
      const v = fin(w.v) ? `${f0(w.v)}<i aria-hidden="true">${arrow(w.d)}</i>` : "–";
      return `<div class="ifr-win" data-z="${w.zone.id}"${w.stale ? " data-stale" : ""} title="${esc(tip)}"><span class="ifr-win-l">${esc(w.short ?? w.label)}</span><b class="ifr-win-v">${v}</b></div>`; // prettier-ignore
    })
    .join("");
  return `${trendLineHtml(tr)}<div class="ifr-wins" role="group" aria-label="IFR por janela">${box}</div>`;
}

const TR_TXT = {
  up: [
    "▲ Alta",
    "up",
    "preço subindo de forma consistente nas últimas ~3 h: comprar só no recuo do IFR, manter quem tem",
  ],
  down: [
    "▼ Baixa",
    "down",
    "preço caindo de forma consistente nas últimas ~3 h: não comprar; quem tem, proteja (stop)",
  ],
  rev: [
    "↔ Vai e volta",
    "rev",
    "preço oscila sem direção: IFR extremo tende a voltar ao meio; evite seguir rompimentos",
  ],
  none: [
    "– Sem tendência",
    "none",
    "movimento sem direção estatística clara: o IFR sozinho decide pouco",
  ],
};

/** Linha da Tendência curta (shortTrend, mesma da aba IFR) acima das janelas do IFR. tr null = não mostra. */
export function trendLineHtml(tr) {
  if (!tr) return "";
  if (tr.key === "wait") {
    const tip = "Tendência curta precisa de ~3 h de pregão regular de hoje (36 barras de 5 min).";
    return `<div class="ifr-trend" data-tr="wait" title="${esc(tip)}"><span class="ifr-win-l">Tendência curta</span> <b>⏳ aguardando 3 h de pregão</b></div>`; // prettier-ignore
  }
  const [txt, id, use] = TR_TXT[tr.key] ?? TR_TXT.none;
  const st = fin(tr.t) ? ` (t ${tr.t.toFixed(1)} · VR ${fin(tr.vr) ? tr.vr.toFixed(2) : "–"})` : "";
  const tip = `Tendência curta (últimas 36 barras de 5 min do pregão de hoje)${st}: ${use}. Única leitura do app que passou no teste (seguir por 60 min).`; // prettier-ignore
  return `<div class="ifr-trend" data-tr="${id}" title="${esc(tip)}"><span class="ifr-win-l">Tendência curta</span> <b>${txt}</b> <span class="ifr-trend-u">${esc(use)}</span></div>`; // prettier-ignore
}
