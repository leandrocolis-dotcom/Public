// IFR inteligente — 4/5: leitura em texto e avisos por TRANSIÇÃO de estado (puro).
// Estado por ativo × evento: avisa só quando o estado muda (ou sobe de nível), com cooldown por ativo+evento;
// volta a valer quando o estado acaba e reaparece. Só com dados frescos do pregão regular e barras fechadas.
import { corrLabel, exhLabel, momLabel, regimeLabel } from "./rsi-scores.js";
import { DIV_LABEL } from "./rsi-divergence.js";

export const RSI_ALERT_CFG = Object.freeze({ cooldownMin: 30, maxLog: 300 });

const r0 = (x) => (Number.isFinite(x) ? Math.round(x) : "–");

/** Texto gerado dos dados (nada fixo). */
export function rsiNarrative(read) {
  if (!read?.ok) return `Sem leitura: ${read?.reason ?? "dados insuficientes"}.`;
  const out = [];
  const reg = read.reg?.score;
  const side = read.side > 0 ? "comprador" : "vendedor";
  if (reg == null) out.push("Regime sem tempos gráficos maiores suficientes.");
  else if (Math.abs(reg) < 25)
    out.push("Sem predominância clara de momento nos tempos gráficos maiores.");
  else out.push(`Movimento ${side} predominante (regime ${regimeLabel(reg)}).`);
  if (read.phase) out.push(`Fase: ${read.phase}.`);
  const e = read.exh?.score ?? 0;
  if (e >= 25)
    out.push(`Exaustão ${exhLabel(e)} (${read.exh.items.map((i) => i.why).join("; ")}).`);
  if (read.corr && read.corr.stage !== "sem extensão") out.push(`Estado: ${read.corr.stage}; risco de correção ${corrLabel(read.corr.score)}.`); // prettier-ignore
  if (read.div) out.push(`Divergência ${DIV_LABEL[read.div.type]} ${read.div.cls} no ${read.div.tf === "m5" ? "5" : "15"} min${read.div.multiTf ? ", confirmada no outro tempo gráfico" : ""}.`); // prettier-ignore
  if (read.scenario) out.push(`Cenário: ${read.scenario}. Exaustão não é reversão confirmada.`);
  if (read.stale) out.push("Dados desatualizados: leitura sem valor de confirmação.");
  return out.join(" ");
}

/** Estados discretos usados nos avisos: evento → nível (0 = fora). */
export function rsiStates(read) {
  if (!read?.ok || read.stale) return null;
  const v5 = read.values.m5?.v;
  const r5 = read.mom?.rsi ?? v5;
  const lvl = (s, a, b, c) => (s >= c ? 3 : s >= b ? 2 : s >= a ? 1 : 0);
  const side = read.side;
  const regS = read.reg?.score ?? 0;
  return {
    ob: r5 >= 80 ? 2 : r5 >= 70 ? 1 : 0,
    os: r5 <= 20 ? 2 : r5 <= 30 ? 1 : 0,
    momUpFade: side > 0 && (read.mom?.s3 ?? 0) < -8 && r5 > 55 ? 1 : 0,
    momDnFade: side < 0 && (read.mom?.s3 ?? 0) > 8 && r5 < 45 ? 1 : 0,
    divBear: read.div?.type === "bear" ? { fraca: 1, moderada: 2, forte: 3 }[read.div.cls] : 0,
    divBull: read.div?.type === "bull" ? { fraca: 1, moderada: 2, forte: 3 }[read.div.cls] : 0,
    exhUp: side > 0 ? lvl(read.exh?.score ?? 0, 70, 85, 999) : 0,
    exhDn: side < 0 ? lvl(read.exh?.score ?? 0, 70, 85, 999) : 0,
    corr: lvl(read.corr?.score ?? 0, 50, 70, 85),
    trendLoss: /deterioração|transição/.test(read.phase ?? "") ? 1 : 0,
    recovery: /recuperação|retomada vendedora|possível retomada/.test(`${read.phase} ${read.corr?.stage}`) ? 1 : 0, // prettier-ignore
    regime: regS >= 25 ? 1 : regS <= -25 ? -1 : 0, // mudança (não nível)
  };
}

