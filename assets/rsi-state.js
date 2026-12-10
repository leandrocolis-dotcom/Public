// IFR inteligente — MÁQUINA DE ESTADOS por ativo (puro). Estados: NORMAL, ATENÇÃO, DETERIORAÇÃO, EXAUSTÃO, CORREÇÃO,
// POSSÍVEL REVERSÃO, NORMALIZAÇÃO, RECUPERAÇÃO DE MOMENTUM, RETOMADA DE TENDÊNCIA. Nada muda só por cruzar um nível:
// o estado candidato precisa se repetir em `confirmBars` barras FECHADAS seguidas de 5 min (entrada/saída), avança só
// quando chega barra nova (a mesma barra não conta duas vezes) e RECUPERAÇÃO/RETOMADA só existem depois de um estado
// ruim recente (memória de `memoryBars`). Cooldown de reativação: voltar ao mesmo estado antes de `cooldownMin` não
// gera aviso novo (rsi-alerts.js). Parâmetros REGISTRADOS em 10/12/2026.

export const SM_CFG = Object.freeze({ confirmBars: 2, memoryBars: 36, cooldownMin: 30, hist: 12 });

export const STATES = Object.freeze({
  NORMAL: { label: "Normal", tone: "dim", entry: "sem condição especial", exit: "qualquer outro estado confirmado" },
  ATENCAO: { label: "Atenção", tone: "wait", entry: "exaustão ≥ 25, risco de correção ≥ 50 ou tempos em conflito", exit: "condição some por 2 barras" },
  DETERIORACAO: { label: "Deterioração", tone: "down", entry: "preço E IFR andando contra o lado dominante (não só o IFR)", exit: "preço para de cair contra o lado ou vira correção" },
  EXAUSTAO: { label: "Exaustão", tone: "down", entry: "exaustão ≥ 70", exit: "exaustão < 50 por 2 barras" },
  CORRECAO: { label: "Correção", tone: "down", entry: "estágio E: IFR 5 min contra o lado com o maior a favor", exit: "retomada, reversão ou volta ao normal" },
  REVERSAO: { label: "Possível reversão", tone: "down", entry: "estágio G (15 min contra o lado) + divergência/failure swing ou 60 min perdendo 50", exit: "15 min volta para o lado do regime" },
  NORMALIZACAO: { label: "Normalização", tone: "dim", entry: "IFR volta ao centro com o preço lateral (suavização de Wilder)", exit: "preço volta a andar" },
  RECUPERACAO: { label: "Recuperação de momentum", tone: "up", entry: "depois de correção/deterioração: IFR 5 min voltando a favor (estágio F)", exit: "retomada confirmada ou nova queda" },
  RETOMADA: { label: "Retomada de tendência", tone: "up", entry: "depois de correção: 5 e 15 min de volta ao lado do regime com o preço avançando", exit: "normal depois de 2 barras" },
}); // prettier-ignore

const BAD = new Set(["DETERIORACAO", "EXAUSTAO", "CORRECAO", "REVERSAO"]);

