// Motor Intraday V1 — resumo de UM ativo para a coluna "Motor intraday" da tabela IFR inteligente e o balão de 3
// linhas (Abertura | Tendência | Risco). Puro: lê o registro (log) e o snapshot do motor (assets/ix-engine.js).
// Horários em Brasília (como o resto da tabela). A coluna resume; quem decide são os módulos M1/M2/M3 (docs/MOTOR-INTRADAY.md).

const hm = (t) =>
  Number.isFinite(t)
    ? new Date(t * 1000).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) // prettier-ignore
    : "–";
const money = (x) => (Number.isFinite(x) ? `US$ ${x.toFixed(2)}` : "–");

/** Opções do filtro da coluna (chave → rótulo), na ordem de prioridade de compra. */
export const IX_OPTS = [
  ["up_conf", "▲ Alta confirmada"],
  ["up_emerg", "↗ Alta emergente"],
  ["open", "◆ Alerta de abertura"],
  ["none", "– Sem tendência"],
  ["down", "▼ Baixa (emergente/confirmada)"],
  ["risk", "⚠ Risco na posição"],
  ["na", "… sem dados"],
];
export const IX_RANK = Object.fromEntries(IX_OPTS.map(([k], i) => [k, i]));

/**
 * { key, label, tone, lines: [abertura, tendência, risco], t } a partir do log e do snapshot.
 * key ∈ IX_OPTS; tone ∈ up | down | wait | dim (mesmas classes da tabela).
 */
export function ixSummary(log = [], snap = null) {
  if (!snap) return { key: "na", label: "…", tone: "dim", lines: ["Sem barras de 1 min de hoje ainda."], t: null }; // prettier-ignore
  // M1: alertas de abertura (A/B/D) ainda ativos = sem INVALIDADO/EXPIRADO
  const closed = new Set(log.filter((e) => e.mod === "M1" && (e.kind === "INVALIDADO" || e.kind === "EXPIRADO")).map((e) => e.alertId)); // prettier-ignore
  const m1All = log.filter((e) => e.mod === "M1" && e.kind === "ALERTA" && ["A", "B", "D"].includes(e.var)); // prettier-ignore
  const m1On = m1All.filter((e) => !closed.has(e.id));
  const m1Last = m1All.at(-1);
  const lOpen = m1On.length
    ? `Abertura: ${m1On.map((e) => e.var).join("+")} às ${hm(m1On.at(-1).t)}, alvo ${money(m1On.at(-1).alvo)}, invalida abaixo de ${money(m1On.at(-1).min_congelada)}` // prettier-ignore
    : m1Last
      ? `Abertura: ${m1Last.var} às ${hm(m1Last.t)} encerrado`
      : "Abertura: sem alerta";
  // M2 principal (E5)
  const m2 = snap.m2?.E5 ?? null;
  const st = m2?.state ?? "SEM_TENDENCIA";
  const dir = m2?.dir ?? null;
  const press = m2?.pressure ? " · sob pressão" : "";
  let lTrend = "Tendência: sem tendência";
  if (st === "CONFIRMADA")
    lTrend = `Tendência: ${dir} confirmada (${String(m2.motivo ?? "").toLowerCase()}) desde ${hm(m2.tConf)}, protegido ${money(m2.protegido)}${press}${m2.semAvanco ? ` · ${m2.semAvanco}` : ""}`; // prettier-ignore
  else if (st === "EMERGENTE")
    lTrend = `Tendência: ${dir} emergente desde ${hm(m2.tEmerg)}, base ${money(m2.base)} (fechar além dela = falhou)`; // prettier-ignore
  // M3: só com posição
  const m3Ev = log.filter((e) => e.mod === "M3" && !e.shadow && (e.kind === "LIMITE" || e.kind === "DETERIORACAO")); // prettier-ignore
  const lim = m3Ev.find((e) => e.kind === "LIMITE");
  const lastT = log.filter((e) => e.mod !== "ENG").reduce((m, e) => Math.max(m, e.t ?? 0), 0);
  const detNow = m3Ev.filter((e) => e.kind === "DETERIORACAO" && e.t === lastT);
  const lRisk = !snap.m3
    ? "Risco: sem posição"
    : lim
      ? `Risco: ⛔ limite ${money(lim.limite)} tocado às ${hm(lim.t)}`
      : detNow.length
        ? `Risco: deterioração (${detNow.map((e) => e.regra).join(" e ")}) no fechamento das ${hm(lastT)}`
        : "Risco: posição sem deterioração agora";
  // pré/pós (15/12/2026): instância própria do trecho; a abertura (M1) só existe no pregão regular
  const ext = snap.seg === "pre" || snap.seg === "post";
  const segTxt = snap.seg === "pre" ? "Pré" : "Pós";
  const lines = ext
    ? [`${segTxt}-mercado: leitura só deste trecho (minuto 1 = início do ${snap.seg === "pre" ? "pré, 4h" : "pós, no fechamento"})`, lTrend, lRisk] // prettier-ignore
    : [lOpen, lTrend, lRisk];
  const out = pickSummary({ lim, detNow, st, dir, press, m2, m1On, lines, lastT });
  if (ext) out.label = `${segTxt} · ${out.label}`;
  return out;
}

function pickSummary({ lim, detNow, st, dir, press, m2, m1On, lines, lastT }) {
  if (lim || detNow.length) return { key: "risk", label: lim ? "⛔ Limite" : "⚠ Deterioração", tone: "down", lines, t: lim?.t ?? lastT }; // prettier-ignore
  if (st === "CONFIRMADA" && dir === "alta") return { key: "up_conf", label: `▲ Alta confirmada${press ? " ⋯" : ""}`, tone: "up", lines, t: m2.tConf }; // prettier-ignore
  if (st === "EMERGENTE" && dir === "alta") return { key: "up_emerg", label: "↗ Alta emergente", tone: "up", lines, t: m2.tEmerg }; // prettier-ignore
  if (m1On.length) return { key: "open", label: `◆ Abertura ${m1On.map((e) => e.var).join("+")}`, tone: "up", lines, t: m1On.at(-1).t }; // prettier-ignore
  if (dir === "baixa" && (st === "CONFIRMADA" || st === "EMERGENTE")) return { key: "down", label: st === "CONFIRMADA" ? "▼ Baixa confirmada" : "↘ Baixa emergente", tone: "down", lines, t: st === "CONFIRMADA" ? m2.tConf : m2.tEmerg }; // prettier-ignore
  return { key: "none", label: "– Sem tendência", tone: "dim", lines, t: null };
}
