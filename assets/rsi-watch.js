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
