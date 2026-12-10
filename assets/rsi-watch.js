// IFR inteligente: quais ativos são acompanhados (puro). Config em prefs.rsiWatch = { notify, off, extra }:
// carteira entra LIGADA por padrão; o que o usuário desligar fica em `off` (não religa sozinho); `extra` = tickers
// adicionados à mão (ligados até serem desligados). Nada vem da Watchlist/screening.
const up = (s) =>
  String(s ?? "")
    .trim()
    .toUpperCase();

export const rsiWatchCfg = (c) => ({
  notify: c?.notify !== false,
  off: [...new Set((c?.off ?? []).map(up).filter(Boolean))],
  extra: [...new Set((c?.extra ?? []).map(up).filter(Boolean))],
});

/** Lista mostrada no controle: carteira + extras, cada um com `on` e `port`. */
export function rsiWatchList(portSyms, cfg) {
  const c = rsiWatchCfg(cfg);
  const port = [...new Set(portSyms.map(up).filter(Boolean))];
  const all = [...port, ...c.extra.filter((s) => !port.includes(s))];
  return all.map((sym) => ({ sym, port: port.includes(sym), on: !c.off.includes(sym) }));
}

/** Ativos efetivamente acompanhados (cálculo e avisos). */
export const rsiActiveSyms = (portSyms, cfg) =>
  rsiWatchList(portSyms, cfg)
    .filter((x) => x.on)
    .map((x) => x.sym);

/** Aviso só sai com a chave geral ligada e para ativo ligado. */
export const rsiMayNotify = (sym, portSyms, cfg) =>
  rsiWatchCfg(cfg).notify && rsiActiveSyms(portSyms, cfg).includes(up(sym));

/** Ações do controle → nova config. */
export function rsiWatchApply(cfg, act, sym, portSyms = []) {
  const c = rsiWatchCfg(cfg);
  const s = up(sym);
  const port = portSyms.map(up);
  if (act === "toggle" && s)
    c.off = c.off.includes(s) ? c.off.filter((x) => x !== s) : [...c.off, s];
  else if (act === "add" && /^[A-Z0-9.\-^=]{1,12}$/.test(s)) {
    if (!port.includes(s) && !c.extra.includes(s)) c.extra.push(s);
    c.off = c.off.filter((x) => x !== s);
  } else if (act === "remove" && s) {
    c.extra = c.extra.filter((x) => x !== s);
    c.off = c.off.filter((x) => x !== s);
  } else if (act === "only-port") c.off = [...c.extra];
  else if (act === "all-off") c.off = [...new Set([...port, ...c.extra])];
  else if (act === "notify") c.notify = !c.notify;
  return c;
}

// ── Avisos por lista da Watchlist (10/12/2026, pedido do usuário) ───────────────────────────────────────────────
// prefs.rsiLists = { [idDaLista]: ["entry", "reversal", …] }: tipos de aviso do IFR que cada lista pode disparar
// (vazio/ausente = a lista não avisa). Um ativo em várias listas avisa a união dos tipos. Os ativos "acompanhados"
// (carteira/extras) seguem avisando TODOS os tipos, como antes. A chave geral `notify` silencia tudo.
export const RSI_GROUPS = Object.freeze([
  { id: "entry", label: "Ponto de entrada ✅", evs: ["entry"] },
  {
    id: "reversal",
    label: "Reversão (divergência, failure swing)",
    evs: ["reversal", "divBull", "divBear", "fs"],
  },
  { id: "zone", label: "Sobrecompra / sobrevenda", evs: ["ob", "os", "ext"] },
  { id: "momentum", label: "Momentum (normalização, retomada, regime)", evs: ["norm", "deter", "accelLoss", "recovery", "resume", "divHidden", "regime", "conflict"] }, // prettier-ignore
  { id: "risk", label: "Risco de correção", evs: ["exh", "corr", "correcting"] },
]);
const GROUP_IDS = RSI_GROUPS.map((g) => g.id);

/** Grupo de um evento do IFR (null = evento sem grupo, ex.: encerramento). */
export const groupOfEv = (ev) => RSI_GROUPS.find((g) => g.evs.includes(ev))?.id ?? null;

/** Tipos escolhidos de uma lista (só ids válidos, sem repetição). */
export const listGroups = (rsiLists, listId) => [
  ...new Set((rsiLists?.[listId] ?? []).filter((g) => GROUP_IDS.includes(g))),
];

/** ativo → conjunto de tipos, juntando todas as listas que avisam. */
export function listSymMap(lists, rsiLists) {
  const m = new Map();
  for (const l of lists ?? []) {
    const gs = listGroups(rsiLists, l.id);
    if (!gs.length) continue;
    for (const s of l.syms ?? []) {
      const k = up(s);
      if (!k) continue;
      const cur = m.get(k) ?? new Set();
      for (const g of gs) cur.add(g);
      m.set(k, cur);
    }
  }
  return m;
}

/** Aviso de lista: chave geral ligada e o tipo do evento escolhido em alguma lista do ativo. */
export const rsiListMayNotify = (sym, ev, map, notify = true) => {
  const g = groupOfEv(ev);
  return notify !== false && !!g && !!map?.get(up(sym))?.has(g);
};

/** Liga/desliga um tipo numa lista → novo objeto de prefs.rsiLists. */
export function rsiListApply(rsiLists, listId, group, on) {
  if (!GROUP_IDS.includes(group)) return { ...(rsiLists ?? {}) };
  const cur = new Set(listGroups(rsiLists, listId));
  if (on) cur.add(group);
  else cur.delete(group);
  const out = { ...(rsiLists ?? {}) };
  if (cur.size) out[listId] = GROUP_IDS.filter((g) => cur.has(g));
  else delete out[listId];
  return out;
}
