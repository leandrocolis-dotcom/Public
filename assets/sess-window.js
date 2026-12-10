// Janelas de sessão do gráfico de 1 dia (10/12/2026, pedido do usuário): rentabilidade só do pré, só do pregão,
// só do pós e das combinações contínuas (pré + pregão, pregão + pós), com o recorte do gráfico no trecho. Puro.
// Seleção permitida: um só, ["pre","reg"] ou ["reg","post"]; pré + pós (falta o meio) e os três juntos não.

const ORDER = ["pre", "reg", "post"];
const norm = (k) => (k === "night" ? "post" : k);
const OK = new Set(["pre", "reg", "post", "pre,reg", "reg,post"]);

/** Próxima seleção ao tocar em k (multi-seleção só nas combinações contínuas; senão fica só k). */
export function nextSessSel(sel, k) {
  const cur = sel ?? [];
  if (cur.includes(k)) return cur.filter((x) => x !== k);
  const next = ORDER.filter((x) => x === k || cur.includes(x));
  return OK.has(next.join(",")) ? next : [k];
}

/** Trechos contínuos [{ k, lo, hi }] da série de sessões (noite conta como pós). */
export function sessRuns(sess) {
  const out = [];
  (sess ?? []).forEach((s, i) => {
    const k = norm(s);
    if (out.at(-1)?.k === k) out.at(-1).hi = i;
    else out.push({ k, lo: i, hi: i });
  });
  return out;
}

/** Trechos de HOJE: tira o pós da véspera que abre o 1D (pós seguido de pré/pregão). */
function todayRuns(sess) {
  const r = sessRuns(sess);
  return r[0]?.k === "post" && r.length > 1 ? r.slice(1) : r;
}

/** Recorte { min, max } da seleção: o trecho mais recente das sessões escolhidas, contínuo. */
export function sessSpan(sess, sel) {
  if (!sel?.length) return null;
  const r = sessRuns(sess);
  let j = r.length - 1;
  while (j >= 0 && !sel.includes(r[j].k)) j--;
  if (j < 0) return null;
  let lo = j;
  while (lo > 0 && sel.includes(r[lo - 1].k) && ORDER.indexOf(r[lo - 1].k) < ORDER.indexOf(r[lo].k)) lo--; // prettier-ignore
  return { min: r[lo].lo, max: r[j].hi };
}

/**
 * Rentabilidade de hoje por sessão. ref = último fechamento regular antes de hoje.
 * pre = último do pré ÷ ref; reg = último do pregão ÷ ref (o dia no pregão); post = último do pós ÷ fechamento
 * do pregão de hoje; "reg,post" = último do pós ÷ ref; "pre,reg" = reg. null se a sessão ainda não teve preço.
 */
export function sessReturns(close, sess, ref) {
  const r = todayRuns(sess);
  const last = (k) => {
    const x = r.findLast((y) => y.k === k);
    return x ? close[x.hi] : null;
  };
  const ret = (a, b) => (a > 0 && b > 0 ? a / b - 1 : null);
  const pre = last("pre");
  const reg = last("reg");
  const post = last("post");
  return {
    pre: ret(pre, ref),
    reg: ret(reg, ref),
    post: ret(post, reg),
    "pre,reg": ret(reg ?? pre, ref),
    "reg,post": ret(post ?? reg, ref),
  };
}

/** Rentabilidade da seleção (chave = sessões unidas por vírgula); seleção vazia = null. */
export const selReturn = (rets, sel) => (sel?.length ? (rets[sel.join(",")] ?? null) : null);