/** Estado candidato de UMA leitura (sem histórico de confirmação). mem.bad = houve estado ruim recente. */
export function candidateState(read, mem = {}) {
  if (!read?.ok || read.stale) return null;
  const s = read.side || 1;
  const x = (v) => (s > 0 ? v : 100 - v);
  const r5 = read.values?.m5?.v;
  const r15 = read.values?.m15?.v;
  const key = read.corr?.key;
  const exh = read.exh?.score ?? 0;
  const corr = read.corr?.score ?? 0;
  const pr = read.pr;
  const against = (t) => t === (s > 0 ? "bear" : "bull");
  const sigAgainst =
    (read.div && against(read.div.type)) || (read.fs?.confirmed && against(read.fs.kind));
  const big60 = read.values?.m60?.v;
  if (key === "G" && (sigAgainst || (Number.isFinite(big60) && x(big60) < 50)))
    return { st: "REVERSAO", why: `15 min contra o lado${sigAgainst ? " + divergência/failure swing" : " e 60 min perdendo 50"}` }; // prettier-ignore
  if (key === "E" || key === "G") return { st: "CORRECAO", why: read.corr.stage };
  if (exh >= 70) return { st: "EXAUSTAO", why: `exaustão ${exh}` };
  if (mem.bad && key === "F") {
    const fwd = Number.isFinite(r15) && x(r15) > 50 && x(r5) > 50 && pr?.px === s;
    return fwd ? { st: "RETOMADA", why: "5 e 15 min de volta ao lado do regime com o preço avançando" } : { st: "RECUPERACAO", why: read.corr.stage }; // prettier-ignore
  }
  if (mem.bad && Number.isFinite(r15) && x(r15) > 50 && x(r5) > 55 && pr?.px === s)
    return { st: "RETOMADA", why: "5 e 15 min de volta ao lado do regime com o preço avançando" };
  if (pr?.normalization || read.prSide === "normalização")
    return { st: "NORMALIZACAO", why: pr?.label ?? "IFR voltando ao centro com preço lateral" };
  if (read.prSide === "contra" && x(r5) < 60) return { st: "DETERIORACAO", why: pr.label };
  if (exh >= 25 || corr >= 50 || read.mtf?.conflict)
    return { st: "ATENCAO", why: exh >= 25 ? `exaustão ${exh}` : corr >= 50 ? `risco de correção ${corr}` : "tempos em conflito" }; // prettier-ignore
  return { st: "NORMAL", why: "sem condição especial" };
}

/**
 * Um passo da máquina. prev = { st, since, cand, candN, lastBar, bad, side, hist } (persistido por ativo).
 * Devolve { next, change } — change = { from, to, why, at, bar } quando o estado confirmado troca.
 */
export function stepState(prev, read, now = Date.now(), cfg = SM_CFG) {
  const p = prev?.st ? prev : { st: "NORMAL", since: null, cand: null, candN: 0, lastBar: null, bad: null, side: 0, hist: [] }; // prettier-ignore
  if (!read?.ok || read.stale || read.bar == null) return { next: p, change: null };
  if (p.lastBar != null && read.bar <= p.lastBar) return { next: p, change: null }; // mesma barra: não conta de novo
  const barsSinceBad = p.bad != null ? Math.round((read.bar - p.bad) / 300) : Infinity;
  const sideFlip = p.side && read.side && p.side !== read.side;
  const mem = { bad: !sideFlip && barsSinceBad <= cfg.memoryBars };
  const c = candidateState(read, mem);
  const next = { ...p, lastBar: read.bar, side: read.side, hist: p.hist ?? [] };
  if (sideFlip) next.bad = null;
  if (!c) return { next, change: null };
  if (c.st === p.st) {
    next.cand = null;
    next.candN = 0;
    if (BAD.has(c.st)) next.bad = read.bar;
    return { next, change: null };
  }
  next.candN = p.cand === c.st ? p.candN + 1 : 1;
  next.cand = c.st;
  if (next.candN < cfg.confirmBars) return { next, change: null };
  const change = { from: p.st, to: c.st, why: c.why, at: now, bar: read.bar };
  next.st = c.st;
  next.since = read.bar;
  next.cand = null;
  next.candN = 0;
  if (BAD.has(c.st)) next.bad = read.bar;
  next.hist = [...next.hist, { st: c.st, bar: read.bar, at: now }].slice(-cfg.hist);
  return { next, change };
}

export const isBad = (st) => BAD.has(st);

const SIDED = new Set(["DETERIORACAO", "EXAUSTAO", "CORRECAO", "REVERSAO", "RECUPERACAO", "RETOMADA"]); // prettier-ignore
/** Rótulo com o lado: "Possível reversão do movimento vendedor" (estados relativos ao lado dominante). */
export const stateLabel = (st, side) =>
  !STATES[st] ? "–" : SIDED.has(st) && side ? `${STATES[st].label} (movimento ${side > 0 ? "comprador" : "vendedor"})` : STATES[st].label; // prettier-ignore
