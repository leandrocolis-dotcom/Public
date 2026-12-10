// IFR inteligente — 4/5: leitura em texto e avisos por TRANSIÇÃO de estado (puro). 18 tipos (RSI_ALERTS).
// Por nível (ob, os, ext, accelLoss, divBear, divBull, divHidden, fs, exh, corr, regime, conflict): avisa quando o
// nível SOBE (regime: quando troca), com cooldown por ativo+evento; nível que cai a 0 reativa o evento.
// Pela máquina de estados (norm, deter, correcting, reversal, recovery, resume): avisa quando o estado CONFIRMADO
// (2 barras fechadas) entra no estado correspondente, com o mesmo cooldown; saída de estado ruim = registro de
// encerramento (sem notificação). Só com dados frescos do pregão regular e barras fechadas.
import { corrLabel, exhLabel, momLabel, regimeLabel } from "./rsi-scores.js";
import { DIV_LABEL } from "./rsi-divergence.js";
import { activeScenarios } from "./rsi-scenarios.js";
import { STATES, isBad, stateLabel, stepState } from "./rsi-state.js";

export const RSI_ALERT_CFG = Object.freeze({ cooldownMin: 30, maxLog: 300 });

/** Os 18 tipos de aviso: título, tipo (risco/info) e o que dispara. */
export const RSI_ALERTS = Object.freeze({
  ob: { title: "ENTRADA EM SOBRECOMPRA", kind: "info", src: "IFR 5m ≥ 70" },
  os: { title: "ENTRADA EM SOBREVENDA", kind: "info", src: "IFR 5m ≤ 30" },
  ext: { title: "EXTENSÃO EXTREMA", kind: "risco", src: "IFR 5m ≥ 80 (≤ 20) e/ou preço ≥ 2,5 ATR da VWAP com IFR extremo" },
  accelLoss: { title: "PERDA DE ACELERAÇÃO", kind: "risco", src: "IFR extremo e o preço perdendo aceleração (ou desaceleração com preço ainda avançando)" },
  norm: { title: "NORMALIZAÇÃO DE MOMENTUM", kind: "info", src: "estado NORMALIZAÇÃO confirmado" },
  deter: { title: "DETERIORAÇÃO DE MOMENTUM", kind: "risco", src: "estado DETERIORAÇÃO confirmado (preço e IFR contra o lado)" },
  divBear: { title: "DIVERGÊNCIA BAIXISTA", kind: "risco", src: "divergência regular baixista confirmada (pivô com 2 barras)" },
  divBull: { title: "DIVERGÊNCIA ALTISTA", kind: "info", src: "divergência regular altista confirmada" },
  divHidden: { title: "DIVERGÊNCIA OCULTA", kind: "info", src: "divergência oculta confirmada (continuação)" },
  fs: { title: "FAILURE SWING", kind: "risco", src: "failure swing de Wilder confirmado (rompeu o topo/fundo intermediário)" },
  exh: { title: "EXAUSTÃO ALTA", kind: "risco", src: "exaustão ≥ 70 (nível 2 ≥ 85)" },
  corr: { title: "RISCO DE CORREÇÃO CRESCENTE", kind: "risco", src: "risco de correção ≥ 50 / 70 / 85" },
  correcting: { title: "CORREÇÃO EM ANDAMENTO", kind: "risco", src: "estado CORREÇÃO confirmado" },
  reversal: { title: "POSSÍVEL REVERSÃO", kind: "risco", src: "estado POSSÍVEL REVERSÃO confirmado" },
  recovery: { title: "RECUPERAÇÃO DE MOMENTUM", kind: "info", src: "estado RECUPERAÇÃO confirmado" },
  resume: { title: "RETOMADA DE TENDÊNCIA", kind: "info", src: "estado RETOMADA confirmado" },
  regime: { title: "MUDANÇA DE REGIME", kind: "info", src: "regime 5/15/60 min troca de lado (±25)" },
  conflict: { title: "CONFLITO ENTRE TEMPOS", kind: "info", src: "5/15/60 min em lados opostos de 50 com ≥ 20 pts de distância" },
}); // prettier-ignore

const STATE_EV = { NORMALIZACAO: "norm", DETERIORACAO: "deter", CORRECAO: "correcting", REVERSAO: "reversal", RECUPERACAO: "recovery", RETOMADA: "resume" }; // prettier-ignore

