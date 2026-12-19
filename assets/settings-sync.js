// Edições do usuário na nuvem (tabela pendulo_settings): preferências, aparência, ordem das abas e dos quadros,
// filtros de tabela, linhas nos gráficos, avisos dispensados e preços manuais. Cada aparelho grava no
// localStorage como antes; aqui cada gravação ganha um carimbo de hora por chave e sobe para a nuvem. Na
// sincronia, chave a chave, a edição mais nova vence (dois aparelhos editando coisas diferentes não se apagam).
// Carteira, diário e 👍 trades têm tabela própria. Fica só no aparelho: aba aberta, zoom e marcas de "visto".

/** Guardadas inteiras. */
export const WHOLE = [
  "pendulo.tables",
  "pendulo.userLines",
  "pendulo.dismissed",
  "pendulo.manual",
  "dashLayout",
  "localLayout",
  "homeLayout",
  "railHidden",
  // Long & Short (docs/long-short/MAPEAMENTO.md): parâmetros alterados, plano do dia, pares e cadastro de ativos
  "pendulo.ls.params",
  "pendulo.ls.plan",
  "pendulo.ls.pairs",
  "pendulo.ls.assets",
  // Carteira › IBKR: degraus da escada de pré-ordens por ativo
  "pendulo.ibkrLadder",
];
/** Objetos sincronizados campo a campo, com os campos que ficam só no aparelho. */
export const FIELDS = {
  "pendulo.prefs": new Set(["tab", "groupLast", "setTab", "prefsV", "pendFloat", "pendFloatPos"]),
  "pendulo.ui": new Set(["zoom"]),
  // P&L do dia (assets/pnl.js): cfg + um campo por pregão, mesclados um a um (dois aparelhos não se apagam)
  "pendulo.pnl": new Set(),
  // Curva do P&L em US$ (assets/pnl-curve.js): âncora "a" + um campo por dia de NY
  "pendulo.pnlCurve": new Set(),
  // Carteira › Alocação (assets/alloc-view.js): cfg, topo do patrimônio, regime e um campo por ativo ("a.SYM")
  "pendulo.alloc": new Set(["told"]),
};
export const STAMPS_KEY = "pendulo.cloudStamps";
const SEP = "|";

export const tracked = (k) => WHOLE.includes(k) || k in FIELDS;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const parse = (raw) => {
  try {
    return raw == null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
};

/** Gravação local em `key` (texto antigo → novo): carimba as chaves do pacote que mudaram. */
export function stampChanges(key, oldRaw, newRaw, stamps, now = Date.now()) {
  if (WHOLE.includes(key)) {
    if (!same(parse(oldRaw), parse(newRaw))) stamps[key] = now;
  } else if (FIELDS[key]) {
    const a = parse(oldRaw) ?? {};
    const b = parse(newRaw) ?? {};
    for (const f of new Set([...Object.keys(a), ...Object.keys(b)]))
      if (!FIELDS[key].has(f) && !same(a[f], b[f])) stamps[`${key}${SEP}${f}`] = now;
  }
  return stamps;
}

/** Pacote local { chave: { v, at } } a partir do armazenamento (get: chave → texto) e dos carimbos. */
export function localBundle(get, stamps = {}) {
  const out = {};
  for (const k of WHOLE) {
    const raw = get(k);
    if (raw != null || stamps[k]) out[k] = { v: parse(raw), at: stamps[k] ?? 0 };
  }
  for (const [k, skip] of Object.entries(FIELDS)) {
    const o = parse(get(k)) ?? {};
    for (const f of Object.keys(o))
      if (!skip.has(f)) out[`${k}${SEP}${f}`] = { v: o[f], at: stamps[`${k}${SEP}${f}`] ?? 0 };
    // campo apagado aqui depois de carimbado: vai como null
    for (const s of Object.keys(stamps))
      if (s.startsWith(`${k}${SEP}`) && !(s in out)) out[s] = { v: null, at: stamps[s] };
  }
  return out;
}

/**
 * Mescla local × nuvem chave a chave: a mais nova vence; empate fica com a nuvem (aparelho novo adota as
 * edições já salvas). Devolve o pacote final, as chaves a aplicar aqui e se a nuvem precisa ser regravada.
 */
export function mergeBundles(local = {}, remote = {}) {
  const merged = {};
  const pull = [];
  let push = false;
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[k];
    const r = remote[k];
    if (r && (!l || r.at >= l.at)) {
      merged[k] = r;
      if (!l || !same(l.v, r.v)) pull.push(k);
    } else {
      merged[k] = l;
      push = true;
    }
  }
  return { merged, pull, push };
}

/**
 * Aplica no armazenamento as chaves vindas da nuvem. get/set/del: texto por chave. Devolve as chaves de
 * armazenamento alteradas (ex.: "pendulo.prefs", "dashLayout").
 */
export function applyRemote(keys, remote, { get, set, del }) {
  const touched = new Set();
  const objs = {};
  for (const k of keys) {
    const { v } = remote[k];
    const i = k.indexOf(SEP);
    if (i < 0) {
      if (v == null) del(k);
      else set(k, JSON.stringify(v));
      touched.add(k);
      continue;
    }
    const sk = k.slice(0, i);
    const f = k.slice(i + 1);
    objs[sk] ??= parse(get(sk)) ?? {};
    if (v == null) delete objs[sk][f];
    else objs[sk][f] = v;
  }
  for (const [sk, o] of Object.entries(objs)) {
    set(sk, JSON.stringify(o));
    touched.add(sk);
  }
  return [...touched];
}

/** Chaves do aparelho: cursor da sincronia incremental ({ uid, cur }) e chaves editadas ainda não gravadas. */
export const CURSOR_KEY = "pendulo.cloudCursor";
export const DIRTY_KEY = "pendulo.cloudDirty";
/**
 * Folga do cursor (ms). Zero: o servidor carimba o "s" depois de travar a linha (supabase/settings-delta.sql),
 * então o "s" cresce na ordem das gravações e nenhuma gravação confirmada fica abaixo do cursor. Folga > 0 faria
 * a última entrada gravada (ex.: curva do P&L de hoje) ser baixada de novo em toda sincronia.
 */
export const CURSOR_SLACK = 0;

/** Chaves do pacote que `stampChanges` carimbou agora (antes × depois dos carimbos). */
export function stampedKeys(before, after) {
  return Object.keys(after).filter((k) => after[k] !== before[k]);
}

/**
 * Sincronia incremental (19/12/2026): `remote` = só o que mudou na nuvem depois do cursor (tudo, se full).
 * Puxa o que chegou mais novo; grava só o que mudou aqui (dirty) e ganha da nuvem, e, na leitura completa,
 * também o que a nuvem não tem (1ª sincronia deste aparelho, como o caminho antigo fazia).
 * Devolve { merged, pull, put } (put = { chave: { v, at } }).
 */
export function planSync(local = {}, remote = {}, { full = false, dirty = [] } = {}) {
  const dirt = new Set(dirty);
  const keys = full
    ? new Set([...Object.keys(local), ...Object.keys(remote)])
    : new Set([...Object.keys(remote), ...dirt]);
  const loc = {};
  for (const k of keys) if (local[k]) loc[k] = local[k];
  const { merged, pull } = mergeBundles(loc, remote);
  const put = {};
  for (const k of keys) {
    const l = loc[k];
    const r = remote[k];
    if (!l) continue;
    if (r ? l.at > r.at : full || dirt.has(k)) put[k] = { v: l.v ?? null, at: l.at };
  }
  return { merged, pull, put };
}
