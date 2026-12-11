// Decisão única da aba IFR (11/12/2026, research do IFR + pedido do usuário: "a nota e o O que fazer têm de dizer a
// mesma coisa; confio neles, não quero cruzar coluna por coluna"). Puro (sem DOM).
// Junta TUDO que o motor mede numa indicação só, na janela de MINUTOS A HORAS (day trade):
//  1. Faixa do IFR (Cardwell/Brown): em alta o IFR 15 min oscila 40–80 e o recuo a 40–55 é a compra; em baixa
//     oscila 20–60 e o repique a 55–68 é a hora de proteger. Ler 70/30 fixo contra a tendência é o erro clássico.
//  2. Divergência só ALERTA (não há estudo revisado por pares que a valide): entra na nota com peso pequeno e nunca
//     vira compra sozinha.
//  3. Sem venda a descoberto (BTG não deixa; vender por sobrecompra perdeu nos testes): sinal de proteger só vale
//     para quem TEM o ativo; para quem não tem vira "Não comprar".
//  4. Nota e O que fazer coerentes: compra só com nota ≥ 55; nota baixa rebaixa a compra para aguardar.
//  5. Pêndulo do mercado = dado SECUNDÁRIO: peso pequeno na nota e aviso no balão, nunca troca a ação sozinho.
// Modo sombra: regras pela teoria, sem estudo próprio aprovado (os estudos do IFR intradiário reprovaram).
import { entryScore, RANK_LABEL } from "./ifr-rank.js";

export const DECIDE_CFG = Object.freeze({
  win: 32, // barras de 15 min para ler a faixa (~8 h de pregão)
  upLo: 38, // faixa de alta: o IFR 15 min não perdeu ~40 …
  upHi: 62, // … e já passou de ~60
  dnHi: 62, // faixa de baixa: o IFR 15 min não passou de ~60 …
  dnLo: 38, // … e já foi abaixo de ~40
  pbLo: 40, // recuo na alta: IFR 5 min de volta entre 40 …
  pbHi: 55, // … e 55, virando para cima
  rlLo: 55, // repique na baixa: IFR 5 min entre 55 …
  rlHi: 68, // … e 68, virando para baixo
  minBuy: 55, // nota mínima para mostrar compra
  strong: 70, // nota que sustenta compra mesmo na faixa de baixa
  mktWarn: -40, // pêndulo ≤ −40 = mercado na defesa (só aviso)
});

const lastOk = (r, n) => (r ?? []).filter((x) => Number.isFinite(x)).slice(-n);

/** Faixa de um tempo gráfico pelas últimas `win` leituras fechadas do IFR. */
function bandOf(frame, cfg) {
  const r = lastOk(frame?.closed?.r, cfg.win);
  if (!frame?.ok || r.length < Math.min(16, cfg.win)) return null;
  const lo = Math.min(...r);
  const hi = Math.max(...r);
  const key = lo >= cfg.upLo && hi >= cfg.upHi ? "up" : hi <= cfg.dnHi && lo <= cfg.dnLo ? "down" : lo >= cfg.upLo && hi <= cfg.dnHi ? "flat" : "trans"; // prettier-ignore
  return { key, lo, hi };
}

export const BAND_LABEL = { up: "Faixa de alta", down: "Faixa de baixa", flat: "Lateral", trans: "Transição" }; // prettier-ignore

/**
 * Faixa do IFR (Cardwell/Brown) pelos frames do motor (rsiFramesOf): 15 min decide; o 60 min, quando aquecido,
 * só confirma (discordando = Transição). Também marca o recuo na alta (`pull`) e o repique na baixa (`rally`)
 * pelo IFR 5 min (última barra fechada contra a anterior). null sem barras suficientes.
 */
export function rsiBand(frames, cfg = DECIDE_CFG) {
  const b15 = bandOf(frames?.m15, cfg);
  if (!b15) return null;
  const f60 = frames?.m60;
  const b60 = f60?.ok && !f60.warming ? bandOf(f60, { ...cfg, win: Math.min(cfg.win, 24) }) : null;
  let key = b15.key;
  if (b60 && ((key === "up" && b60.key === "down") || (key === "down" && b60.key === "up"))) key = "trans"; // prettier-ignore
  const r5 = lastOk(frames?.m5?.closed?.r, 2);
  const [p, v] = r5.length === 2 ? r5 : [null, null];
  const pull = key === "up" && v >= cfg.pbLo && v <= cfg.pbHi && v > p;
  const rally = key === "down" && v >= cfg.rlLo && v <= cfg.rlHi && v < p;
  return { key, lo: Math.round(b15.lo), hi: Math.round(b15.hi), m60: b60?.key ?? null, r5: v, pull, rally, label: BAND_LABEL[key] }; // prettier-ignore
}