const r0 = (x) => (Number.isFinite(x) ? Math.round(x) : "–");
const a1 = (x) => (Number.isFinite(x) ? `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(1)}` : "–");
const usd = (x) => (Number.isFinite(x) ? `US$ ${x.toFixed(x >= 100 ? 2 : 3)}` : "–");
const side = (s) => (s > 0 ? "comprador" : s < 0 ? "vendedor" : "neutro");

/** Texto gerado dos dados (nada fixo): estado, multitempo, preço × IFR, exaustão/correção, divergência, limites. */
export function rsiNarrative(read, sm = null) {
  if (!read?.ok) return `Sem leitura: ${read?.reason ?? "dados insuficientes"}.`;
  const out = [];
  const reg = read.reg?.score;
  if (reg == null) out.push("Regime sem tempos gráficos maiores suficientes.");
  else if (Math.abs(reg) < 25)
    out.push("Sem predominância clara de momento nos tempos gráficos maiores.");
  else out.push(`Movimento ${side(read.side)} predominante (regime ${regimeLabel(reg)}).`);
  if (sm?.st && sm.st !== "NORMAL") out.push(`Estado: ${stateLabel(sm.st, read.side).toLowerCase()}${sm.prov ? " (provisório, ainda sem 2 barras)" : ""}.`); // prettier-ignore
  const sc = activeScenarios(read).filter((s) => !/^mtf/.test(s.id) && s.cls !== "contexto");
  if (sc.length)
    out.push(
      sc
        .slice(0, 2)
        .map((s) => s.text)
        .join(" "),
    );
  else if (read.phase) out.push(`Fase: ${read.phase}.`);
  if (read.mtf?.kind && read.mtf.kind !== "indisponível") out.push(read.mtf.text);
  const e = read.exh?.score ?? 0;
  if (e >= 25) out.push(`Exaustão ${exhLabel(e)} (${e}/100${read.exh.category ? `, ${read.exh.category}` : ""}).`); // prettier-ignore
  if (read.corr && read.corr.key !== "-") out.push(`Estágio ${read.corr.key}: ${read.corr.stage}; risco de correção ${corrLabel(read.corr.score)} (${read.corr.score}/100).`); // prettier-ignore
  if (read.div) out.push(`Divergência ${DIV_LABEL[read.div.type]} ${read.div.cls} confirmada no ${read.div.tf === "m5" ? "5" : "15"} min${read.div.multiTf ? " e no outro tempo" : ""}.`); // prettier-ignore
  else if (read.divForming) out.push(`Divergência ${DIV_LABEL[read.divForming.type]} em formação (sem pivô confirmado: não conta).`); // prettier-ignore
  if (read.fs) out.push(`Failure swing ${read.fs.kind === "bull" ? "de alta" : "de baixa"} ${read.fs.state} (${read.fs.tf === "m15" ? "15" : "5"} min).`); // prettier-ignore
  if (read.scenario && e >= 25) out.push(`Desfechos possíveis: ${read.scenario}. Exaustão não é reversão.`); // prettier-ignore
  if (read.ctxReason) out.push(`Sem contexto de preço (${read.ctxReason}).`);
  if (read.stale) out.push("Dados desatualizados: leitura sem valor de confirmação.");
  return out.join(" ");
}

/** Níveis discretos dos avisos por nível: evento → nível (0 = fora). Nulo sem leitura fresca. */
export function rsiStates(read) {
  if (!read?.ok || read.stale) return null;
  const r5 = read.mom?.rsi ?? read.values?.m5?.v;
  const lvl = (s, a, b, c) => (s >= c ? 3 : s >= b ? 2 : s >= a ? 1 : 0);
  const regS = read.reg?.score ?? 0;
  const divCls = (types) => (types.includes(read.div?.type) ? { fraca: 1, moderada: 2, forte: 3 }[read.div.cls] : 0); // prettier-ignore
  const vw = read.ctx?.vwap;
  const extreme = r5 >= 70 ? 1 : r5 <= 30 ? -1 : 0;
  const far = !!(vw?.far && extreme && Math.sign(vw.dist) === extreme);
  const deep = r5 >= 80 || r5 <= 20;
  const decel = read.exh?.items?.some((i) => i.k === "decel");
  return {
    ob: r5 >= 70 ? 1 : 0,
    os: r5 <= 30 ? 1 : 0,
    ext: deep || far ? (deep && far ? 2 : 1) : 0,
    accelLoss: read.pr?.exhWarn || (decel && extreme) ? 1 : 0,
    divBear: divCls(["bear"]),
    divBull: divCls(["bull"]),
    divHidden: divCls(["hbear", "hbull"]),
    fs: read.fs?.confirmed ? { fraca: 1, moderada: 2, forte: 3 }[read.fs.cls] : 0,
    exh: lvl(read.exh?.score ?? 0, 70, 85, 999),
    corr: lvl(read.corr?.score ?? 0, 50, 70, 85),
    regime: regS >= 25 ? 1 : regS <= -25 ? -1 : 0, // mudança (não nível)
    conflict: read.mtf?.conflict ? 1 : 0,
  };
}

