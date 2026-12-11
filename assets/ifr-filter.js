// Filtros da tabela "IFR inteligente" (aba IFR, 10/12/2026, pedido do usuário). Puro (sem DOM).
// Cada filtro corresponde a UMA coluna visível: O que fazer (tom da pílula), Entrada (✅), Divergência e Estado.
// prefs.ifrF = { q, tones: [], list, entry, div: [], st: [] }; formato antigo { q, tone } segue valendo.

export const TONE_KEYS = ["buy", "sell", "wait", "hold"];

/** Preferência normalizada (campos novos opcionais; lista "track" = ativos acompanhados). */
export function normIfrF(f) {
  const x = f && typeof f === "object" ? f : {};
  const arr = (a) => (Array.isArray(a) ? a.filter((v) => typeof v === "string") : []);
  return {
    q: typeof x.q === "string" ? x.q : "",
    // O que fazer com várias escolhas (11/12/2026); o antigo `tone` (uma só) vira a lista
    tones: arr(x.tones).length
      ? arr(x.tones).filter((t) => TONE_KEYS.includes(t))
      : TONE_KEYS.includes(x.tone)
        ? [x.tone]
        : [],
    list: typeof x.list === "string" && x.list ? x.list : "track",
    entry: !!x.entry,
    div: arr(x.div),
    st: arr(x.st),
    tr: arr(x.tr), // tendência curta (11/12/2026)
  };
}

/** Classe da divergência mostrada na coluna: hot (▲▲ forte/✓✓), up (▲), down (▼) ou none (sem / em formação). */
export function divKey(d) {
  if (!d || d.forming || !d.dir) return "none";
  return d.dir > 0 ? (d.hot ? "hot" : "up") : "down";
}
export const DIV_OPTS = [
  ["hot", "▲▲ Forte"],
  ["up", "▲ Altista"],
  ["down", "▼ Baixista"],
];

export const matchQ = (sym, q) => !q || sym.includes(String(q).trim().toUpperCase());

/** A linha passa nos filtros? `skip` ignora um deles (para contar quantos ficariam em cada opção). */
export function ifrPass(r, f, skip = null) {
  if (!matchQ(r.sym, f.q)) return false;
  if (skip !== "tone" && f.tones.length && !f.tones.includes(r.todo?.tone)) return false;
  if (skip !== "entry" && f.entry && !r.entry) return false;
  if (skip !== "div" && f.div.length && !f.div.includes(divKey(r.div))) return false;
  if (skip !== "st" && f.st.length && !f.st.includes(r.sm?.st)) return false;
  if (skip !== "tr" && f.tr?.length && !f.tr.includes(r.tr?.key ?? "wait")) return false;
  return true;
}

/** Liga/desliga um valor de um filtro de várias escolhas (tones, div, st). */
export function toggleIn(f, key, val) {
  const cur = new Set(f[key]);
  if (cur.has(val)) cur.delete(val);
  else cur.add(val);
  return { ...f, [key]: [...cur] };
}

/** Quantos filtros além da lista e da busca estão ligados. */
export const ifrActive = (f) =>
  f.tones.length + (f.entry ? 1 : 0) + f.div.length + f.st.length + (f.tr?.length ?? 0);