const T = (label, tone, tip, extra = {}) => ({ label, tone, tip, ...extra });
const lab = (a) => a.map((x) => RANK_LABEL[x]).join(", ");

/**
 * Decisão final. `row` = { read, sm, entry, div, live, tr, band, mkt (nota do pêndulo −100..+100 ou null),
 * held (tem o ativo) } e `base` = indicação do motor de estados (screenTodo). Devolve { todo, rank }.
 */
export function decide(row, base, cfg = DECIDE_CFG) {
  const rank = row.read?.ok ? entryScore(row) : { score: null, pros: [], cons: [] };
  let todo = base;
  if (!row.read?.ok || row.read.stale) return { todo, rank };
  const k = rank.score;
  const band = row.band;
  const falling = !!row.live?.falling;
  const late = !!row.live?.late;
  const why = [];
  // 3. sem venda a descoberto: proteger é só para quem tem
  if (todo.tone === "sell" && row.held === false)
    todo = T("Não comprar", "wait", `${todo.tip} (Você não tem o ativo: não há o que proteger; só não compre.)`); // prettier-ignore
  // 1. faixa: recuo na alta é a compra da teoria; repique na baixa é a hora de proteger quem tem
  if (band?.pull && todo.tone !== "sell" && !falling && !late && (row.read.side ?? 0) >= 0 && k >= cfg.minBuy)
    todo = T("Comprar: recuo na alta", "buy", `IFR 15 min em faixa de alta (${band.lo}–${band.hi}) e o IFR 5 min voltou a ${Math.round(band.r5)} virando para cima: é o recuo que costuma ser comprado dentro da alta. Stop abaixo do fundo do recuo.`); // prettier-ignore
  else if (band?.rally && row.held && todo.tone !== "sell")
    todo = T("Proteger: repique na baixa", "sell", `IFR 15 min em faixa de baixa (${band.lo}–${band.hi}) e o IFR 5 min subiu a ${Math.round(band.r5)} e virou para baixo: repique dentro da queda. Suba o stop ou reduza.`); // prettier-ignore
  // faixa de baixa segura compra que não seja forte
  if (todo.tone === "buy" && band?.key === "down" && k < cfg.strong)
    todo = T("Aguardar: faixa de baixa", "wait", `O motor via "${todo.label}", mas o IFR 15 min está em faixa de baixa (${band.lo}–${band.hi}): repiques costumam falhar perto de 55–65. Espere o IFR 15 min passar de ~65.`, { blocked: todo.label }); // prettier-ignore
  // tendência curta (única leitura com vantagem nos nossos estudos): não comprar contra ela
  if (todo.tone === "buy" && row.tr?.key === "down")
    todo = T("Aguardar: tendência curta de baixa", "wait", `O motor via "${todo.label}", mas a tendência das últimas 3 h é de baixa: comprar contra ela perdeu nos estudos. Espere a tendência curta sair de ▼.`, { blocked: todo.label }); // prettier-ignore
  else if (todo.tone !== "buy" && row.tr?.key === "up" && todo.tone !== "sell")
    why.push(
      "Tendência curta ▲, mas as outras leituras ainda não confirmam a compra: espere alinhar.",
    );
  // 4. coerência com a nota
  if (todo.tone === "buy" && Number.isFinite(k) && k < cfg.minBuy)
    todo = T("Aguardar: sinais mistos", "wait", `O motor via "${todo.label}", mas a nota de entrada está em ${k} (compra só a partir de ${cfg.minBuy}). Trava: ${lab(rank.cons) || "várias leituras fracas"}.`, { blocked: todo.label }); // prettier-ignore
  // 5. pêndulo (secundário): só avisa
  if (todo.tone === "buy" && Number.isFinite(row.mkt) && row.mkt <= cfg.mktWarn)
    why.push(`Mercado na defesa (pêndulo ${Math.round(row.mkt)}): entre menor.`);
  if (row.div && !row.div.forming && row.div.dir)
    why.push(`Divergência ${row.div.dir > 0 ? "altista" : "baixista"} (${row.div.what}): é só alerta, já está na nota.`); // prettier-ignore
  if (row.warm60) why.push("IFR 60 min ainda aquecendo (pouco histórico): pesa menos.");
  if (why.length) todo = { ...todo, tip: `${todo.tip} ${why.join(" ")}` };
  return { todo, rank };
}