/** Justificativa e intensidade por tipo, geradas dos números. */
function explain(ev, lvl, read, extra = {}) {
  const v = read.values ?? {};
  const pr = read.pr;
  const px = pr ? `preço ${a1(pr.dpx)} ATR em 15 min` : "sem contexto de preço";
  const inten = (l) => ["", "fraca", "moderada", "forte"][Math.min(3, l)] || "fraca";
  switch (ev) {
    case "ob":
    case "os":
      return { why: `IFR 5m em ${r0(v.m5?.v)} (${px}). ${pr?.healthy ? "Preço acelerando: estendido, ainda saudável." : "Zona extrema não é sinal de virada por si só."}`, int: "–" }; // prettier-ignore
    case "ext":
      return { why: `IFR 5m em ${r0(v.m5?.v)}; preço a ${a1(read.ctx?.vwap?.dist)} ATR da VWAP.`, int: inten(lvl + 1) }; // prettier-ignore
    case "accelLoss":
      return { why: `IFR 5m em ${r0(v.m5?.v)}; ${px} contra ${a1(read.ctx?.prev3)} ATR nas 3 barras anteriores.`, int: "moderada" }; // prettier-ignore
    case "norm":
      return { why: pr?.normalization || pr?.code === "normDn" || pr?.code === "normUp" ? `IFR 5m ${pr.rd < 0 ? "recuou" : "subiu"} de ${r0(pr.from)} para ${r0(pr.to)}, enquanto o preço permaneceu lateralizado (${a1(pr.dpx)} ATR). Sem evidência relevante de ${pr.rd < 0 ? "pressão vendedora" : "força compradora nova"}.` : `IFR 5m voltando ao centro (${r0(v.m5?.v)}) sem movimento relevante de preço.`, int: "–" }; // prettier-ignore
    case "deter":
      return { why: `Preço e IFR contra o lado ${side(read.side)}: IFR 5m de ${r0(pr?.from)} para ${r0(pr?.to)}, ${px}.`, int: inten(Math.abs(pr?.dpx ?? 0) >= 2 ? 3 : 2) }; // prettier-ignore
    case "divBear":
    case "divBull":
    case "divHidden":
      return { why: `Divergência ${DIV_LABEL[read.div?.type] ?? ""} no ${read.div?.tf === "m15" ? "15" : "5"} min: IFR ${a1(read.div?.dr)} pts entre os pivôs, preço ${a1((read.div?.dp ?? 0) * 100)}%.`, int: read.div?.cls ?? "–" }; // prettier-ignore
    case "fs":
      return { why: `Failure swing ${read.fs?.kind === "bull" ? "de alta" : "de baixa"} no ${read.fs?.tf === "m15" ? "15" : "5"} min: IFR ${r0(read.fs?.levels?.a)} → topo/fundo ${r0(read.fs?.levels?.b)} → ${r0(read.fs?.levels?.c)}, rompido.`, int: read.fs?.cls ?? "–" }; // prettier-ignore
    case "exh":
      return { why: `Exaustão ${read.exh?.score}/100 (${read.exh?.category ?? ""}): ${read.exh?.items.map((i) => i.why).join("; ")}. Exaustão não é reversão.`, int: lvl >= 2 ? "forte" : "moderada" }; // prettier-ignore
    case "corr":
      return { why: `Risco de correção ${read.corr?.score}/100, estágio ${read.corr?.key}: ${read.corr?.stage}.`, int: inten(lvl) }; // prettier-ignore
    case "correcting":
    case "reversal":
    case "recovery":
    case "resume":
      return { why: `${extra.why ?? ""}. ${read.mtf?.text ?? ""}`.trim(), int: ev === "reversal" ? "forte" : "moderada" }; // prettier-ignore
    case "regime":
      return { why: `Regime ${regimeLabel(read.reg?.score)} (${read.reg?.score}); ${read.mtf?.text ?? ""}`, int: "–" }; // prettier-ignore
    case "conflict":
      return { why: read.mtf?.text ?? "tempos gráficos discordam", int: "–" };
    default:
      return { why: "", int: "–" };
  }
}

