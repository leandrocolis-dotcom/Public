// Trilha dos negócios da sessão noturna (20:00–4:00 de NY) de ações e ETFs (15/12/2026, pedido do usuário: o
// gráfico pulava do pós das 20h para o preço da madrugada). Nenhuma fonte grátis dá barras da noite (Yahoo e Webull
// conferidos); o app já busca o preço noturno a cada minuto (api/quotes?night=) e aqui guarda cada leitura NOVA,
// no aparelho, para o gráfico passar por elas. Só existe o que foi visto com o app aberto.

const KEY = "pendulo.nightTrail";
const KEEP_S = 14 * 3600; // a noite inteira mais folga
const MAX = 720; // por ativo (1 por minuto por 12 h)

/** Acrescenta (t, p) à trilha se o preço mudou ou passou ≥ 5 min; descarta o que tem mais de 14 h. Pura. */
export function addPrint(trail, sym, t, p, now = t) {
  if (!(p > 0) || !(t > 0)) return trail;
  const out = {};
  for (const [s, pts] of Object.entries(trail ?? {})) {
    const keep = pts.filter((x) => now - x[0] <= KEEP_S);
    if (keep.length) out[s] = keep;
  }
  const pts = out[sym] ?? [];
  const last = pts.at(-1);
  if (last && t <= last[0]) return out;
  if (last && last[1] === p && t - last[0] < 300) return out;
  out[sym] = [...pts, [Math.floor(t), p]].slice(-MAX);
  return out;
}

let mem = null;
function load() {
  if (mem) return mem;
  try {
    mem = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    mem = {}; // sem localStorage (teste, aba privada): só memória
  }
  return mem;
}

/** Grava as leituras da noite { SYM: { xp } } feitas em `atMs`. */
export function noteNight(q, atMs) {
  if (!q || !(atMs > 0)) return;
  let tr = load();
  const t = Math.floor(atMs / 1000);
  for (const [s, v] of Object.entries(q))
    if (v?.xp > 0) tr = addPrint(tr, s, t, v.xp, Date.now() / 1000);
  mem = tr;
  try {
    localStorage.setItem(KEY, JSON.stringify(tr));
  } catch {
    // cota cheia: fica só na memória
  }
}

/** Pontos [t, p] da noite de um ativo (mais antigos primeiro). */
export const nightTrail = (sym) => load()[sym] ?? [];