const INFO = new Set(["recovery", "regime"]);
const NAMES = {
  ob: "IFR em sobrecompra",
  os: "IFR em sobrevenda",
  momUpFade: "momento comprador perdendo força",
  momDnFade: "pressão vendedora perdendo força",
  divBear: "divergência baixista identificada",
  divBull: "divergência altista identificada",
  exhUp: "exaustão compradora elevada",
  exhDn: "exaustão vendedora elevada",
  corr: "risco de correção em elevação",
  trendLoss: "tendência perdendo consistência",
  recovery: "recuperação de momento após correção",
  regime: "mudança de regime",
};
const regTxt = (x) => (x > 0 ? "comprador" : x < 0 ? "vendedor" : "neutro");

/**
 * Compara com o estado anterior. prev = { [ev]: { lvl, at } }. Devolve { alerts, next }.
 * Avisa quando o nível SOBE (ou o regime troca) e o cooldown do evento passou; nível 0 limpa (reativa depois).
 */
export function rsiTransitions(sym, read, prev = {}, now = Date.now(), cfg = RSI_ALERT_CFG) {
  const st = rsiStates(read);
  const next = { ...prev };
  const alerts = [];
  if (!st) return { alerts, next };
  for (const [ev, lvl] of Object.entries(st)) {
    const p = prev[ev];
    const was = p?.lvl ?? 0;
    const changed = ev === "regime" ? p != null && lvl !== was : lvl > was;
    const cool = !p?.at || now - p.at >= cfg.cooldownMin * 60_000;
    if (changed && cool) {
      alerts.push(buildAlert(sym, ev, lvl, read, now, was));
      next[ev] = { lvl, at: now };
    } else if (!changed && lvl !== was) next[ev] = { lvl, at: p?.at ?? 0 }; // caiu/zerou: reativa depois
    // mudou dentro do cooldown: guarda o nível antigo; avisa depois se continuar
  }
  return { alerts, next };
}

function buildAlert(sym, ev, lvl, read, now, was) {
  const v = read.values;
  const nums = `IFR 5m ${r0(v.m5?.v)} · 15m ${r0(v.m15?.v)} · 60m ${r0(v.m60?.v)}.`;
  const title = ev === "regime" ? `${sym}: regime ${regTxt(was)} → ${regTxt(lvl)}` : `${sym}: ${NAMES[ev]}${lvl >= 2 && /^(ob|os|corr|div)/.test(ev) ? ` (nível ${lvl})` : ""}`; // prettier-ignore
  const extra = [];
  if (read.exh?.score >= 25) extra.push(`Exaustão ${read.exh.score}/100.`);
  if (read.corr) extra.push(`Risco de correção ${read.corr.score}/100 (${read.corr.stage}).`);
  if (/^(divBull|exhDn|os|momDnFade)/.test(ev))
    extra.push("Atenção para possível recuperação, ainda sem confirmação de reversão.");
  if (/^(divBear|exhUp|ob|momUpFade|corr)/.test(ev)) extra.push("Não é reversão confirmada.");
  return {
    key: `rsi|${sym}|${ev}|${lvl}|${Math.floor(now / 60_000)}`,
    at: now,
    sym,
    ev,
    lvl,
    kind: INFO.has(ev) ? "info" : "risco",
    tf: ev.startsWith("div") ? read.div?.tf : "m5",
    title,
    body: `${nums} ${extra.join(" ")}`.trim(),
    values: { m1: v.m1?.v, m5: v.m5?.v, m15: v.m15?.v, m60: v.m60?.v, mom: read.mom?.score, reg: read.reg?.score, exh: read.exh?.score, corr: read.corr?.score }, // prettier-ignore
  };
}

export { momLabel };