function buildAlert(sym, ev, lvl, read, now, was, extra = {}) {
  const v = read.values ?? {};
  const meta = RSI_ALERTS[ev] ?? { title: ev, kind: "info" };
  const { why, int } = explain(ev, lvl, read, extra);
  const title = ev === "regime" ? `${sym} — ${meta.title}: ${side(was)} → ${side(lvl)}` : `${sym} — ${meta.title}${/^(ext|corr|exh|div|fs)/.test(ev) && lvl >= 2 ? ` (nível ${lvl})` : ""}`; // prettier-ignore
  const tf = /^div/.test(ev) ? read.div?.tf : ev === "fs" ? read.fs?.tf : ev === "regime" || ev === "conflict" ? "m5/m15/m60" : "m5"; // prettier-ignore
  const nums = `IFR 5m ${r0(v.m5?.v)} · 15m ${r0(v.m15?.v)} · 60m ${r0(v.m60?.v)} · ${usd(read.price)}.`;
  const tail = /^(divBear|exh|ob|accelLoss|corr|ext)$/.test(ev) ? " Não é reversão confirmada." : /^(divBull|os|recovery)$/.test(ev) ? " Ainda sem confirmação de reversão." : ""; // prettier-ignore
  return {
    key: `rsi|${sym}|${ev}|${lvl}|${read.bar ?? Math.floor(now / 60_000)}`,
    at: now,
    sym,
    ev,
    lvl,
    kind: meta.kind,
    tf,
    title,
    why,
    intensity: int,
    price: read.price ?? null,
    body: `${why} ${nums}${tail}`.trim(),
    values: { m1: v.m1?.v, m5: v.m5?.v, m15: v.m15?.v, m60: v.m60?.v, mom: read.mom?.score, reg: read.reg?.score, exh: read.exh?.score, corr: read.corr?.score }, // prettier-ignore
    notify: true,
  };
}

/**
 * Compara com o estado anterior. prev = { [ev]: { lvl, at }, _sm: estado da máquina }. Devolve { alerts, next, sm }.
 * Avisa quando o nível SOBE (ou o regime troca) e o cooldown do evento passou; nível 0 limpa (reativa depois).
 * Estados da máquina: avisa na entrada confirmada (cooldown por ativo+evento) e registra o encerramento.
 */
export function rsiTransitions(sym, read, prev = {}, now = Date.now(), cfg = RSI_ALERT_CFG) {
  const st = rsiStates(read);
  const next = { ...prev };
  const alerts = [];
  if (!st) return { alerts, next, sm: prev?._sm ?? null };
  const cool = (p) => !p?.at || now - p.at >= cfg.cooldownMin * 60_000;
  for (const [ev, lvl] of Object.entries(st)) {
    const p = prev[ev];
    const was = p?.lvl ?? 0;
    const changed = ev === "regime" ? p != null && lvl !== was : lvl > was;
    if (changed && cool(p)) {
      alerts.push(buildAlert(sym, ev, lvl, read, now, was));
      next[ev] = { lvl, at: now };
    } else if (!changed && lvl !== was)
      next[ev] = { lvl, at: p?.at ?? 0 }; // caiu/zerou: reativa depois
    else if (ev === "regime" && p == null) next[ev] = { lvl, at: 0 }; // 1ª leitura: só memoriza o lado
    // mudou dentro do cooldown: guarda o nível antigo; avisa depois se continuar
  }
  // máquina de estados (só com barra nova fechada)
  const { next: sm, change } = stepState(prev._sm, read, now);
  next._sm = sm;
  if (change) {
    const ev = STATE_EV[change.to];
    if (ev && cool(prev[ev])) {
      alerts.push(buildAlert(sym, ev, 1, read, now, 0, change));
      next[ev] = { lvl: 1, at: now };
    }
    if (isBad(change.from) && !isBad(change.to))
      alerts.push({ key: `rsi|${sym}|fim|${change.from}|${read.bar}`, at: now, sym, ev: "fim", lvl: 0, kind: "info", tf: "m5", title: `${sym} — FIM: ${STATES[change.from].label.toUpperCase()}`, why: `Estado ${STATES[change.from].label.toLowerCase()} encerrado (agora ${STATES[change.to].label.toLowerCase()}).`, body: `Estado ${STATES[change.from].label.toLowerCase()} encerrado: ${change.why}.`, price: read.price ?? null, notify: false }); // prettier-ignore
  }
  return { alerts, next, sm };
}

export { momLabel };
