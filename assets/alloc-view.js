// Carteira › Alocação: a estratégia única de controle da carteira do exterior (BTG). Motor puro em
// assets/alloc-engine.js (exposição-alvo, 3 estágios de redução, stop de catástrofe GTC, conciliação pelas fotos).
// O app NÃO envia ordens: mostra o que digitar no BTG, em que ordem, e confere depois pela foto.
// Estado em localStorage "pendulo.alloc" (cfg, peakEq, regime, ign, "a.SYM"), sincronizado campo a campo.
import {
  ALLOC_DEFAULTS,
  advance,
  commandWindow,
  freshAsset,
  momentOf,
  params,
  reconcile,
  resolveExternal,
  runAlloc,
  stopScenarios,
  userAction,
} from "./alloc-engine.js";
import { barsKey, useBars } from "./bars-hub.js";
import { liveQuote } from "./quote-hub.js";
import { withManual } from "./btg.js";
import { leverOf } from "./exposure.js";
import { esc, num, plainNum } from "./format.js";
import { it, nameTip } from "./info-tips.js";
import { parseHistCsv } from "./hist-csv.js";
import { bookStatus } from "./alloc-ladder.js";
import { fin } from "./num-util.js";
import { nyClock, usSession } from "./sessions.js";
import { osNotify } from "./signal-center.js";
import { hooks, state } from "./state.js";
import { rsiSectionHtml } from "./rsi-view.js";

export const ALLOC_KEY = "pendulo.alloc";
const DISCLAIMER = "Material educacional; não constitui recomendação de investimento.";

// ───────── textos dos balões: o que é · como ler · o que fazer ─────────
export const TIP = {
  exp: "Exposição (beta da carteira): quanto a carteira anda quando o S&P 500 anda 1%. Soma de peso × beta de cada ETF (beta medido no histórico do próprio ETF contra o SPY, então já inclui a alavancagem). Como ler: 2,0 = a carteira tende a andar 2% para cada 1% do S&P. O que fazer: nada, se estiver dentro da faixa do alvo; acima dela o app manda cortar só até a borda.",
  alvo: "Alvo de exposição: o máximo que a carteira deveria ter agora = exposição máxima × fator do regime × fator da queda × fator da volatilidade. Como ler: cai sozinho quando o mercado piora (Nasdaq abaixo da média de 200 dias, carteira caindo do topo ou volatilidade alta). O que fazer: nada; ele só define a faixa.",
  banda:
    "Faixa sem operar (banda): tolerância em volta do alvo para não operar por qualquer variação. Como ler: só há corte se a exposição passar de alvo + banda, e o corte vai até a borda, não até o alvo. O que fazer: aumentar a banda = menos operações; diminuir = mais ajuste fino e mais custo.",
  dd: "Queda desde o topo (drawdown): quanto o patrimônio do exterior está abaixo do maior valor já visto pelo app. Como ler: 0% = no topo. 10%/20%/30% reduzem o alvo de exposição em degraus. O que fazer: nada; acima do limite crítico o app trata como emergência.",
  regime:
    "Regime (Nasdaq 100 × média de 200 dias): a referência de tendência de longo prazo. Acima e com a média subindo = fator 1; só um dos dois = 0,5; nenhum = 0,25. Tem folga de 1% para não ficar trocando. Como ler: abaixo da média, o alvo de exposição cai pela metade ou mais. O que fazer: nada direto; ele muda o alvo.",
  vol: "Volatilidade da carteira (σ anual): o quanto a carteira oscila, medido nos últimos 60 pregões com as correlações entre os ativos. Como ler: 80% ao ano = movimentos diários típicos de ~5%. Acima da meta, o alvo de exposição cai na proporção. O que fazer: nada; quando é a vol que limita, os cortes começam pelo ativo que mais contribui para o risco.",
  riscoStops:
    "Risco se todos os stops dispararem: soma do que você perderia (em relação ao preço de agora) se cada stop de catástrofe executar exatamente no preço, já com a corretagem. Como ler: é um piso, não um teto: em gap de abertura a execução sai pior. O que fazer: se o número assusta, reduza a posição; afastar o stop não diminui esse risco.",
  stage:
    "Estágios de redução: S1 = primeiro aviso (vende 20% da posição de referência), S2 = tendência quebrada (até 50% acumulado), S3 = tese invalidada (zera). As metas são ACUMULADAS: se S1 já vendeu 20%, o S2 vende só mais 30%. Como ler: ●○○ = S1 atingido. O que fazer: seguir o cartão de ação quando ele aparecer.",
  s1: "Nível S1: máxima desde o início do monitoramento − 2,5 ATR. Dispara quando o FECHAMENTO do dia fica abaixo dele E as 2 últimas barras de 60 min fecharam abaixo da média de 20 barras. Como ler: distância em % do preço atual até o nível. O que fazer: nada até o cartão aparecer.",
  s2: "Gatilho S2: fechamento abaixo da média de 50 dias, ou 2 barras de 60 min fechando abaixo do último fundo confirmado. Como ler: distância em % até a média de 50 dias. O que fazer: nada até o cartão aparecer.",
  s3: "Nível S3: máxima − 4 ATR, ou o índice de referência do ETF do lado errado da média de 200 dias. Ao fechar abaixo, zera a posição. Como ler: distância em % até o nível. O que fazer: se o preço ficar abaixo de S3 por 15 min no pregão, o app trata como emergência.",
  cat: "Stop de catástrofe: ordem STOP GTC (vale até cancelar) que fica no livro do BTG 24 h, inclusive de madrugada, em máxima − 5 ATR, abaixo de S3. Só para o desastre (dormir tranquilo), não para o dia a dia. Só sobe; o app pede ajuste quando ele sobe ≥ 0,5 ATR (cada ajuste = cancelar + digitar de novo). O que fazer: manter sempre um stop com a quantidade INTEIRA da posição.",
  atr: "ATR (amplitude média verdadeira, 20 dias): o tamanho típico do movimento diário do ativo, em US$. Como ler: os níveis ficam a X ATR da máxima, então se adaptam à volatilidade de cada ETF. O que fazer: nada.",
  beta: "Beta: quanto o ETF anda para cada 1% do S&P 500, medido no histórico dele (até 252 pregões). 'est.' = estimado pela alavancagem por falta de histórico. O que fazer: nada.",
  custo:
    "Custo estimado: corretagem do BTG (até US$ 1.000 = 2,50; até 2.000 = 5,00; acima = 7,50) + taxas SEC/FINRA da venda + meio spread. Como ler: é o que a ordem custa, não o lucro ou prejuízo. O que fazer: nada; ordens pequenas demais são acumuladas pelo próprio motor.",
  lote: "Lote mínimo: uma redução parcial só vale a pena se a corretagem + taxas ficarem ≤ 0,10% do valor da ordem. Menor que isso, o app espera para juntar com o próximo estágio, a não ser que o risco de esperar seja maior que a economia. Emergência e S3 ignoram essa regra.",
  pausa:
    "Pausa: depois de uma redução, o ativo fica 3 pregões sem nova redução de S1/S2 (evita vender no ruído). S3, emergência e stop não respeitam a pausa.",
  ref: "Posição de referência: a quantidade quando o monitoramento começou (ou quando você redefiniu). As metas de 20/50/100% são sobre ela, não sobre o que sobrou.",
  frac: "Fora do pregão regular (antes das 9:30 e depois das 16:00 de NY) o BTG só aceita quantidade inteira. A fração que sobrar só sai no pregão.",
  janela:
    "Janela do BTG: você só consegue enviar, cancelar ou digitar ordens das 6h às 20h de Brasília. Ordem stop GTC deixada no livro continua valendo à noite.",
  recompor:
    "Regra de volta (desligada por padrão: REPROVADA no estudo de 2 anos, ver docs/ESTUDO-ALOCACAO.md). O que é: depois de reduzir, recompra quando o ativo fecha acima da média de 50 dias, 2 barras de 60 min ficam acima da média de 20, o índice do ETF volta acima da MM200 e o regime está ≥ 0,5. Tamanho: o menor entre o que foi vendido, a folga de exposição, o caixa e um risco de até 4% do patrimônio até o stop novo. O que fazer: ligue só se quiser observar; no estudo ela gerou muitas idas e voltas.",
  emax: "Exposição máxima: o teto de beta da carteira com o mercado em regime bom. 3 = pode ter até o equivalente a 3x o S&P 500.",
  k: "Multiplicadores de ATR: a que distância da máxima ficam S1, S3 e o stop de catástrofe. Maior = menos vendas por ruído, mas perde mais até agir.",
  cmax: "Custo máximo do lote: a fração do valor da ordem que a corretagem + taxas pode consumir numa redução parcial (0,10% = 1 dólar a cada mil).",
  sigma:
    "Meta de volatilidade anual da carteira. Acima dela, o alvo de exposição cai na proporção (meta ÷ vol atual).",
  ddCrit:
    "Queda crítica: a partir dela todas as posições viram emergência (zerar), sem filtro de custo.",
  book: 'Escada de stops por posição: 3 degraus de venda stop (20%, 30% e 50% da posição) que seguem a máxima a 1,5, 2,5 e 3,5 ATR, e o hard stop (catástrofe, 5 ATR) para o que não estiver nos degraus. Um degrau só arma quando o disparo dele já garante lucro acima do preço médio + custos; até lá a quantidade dele fica no hard stop. Quando o preço faz máxima nova, a escada sobe junto (mesma distância relativa). Como ler: "✓ no lugar" = igual ao que você digitou; "Subir" = cancele o antigo e digite o novo (o BTG não altera ordem); "Digitar" = ainda não há. "Comprar mais" = compra limitada no recuo, só com tendência sã e folga. O que fazer: copie (⧉), digite no BTG e toque em Digitei.',
  loss: "Perda máxima do principal: quanto do que você pagou (quantidade × preço médio) aceita perder na posição, já com corretagem e taxas. O hard stop fica no mais alto entre este limite e a catástrofe (5 ATR). Como ler: 15% numa posição de US$ 6.000 = no máximo ~US$ 900 se o stop executar no preço. Em ETF alavancado, menos que ~1 ATR do preço sai por ruído: a sugestão por ativo é 1,5 ATR. O que fazer: ajuste para a carteira toda ou só para a posição (vazio = o da carteira).",
  limite:
    "O preço passou do limite de perda do principal. Duas saídas: zerar agora (realiza a perda e acaba o risco) ou stop de resgate (novo stop o mesmo % abaixo do preço de agora; o principal passa a ser o preço de hoje, então a perda total pode ficar maior que o limite original). O motor não escolhe por você.",
  ladGain:
    "Resultado garantido se aquela ordem executar no disparo, contra o seu PREÇO MÉDIO, já com corretagem e taxas do BTG (na linha Comprar mais: o valor da compra). Verde = lucro travado; vermelho = o hard stop ainda devolve abaixo do preço médio.",
  bookDist:
    "Quanto o preço precisa cair, a partir de agora, para o stop disparar. Como ler: −25% = só dispara numa queda de 25%. O que fazer: nada; o stop fica longe de propósito (catástrofe), e sobe sozinho quando o preço faz máxima nova.",
  bookLoss:
    "Resultado se o stop executar exatamente no disparo, contra o preço de agora, já com corretagem e taxas do BTG. Como ler: −US$ 1.200 = o quanto se devolve do valor atual. Em gap de abertura executa pior. O que fazer: se o número tira o seu sono, a posição está grande demais.",
  rc: "Contribuição ao risco: quanto da oscilação total da carteira vem deste ativo (somam 100%). Como ler: um ativo com 20% do patrimônio e 60% do risco é quem manda na carteira. O que fazer: quando a volatilidade é que limita o alvo, os cortes começam pelo maior número desta coluna.",
  verificar:
    "O preço passou do seu stop: a ordem pode ter executado (total ou parcial). Abra o BTG e veja a custódia ANTES de qualquer outra venda, porque vender o que já foi vendido é rejeitado.",
  semprotecao:
    "Você cancelou o stop e ainda não informou o novo. Enquanto isso, nada protege a posição se o preço desabar (inclusive de madrugada).",
  emergencia:
    "Emergência: preço abaixo do nível de catástrofe sem stop, preço abaixo de S3 por 15 min, ou queda crítica da carteira. Ignora lote mínimo, pausa e filtro de custo: zerar.",
  conciliacao:
    "Conciliação: o app não sabe se você executou. Ele compara a quantidade da próxima foto do BTG com a ordem recomendada (tolerância de 5%). Bateu = reconciliada; não bateu = alteração externa, e você decide como contar.",
};

// ───────── armazenamento ─────────
export function loadAlloc() {
  try {
    return JSON.parse(localStorage.getItem(ALLOC_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
function saveAlloc(s) {
  try {
    localStorage.setItem(ALLOC_KEY, JSON.stringify(s));
  } catch {
    /* sem armazenamento: segue só na tela */
  }
}

// ───────── dados: diário (data/hist), 60 min do pregão, patrimônio ─────────
const daily = (state.allocDaily ??= {});
function loadDaily(syms) {
  for (const s of syms) {
    if (!s || s in daily || /[\^=]/.test(s)) continue;
    daily[s] = null;
    fetch(`data/hist/${encodeURIComponent(s)}.csv`)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((t) => (daily[s] = parseHistCsv(t)))
      .catch(() => (daily[s] = []))
      .finally(() => hooks.render());
  }
}
/** Fechamentos de 60 min já FECHADOS (a barra em formação fica de fora). */
function hourCloses(syms, now) {
  const out = {};
  for (let k = 0; k < syms.length; k += 40) {
    const e = useBars(barsKey({ symbols: syms.slice(k, k + 40), win: "hour" }), { bg: true, onUpdate: () => hooks.render() }); // prettier-ignore
    for (const [s, b] of Object.entries(e?.data?.series ?? {})) {
      const t = b.t ?? [];
      const c = b.c ?? [];
      out[s] = c.filter((x, i) => x > 0 && (t[i] ?? 0) + 3600 <= now / 1000);
    }
  }
  return out;
}
const offshore = (s) => !/\.SA$|[\^=]/.test(s);
function cashNow() {
  const b = withManual(state.broker, state.portfolio?.holdings, state.portfolio?.manual);
  const c = b?.summary?.offshore?.cashUsd;
  return fin(c) ? c : 0;
}

/** Monta a entrada do motor e roda. Não grava nada. */
function compute(store, now = Date.now()) {
  const P = params(store.cfg?.params);
  const live = (state.valuation?.rows ?? []).filter((r) => offshore(r.sym) && r.qty > 0 && fin(r.price)); // prettier-ignore
  // regra de volta ligada: ativos já vendidos pelos estágios seguem vigiados (posição 0) para a recompra
  const held = new Set(live.map((r) => r.sym));
  const gone = P.recompose
    ? Object.keys(store)
        .filter((k) => k.startsWith("a.") && !held.has(k.slice(2)) && store[k]?.reduced > 0)
        .map((k) => k.slice(2))
    : [];
  loadDaily(gone);
  const exited = gone
    .map((sym) => {
      const price = liveQuote(sym)?.p ?? daily[sym]?.at(-1)?.c;
      return fin(price) ? { sym, name: null, qty: 0, price, value: 0 } : null;
    })
    .filter(Boolean);
  const rows = [...live, ...exited];
  if (!rows.length) return null;
  const meta = Object.fromEntries(rows.map((r) => [r.sym, leverOf(r.sym, r.name)]));
  const benches = [...new Set(rows.map((r) => meta[r.sym].under).filter(Boolean))];
  loadDaily([...rows.map((r) => r.sym), ...benches, P.regimeSym]);
  const h60 = hourCloses(
    rows.map((r) => r.sym),
    now,
  );
  const cash = cashNow();
  const equity = rows.reduce((a, r) => a + r.value, 0) + cash;
  const loading = rows.some((r) => daily[r.sym] == null);
  const positions = rows.map((r) => {
    const m = meta[r.sym];
    const under = m.under && m.under !== r.sym ? m.under : null;
    return {
      sym: r.sym,
      name: r.name,
      qty: r.qty,
      avg: r.avg,
      price: r.price,
      value: r.value,
      daily: daily[r.sym] ?? [],
      h60: h60[r.sym] ?? [],
      bench:
        under && daily[under]?.length ? { sym: under, closes: daily[under].map((x) => x.c) } : null,
      inverse: m.type === -1,
      st:
        store[`a.${r.sym}`] ?? freshAsset(r.qty, r.price, now, daily[r.sym]?.at(-1)?.date ?? null),
    };
  });
  const levers = Object.fromEntries(rows.map((r) => [r.sym, (meta[r.sym].L ?? 1) * (meta[r.sym].type ?? 1)])); // prettier-ignore
  const peakEquity = Math.max(store.peakEq ?? 0, equity);
  const regular = usSession(now) === "open";
  const res = runAlloc({
    positions,
    equity,
    cash,
    history: state.history,
    regimeCloses: (daily[P.regimeSym] ?? []).map((x) => x.c),
    regimePrev: store.regime ?? null,
    peakEquity,
    now,
    regular,
    levers,
    params: store.cfg?.params,
  });
  return { ...res, positions, equity, cash, peakEquity, regular, loading, now };
}

// ───────── rastreador: conciliação pelas fotos, níveis que só sobem, avisos ─────────
let lastTrack = 0;
let lastQtyKey = "";
export function trackAlloc(now = Date.now()) {
  const qtyKey = (state.valuation?.rows ?? []).map((r) => `${r.sym}:${r.qty}`).join();
  if (now - lastTrack < 30_000 && qtyKey === lastQtyKey) return;
  lastTrack = now;
  lastQtyKey = qtyKey;
  const store = loadAlloc();
  const out = compute(store, now);
  if (!out || out.loading) {
    lastTrack = 0; // histórico ainda chegando: tenta de novo na próxima avaliação
    return;
  }
  const today = nyClock(now).date;
  const held = new Set(out.positions.map((p) => p.sym));
  for (const p of out.positions) {
    let st = store[`a.${p.sym}`] ?? p.st;
    st = reconcile(st, p.qty, now, today, p.price);
    const ev = out.rows.find((r) => r.sym === p.sym);
    st = advance(st, ev, now);
    store[`a.${p.sym}`] = st;
  }
  // posição zerada: concilia; se saiu pelos estágios, segue vigiada 90 dias (regra de volta), senão encerra
  for (const k of Object.keys(store)) {
    if (!k.startsWith("a.") || held.has(k.slice(2))) continue;
    const st = reconcile(store[k], 0, now, today);
    const last = st.log?.at(-1)?.at ?? st.refAt ?? 0;
    if (st.reduced > 0 && now - last < 90 * 864e5) store[k] = st;
    else delete store[k];
  }
  store.peakEq = out.peakEquity;
  if (out.exp.reg) store.regime = { above: out.exp.reg.above, at: now };
  // aviso no sistema: conferir stop e emergência (uma vez por ativo e dia)
  store.told ??= {};
  for (const a of out.actions.filter((x) =>
    ["verificar", "emergencia", "semprotecao", "limite", "colocarstop"].includes(x.kind),
  )) {
    const key = `${today}|${a.sym}|${a.kind}`;
    if (store.told[key]) continue;
    store.told[key] = now;
    const ttl = { emergencia: "⚠ Emergência", verificar: "🔎 Conferir stop", limite: "⛔ Limite de perda", colocarstop: "🛡 Sem stop no BTG" }[a.kind] ?? "🛡 Sem proteção"; // prettier-ignore
    osNotify(`${ttl}: ${a.sym}`, a.why, "./?tab=alloc", { urgent: a.kind !== "colocarstop" });
  }
  for (const k of Object.keys(store.told)) if (!k.startsWith(today)) delete store.told[k];
  saveAlloc(store);
}

// ───────── desenho ─────────
const usd = (x, d = 2) => (fin(x) ? `${x < 0 ? "−" : ""}US$ ${num(Math.abs(x), d)}` : "–");
const pc = (x, d = 1) => (fin(x) ? `${num(x * 100, d)}%` : "–");
const xN = (x) => (fin(x) ? `${num(x, 2)}x` : "–");
const copy = (v, what, d = 2) =>
  `<button class="al-copy" data-action="copy-num" data-copy="${esc(plainNum(v, d))}" title="Copiar ${esc(what)}" aria-label="Copiar ${esc(what)}">⧉</button>`; // prettier-ignore
const fig = (label, val, tip, copyVal = null, d = 2) =>
  `<div class="al-fig"><span>${label}${tip ? it(tip) : ""}</span><b>${val}${copyVal != null ? copy(copyVal, label, d) : ""}</b></div>`; // prettier-ignore
const brt = (ms) => new Date(ms).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }); // prettier-ignore

const MOMENT = {
  abertura: ["Pré-mercado", "Janela do BTG aberta, mas só ações INTEIRAS. Confira se todo stop está no livro antes de qualquer coisa."],
  pregao: ["Pregão", "Hora de executar os cartões abaixo. No pregão o BTG aceita fração."],
  fechar: ["Antes de fechar", "Últimos minutos para mexer no BTG hoje: depois das 20h (Brasília) nada pode ser enviado nem cancelado. Garanta que todo stop está no livro com a quantidade certa."],
  noite: ["Noite", "Janela do BTG fechada (20h–6h de Brasília). Seus stops GTC seguem ativos e podem executar. Nada a fazer até as 6h."],
}; // prettier-ignore

function heroHtml(o) {
  const e = o.exp;
  const lo = Math.max(0, e.Estar - e.band);
  const hi = e.Estar + e.band;
  const state3 = e.E > hi ? "dn" : e.E < lo ? "wait" : "ok";
  const scen = o.rows
    .filter((r) => !r.noData && r.st.stop && ["ativo", "cruzou"].includes(r.st.stop.state))
    .map(
      (r) => stopScenarios(Math.min(r.st.stop.qty, r.qty), r.st.stop.price, r.price)?.atStop ?? 0,
    );
  const noStop = o.rows.filter((r) => !r.noData && r.qty > 0 && (!r.st.stop || !["ativo", "cruzou"].includes(r.st.stop.state))); // prettier-ignore
  const risk = scen.reduce((a, b) => a + b, 0);
  const reg = e.reg;
  return `<div class="card al-hero">
    <div class="al-kpis">
      <div class="al-kpi ${state3}"><span>Exposição${it(TIP.exp)}</span><b>${xN(e.E)}</b><small>alvo ${xN(e.Estar)}${it(TIP.alvo)} · faixa ${xN(lo)}–${xN(hi)}${it(TIP.banda)}</small></div>
      <div class="al-kpi ${e.dd >= 0.1 ? "dn" : ""}"><span>Queda do topo${it(TIP.dd)}</span><b>${pc(e.dd)}</b><small>topo ${usd(o.peakEquity, 0)}</small></div>
      <div class="al-kpi ${reg ? (reg.f === 1 ? "ok" : reg.f < 0.5 ? "dn" : "wait") : ""}"><span>Regime ${esc(o.params.regimeSym)}${it(TIP.regime)}</span><b>${reg ? (reg.above ? "Acima" : "Abaixo") + " da MM200" : "…"}</b><small>${reg ? `média ${reg.slope ? "subindo" : "caindo"} · fator ${num(reg.f, 2)}` : "carregando o diário"}</small></div>
      <div class="al-kpi ${e.fV < 1 ? "wait" : ""}"><span>Volatilidade${it(TIP.vol)}</span><b>${pc(e.sigma, 0)}</b><small>meta ${pc(o.params.sigmaMeta, 0)}${e.binding === "vol" ? " · é ela que limita" : ""}</small></div>
    </div>
    ${expBarHtml(e)}
    <p class="al-risk" data-keep>${scen.length ? `Se todos os stops dispararem: <b class="dn">${usd(risk, 0)}</b> (${pc(o.equity > 0 ? risk / o.equity : null)} do patrimônio de ${usd(o.equity, 0)})` : `Nenhum stop informado ainda · patrimônio ${usd(o.equity, 0)}`}${it(TIP.riscoStops)}${noStop.length ? ` · <b class="wait">${noStop.length} sem stop: ${noStop.map((r) => esc(r.sym)).join(", ")}</b>` : ""}</p>
  </div>`; // prettier-ignore
}

/** Régua de níveis: stop, S3, MM50, S1, agora e máxima numa linha só (escala do menor ao maior). */
export function rulerHtml(r) {
  if (r.noData) return "";
  const stop = r.st.stop && r.st.stop.state !== "cancelado" ? r.st.stop.price : null;
  const pts = [
    [stop ?? r.hard ?? r.lv.cat, stop ? "seu stop" : "hard stop", "dn"],
    [r.lv.s3, "S3", "wait"],
    [r.mma50, "MM50", "dim"],
    [r.lv.s1, "S1", "wait"],
    [r.price, "agora", "now"],
    [r.peak, "máx", "dim"],
  ].filter((x) => fin(x[0]));
  const lo = Math.min(...pts.map((x) => x[0]));
  const hi = Math.max(...pts.map((x) => x[0]));
  const X = (v) => (hi > lo ? ((v - lo) / (hi - lo)) * 100 : 50);
  const marks = [...pts]
    .sort((a, b) => a[0] - b[0])
    .map(
      ([v, lab, tone], i) =>
        `<i class="al-rk ${tone}${i % 2 ? " up" : ""}" style="left:${X(v).toFixed(1)}%" title="${esc(lab)} US$ ${v.toFixed(2)}"><em>${esc(lab)}<br>${num(v, 2)}</em></i>`,
    ) // prettier-ignore
    .join("");
  const nowX = X(r.price);
  const stopX = X(stop ?? r.hard ?? r.lv.cat);
  return `<div class="al-ruler" role="img" aria-label="Régua de níveis de ${esc(r.sym)}"><span class="al-rr" style="left:${Math.min(stopX, nowX).toFixed(1)}%;width:${Math.abs(nowX - stopX).toFixed(1)}%"></span>${marks}</div>`; // prettier-ignore
}

/** Barra da exposição: faixa do alvo sombreada, marca do alvo e a exposição de agora. */
function expBarHtml(e) {
  const lo = Math.max(0, e.Estar - e.band);
  const hi = e.Estar + e.band;
  const top = Math.max(e.E, hi, 1) * 1.15;
  const X = (v) => Math.max(0, Math.min(100, (v / top) * 100));
  const tone = e.E > hi ? "dn" : e.E < lo ? "wait" : "ok";
  return `<div class="al-exp" role="img" aria-label="Exposição ${num(e.E, 2)} contra a faixa ${num(lo, 2)} a ${num(hi, 2)}">
    <span class="al-exp-band" style="left:${X(lo).toFixed(1)}%;width:${(X(hi) - X(lo)).toFixed(1)}%"></span>
    <span class="al-exp-tgt" style="left:${X(e.Estar).toFixed(1)}%"></span>
    <span class="al-exp-now ${tone}" style="left:${X(e.E).toFixed(1)}%"><em>${num(e.E, 2)}x</em></span>
    <small class="al-exp-1" style="left:${X(1).toFixed(1)}%">1x = S&amp;P</small></div>`; // prettier-ignore
}

/** Linhas da ordem como você digita no BTG (uma por ordem), para copiar de uma vez. */
export function orderLines(a, regular) {
  const lim = (p, side) => Math.round(p * (side === "sell" ? 0.997 : 1.003) * 100) / 100;
  const out = [];
  if (a.side === "sell") {
    out.push(regular ? `VENDER ${a.sym} · ${a.qty} ações · a mercado (ou limitada US$ ${lim(a.price, "sell").toFixed(2)}) · validade: dia` : `VENDER ${a.sym} · ${a.qty} ações · LIMITADA US$ ${lim(a.price, "sell").toFixed(2)} (fora do pregão: só limitada e inteira) · validade: dia`); // prettier-ignore
    if (a.restopQty > 0) out.push(`STOP DE VENDA ${a.sym} · ${a.restopQty} ações · disparo US$ ${a.stopPrice.toFixed(2)} · validade: GTC (até cancelar)`); // prettier-ignore
  } else if (a.side === "buy") {
    out.push(`COMPRAR ${a.sym} · ${a.qty} ações · LIMITADA US$ ${lim(a.price, "buy").toFixed(2)} · validade: dia`); // prettier-ignore
    if (a.stopPrice) out.push(`STOP DE VENDA ${a.sym} · posição inteira depois da compra · disparo US$ ${a.stopPrice.toFixed(2)} · validade: GTC`); // prettier-ignore
  } else if (a.side === "stop" || (a.act ?? a.kind) === "semprotecao")
    out.push(`STOP DE VENDA ${a.sym} · ${a.qty} ações · disparo US$ ${a.price.toFixed(2)} · validade: GTC (até cancelar)`); // prettier-ignore
  return out;
}
const orderBox = (a, regular) => {
  const ls = orderLines(a, regular);
  if (!ls.length) return "";
  return `<div class="al-order" data-keep><span>Ordem para digitar no BTG${it("Cada linha é uma ordem, na sequência em que você deve digitar. Limitada = você define o preço mínimo da venda (ou máximo da compra); fora do pregão o BTG só aceita limitada e quantidade inteira. GTC = vale até você cancelar, inclusive à noite.")}</span>${ls.map((l) => `<code>${esc(l)}${copy(l, "ordem", 0)}</code>`).join("")}</div>`; // prettier-ignore
};

const GUIDE = `<details class="card al-guide"><summary><b>Como usar</b> <span class="dim">o dia em 4 momentos</span></summary>
  <ol>
    <li><b>De manhã (6h–11h30 de Brasília, pré-mercado):</b> abra a aba. Se aparecer <b>Conferir o stop</b> ou <b>Sem proteção</b>, resolva primeiro. Fora do pregão o BTG só aceita quantidade inteira e ordem limitada.</li>
    <li><b>No pregão:</b> siga os cartões na ordem. Faça cada passo no BTG e toque no botão dele (Cancelei → Vendi → Digitei o stop). A linha "Ordem para digitar" tem ⧉ para copiar.</li>
    <li><b>Antes de fechar (18h30–20h):</b> confira que todo ativo tem um stop GTC com a quantidade inteira da posição. Depois das 20h não dá mais para mexer.</li>
    <li><b>À noite:</b> nada a fazer. Os stops GTC seguem no livro. Se o preço cruzar um stop ou o nível de catástrofe, chega um aviso no celular para conferir no BTG de manhã.</li>
  </ol>
  <p class="dim">Depois de executar, atualize o BTG (Carteira › Posições): a próxima foto confirma a venda sozinha (conciliação). Se você vender algo fora do que o app sugeriu, ele pergunta como contar.</p>
</details>`;

function momentHtml(now) {
  const m = momentOf(now, usSession(now) === "open");
  const [t, txt] = MOMENT[m];
  return `<div class="al-moment al-m-${m}" data-keep><b>${t} · ${brt(now)} Brasília</b><span>${txt}${it(TIP.janela)}</span></div>`; // prettier-ignore
}

/** Passos com tipo (para registrar cada toque). */
function stepKinds(a) {
  if (a.side === "sell") {
    const k = [];
    if (/^Cancele/.test(a.steps?.[0] ?? "")) k.push("cancel");
    k.push("sell");
    if (a.restopQty > 0) k.push("restop");
    return k;
  }
  if (a.side === "buy")
    return (a.steps ?? []).map((t) => (/^Compre/.test(t) ? "buy" : /^Cancele/.test(t) ? "cancel" : "restop")); // prettier-ignore
  if (a.kind === "ajustarstop") return ["cancel", "setstop"];
  return ["setstop"];
}
const STEP_BTN = { cancel: "Cancelei", sell: "Vendi", restop: "Digitei o stop", setstop: "Coloquei o stop", buy: "Comprei" }; // prettier-ignore

function actionCard(a, row, pend, canAct, ev = null, regular = false) {
  const ak = a.act ?? a.kind; // pendente guarda o tipo original em "act"
  const kinds = pend?.kinds ?? stepKinds(a);
  const done = pend?.done ?? [];
  const steps = a.steps?.length ? a.steps : a.side === "stop" ? [`Digite uma ordem STOP de ${a.qty} ações em US$ ${a.price.toFixed(2)}, validade GTC (até cancelar)`] : []; // prettier-ignore
  const tipK = TIP[ak] ?? (a.stage ? TIP.stage : ak === "exposicao" ? TIP.exp : TIP.cat);
  const nm = nameTip(row?.name);
  const tone = ak === "emergencia" || ak === "verificar" || ak === "semprotecao" || ak === "limite" ? "dn" : a.side === "stop" ? "stop" : a.side === "buy" ? "up" : "wait"; // prettier-ignore
  const figs = [
    a.qty != null ? fig(a.side === "stop" ? "Qtd do stop" : "Quantidade", num(a.qty, a.qty % 1 ? 4 : 0), a.side === "stop" ? null : TIP.frac, a.qty, 4) : "",
    a.side === "stop" || ak === "semprotecao" ? fig("Preço do stop", usd(a.price), TIP.cat, a.price) : a.price != null ? fig("Preço agora", usd(a.price), null, a.price) : "",
    a.value != null ? fig("Valor", usd(a.value, 0)) : "",
    a.cost != null ? fig("Custo", usd(a.cost), TIP.custo) : "",
    a.restopQty > 0 ? fig("Stop novo", `${num(a.restopQty, 0)} × ${usd(a.stopPrice)}`, TIP.cat, a.stopPrice) : "",
  ].join(""); // prettier-ignore
  const stepList = steps
    .map((s, i) => {
      const k = kinds[i];
      const ok = done.includes(i);
      const btn = ak === "verificar" ? "" : ok ? `<span class="al-ok">✓ feito</span>` : `<button class="btn al-step" data-alloc="step" data-asym="${esc(a.sym)}" data-i="${i}" ${canAct ? "" : "disabled title='Janela do BTG fechada (20h–6h de Brasília)'"}>${STEP_BTN[k] ?? "Feito"}</button>`; // prettier-ignore
      return `<li class="${ok ? "done" : ""}"><span>${i + 1}. ${esc(s)}</span>${btn}</li>`;
    })
    .join("");
  const extra =
    ak === "verificar"
      ? `<div class="al-btns"><button class="btn" data-alloc="stop-hit" data-asym="${esc(a.sym)}">Executou (vendeu)</button><button class="btn ghost" data-alloc="stop-ok" data-asym="${esc(a.sym)}">Não executou, segue ativo</button></div>`
      : a.rescue && !pend
        ? `<div class="al-btns"><button class="btn" data-alloc="rescue" data-asym="${esc(a.sym)}" data-qty="${a.rescue.qty}" data-px="${a.rescue.price}" data-base="${a.rescue.base}" title="Digitei no BTG um stop de ${a.rescue.qty} ações em US$ ${a.rescue.price}">Prefiro o stop de resgate: digitei ${num(a.rescue.qty, 0)} × ${usd(a.rescue.price)}</button><button class="btn ghost" data-alloc="ignore" data-asym="${esc(a.sym)}" data-kind="${esc(ak)}" title="Esconde até amanhã">Ignorar hoje</button></div>` // prettier-ignore
      : ak === "emergencia" || pend
        ? pend ? `<div class="al-btns"><span class="dim">Aguardando a próxima foto do BTG confirmar${it(TIP.conciliacao)}</span><button class="btn ghost" data-alloc="drop" data-asym="${esc(a.sym)}">Descartar</button></div>` : ""
        : `<div class="al-btns"><button class="btn ghost" data-alloc="ignore" data-asym="${esc(a.sym)}" data-kind="${esc(ak)}" title="Esconde até amanhã">Ignorar hoje</button></div>`; // prettier-ignore
  return `<article class="card al-act al-${tone}">
    <header><span class="al-sym">${esc(a.sym)}${nm}${copy(a.sym, "ticker")}</span><b>${esc(a.title)}</b>${it(tipK)}</header>
    <p class="al-why" data-keep>${esc(a.why)}</p>
    <div class="al-figs">${figs}</div>
    ${ev ? rulerHtml(ev) : ""}
    ${ak === "verificar" ? "" : orderBox(a, regular)}
    ${stepList ? `<ol class="al-steps">${stepList}</ol>` : ""}
    ${extra}
  </article>`;
}

const dots = (r) => {
  const red = r.st.qref > 0 ? (r.st.reduced ?? 0) / r.st.qref : 0;
  const n = r.stage || (red >= 0.999 ? 3 : red >= 0.49 ? 2 : red >= 0.19 ? 1 : 0);
  return `<span class="al-dots" aria-label="Estágio ${n} de 3">${[1, 2, 3].map((i) => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</span>`; // prettier-ignore
};
const dist = (price, lvl) => (fin(lvl) && price > 0 ? pc(lvl / price - 1) : "–");
const STOP_TXT = { ativo: ["ativo", "ok"], cruzou: ["cruzou: conferir", "dn"], cancelado: ["cancelado", "dn"], executado: ["executado", "dim"] }; // prettier-ignore

// ───────── Escada de stops por posição (topo da tela, pedido do usuário 09/12/2026) ─────────
const LAD_TXT = { ok: ["✓ no lugar", "up"], trocar: ["Subir", "wait"], digitar: ["Digitar", "wait"], conferir: ["Conferir no BTG", "down"], cancelar: ["Cancelar no BTG", "wait"], sem: ["", "dim"] }; // prettier-ignore
const pctOf = (a, b) => (fin(a) && fin(b) && b > 0 ? pc(a / b - 1) : "–");
function ladRow(sym, label, t, cur, price, tol, data) {
  const stt = bookStatus(cur, t, price, tol);
  const [txt, tone] = LAD_TXT[stt] ?? ["–", "dim"];
  const mine = ["ok", "cancelar", "conferir"].includes(stt);
  const shown = mine ? cur.price : t.price;
  const qty = mine && stt !== "ok" ? cur.qty : t.qty;
  const hint = stt === "trocar" && cur ? `<small class="dim">cancele ${num(cur.qty, 0)} × ${usd(cur.price)}</small>` : stt === "cancelar" ? `<small class="dim">${num(cur.qty, 0)} × ${usd(cur.price)} não vale mais</small>` : ""; // prettier-ignore
  const btn =
    stt === "digitar" || stt === "trocar"
      ? `<button class="btn small" data-alloc="lad" data-asym="${esc(sym)}" ${data} data-qty="${t.qty}" data-px="${shown}" title="Registrar que esta ordem foi digitada no BTG">Digitei</button>` // prettier-ignore
      : stt === "conferir" || stt === "cancelar"
        ? `<button class="btn small ghost" data-alloc="lad-clear" data-asym="${esc(sym)}" ${data} title="Tirar do livro do app (executou ou você cancelou no BTG)">Tirar</button>` // prettier-ignore
        : "";
  return { stt, html: `<tr><th>${label}</th>
    <td class="mono">${num(qty, 0)}${copy(qty, `quantidade de ${sym}`, 0)}</td>
    <td class="mono"><b>${usd(shown)}</b>${copy(shown, `disparo de ${sym}`, 2)}</td>
    <td class="mono">${dist(price, shown)}</td>
    <td class="mono ${fin(t.gain) && t.gain < 0 ? "down" : fin(t.gain) ? "up" : ""}">${fin(t.gain) ? usd(t.gain, 0) : "–"}</td>
    <td class="${tone}">${txt}${hint ? `<br>${hint}` : ""}${btn ? `<br>${btn}` : ""}</td></tr>` }; // prettier-ignore
}
export function ladderCard(r, o) {
  const L = r.ladder;
  if (!L)
    return `<div class="card al-lad"><h4>${esc(r.sym)}</h4><p class="dim">carregando o histórico…</p></div>`;
  const tol = (o.params?.stopStep ?? 0.5) * r.atr;
  const sell = o.actions.find((a) => a.sym === r.sym && a.side === "sell");
  let todo = 0;
  const rows = L.steps.map((s) => {
    const label = `Degrau ${s.n} <small class="dim">${Math.round(s.f * 100)}% · ${plainNum(s.k, 2)} ATR</small>`;
    const cur = r.st.lad?.[s.n] ?? null;
    if (!s.armed) {
      if (cur) {
        const x = ladRow(r.sym, label, { qty: 0 }, cur, r.price, tol, `data-n="${s.n}"`);
        todo++;
        return x.html;
      }
      const why = s.qty <= 0 ? "posição pequena demais para este degrau" : !fin(L.avg) ? "sem preço médio: tudo no hard stop" : s.armAt ? `arma quando a máxima passar de <b>${usd(s.armAt)}</b> (${pctOf(s.armAt, r.price)}); até lá vai no hard stop` : "abaixo do hard stop"; // prettier-ignore
      return `<tr class="dim"><th>${label}</th><td class="mono">${num(s.qty, 0)}</td><td class="mono">${usd(s.price)}</td><td colspan="3"><small>${why}</small></td></tr>`; // prettier-ignore
    }
    if (s.passed && !cur) {
      todo++;
      return `<tr><th>${label}</th><td class="mono">${num(s.qty, 0)}${copy(s.qty, `quantidade de ${r.sym}`, 0)}</td><td class="mono"><b>${usd(s.price)}</b></td><td colspan="3" class="wait"><small>preço já abaixo do degrau: um stop aqui dispara na hora. Venda ${num(s.qty, 0)} limitada perto de ${usd(r.price)} para realizar.</small></td></tr>`; // prettier-ignore
    }
    const x = ladRow(r.sym, label, s, cur, r.price, tol, `data-n="${s.n}"`);
    if (x.stt !== "ok") todo++;
    return x.html;
  });
  const ls = r.loss ?? {};
  const hardSub =
    fin(ls.stop) && ls.stop >= r.lv.cat
      ? `limite ${pc(ls.L, 0)} do principal`
      : `${plainNum(o.params?.kcat ?? 5, 2)} ATR`;
  const hx = ladRow(r.sym, `Hard stop <small class="dim">${hardSub}</small>`, { ...L.hard }, r.st.stop && ["ativo", "cruzou"].includes(r.st.stop.state) ? r.st.stop : null, r.price, tol, 'data-n="hard"'); // prettier-ignore
  if (L.hard.breached && L.hard.qty > 0) {
    todo++;
    rows.push(`<tr><th>Hard stop <small class="dim">${hardSub}</small></th><td class="mono">${num(L.hard.qty, 0)}</td><td class="mono"><b>${usd(L.hard.price)}</b></td><td colspan="3" class="down"><small>o preço já passou do limite de perda: escolha no cartão abaixo entre zerar e o stop de resgate em ${usd(ls.rescueAt)}.</small></td></tr>`); // prettier-ignore
  } else if (L.hard.qty > 0 || hx.stt === "cancelar") {
    rows.push(L.hard.tight ? hx.html.replace("</td></tr>", `<br><small class="wait">⚠ a menos de 1 ATR do preço: o ruído do dia pode disparar</small></td></tr>`) : hx.html); // prettier-ignore
    if (hx.stt !== "ok") todo++;
  } else rows.push(`<tr class="dim"><th>Hard stop</th><td colspan="5"><small>sem quantidade: os 3 degraus cobrem a posição toda</small></td></tr>`); // prettier-ignore
  const ad = r.add;
  const addRow = !ad
    ? ""
    : ad.ok
      ? `<tr class="al-add"><th>Comprar mais <small class="dim">compra limitada</small></th>
        <td class="mono">${num(ad.qty, 0)}${copy(ad.qty, `quantidade de compra de ${r.sym}`, 0)}</td>
        <td class="mono"><b>${usd(ad.price)}</b>${copy(ad.price, `limite de compra de ${r.sym}`, 2)}</td>
        <td class="mono">${dist(r.price, ad.price)}</td>
        <td class="mono">${usd(ad.value, 0)}</td>
        <td><small>${ad.now ? "no preço de agora" : `recuo de ${plainNum(o.params?.addK ?? 1, 2)} ATR da máxima`}${fin(ad.newAvg) ? ` · PM novo ${usd(ad.newAvg)}` : ""}. Depois, a escada se refaz com a quantidade nova.</small></td></tr>` // prettier-ignore
      : `<tr class="al-add dim"><th>Comprar mais</th><td class="mono">–</td><td class="mono">${usd(ad.price)}</td><td colspan="3"><small>não agora: ${esc(ad.why.join(", "))}</small></td></tr>`; // prettier-ignore
  const gainPct = fin(L.avg) ? pctOf(r.price, L.avg) : "–";
  const on = (x) => x && ["ativo", "cruzou"].includes(x.state);
  const noBook = !on(r.st.stop) && !Object.values(r.st.lad ?? {}).some(on);
  return `<div class="card al-lad">
    <div class="al-lad-h"><h4>${esc(r.sym)}<button class="al-copy" data-action="copy-num" data-copy="${esc(r.sym)}" title="Copiar ticker" aria-label="Copiar ticker ${esc(r.sym)}">⧉</button></h4>
      <span class="mono">${num(Math.floor(r.qty + 1e-9), 0)} × ${usd(r.price)}</span>
      <span class="dim">PM ${fin(L.avg) ? usd(L.avg) : "–"} (${gainPct}) · máx ${usd(r.peak)} · ATR ${usd(r.atr)}</span>
      <b class="${todo ? "wait" : noBook ? "dim" : "up"}">${todo ? `${todo} para ajustar` : noBook ? "sem stop" : "✓ tudo no lugar"}</b></div>
    ${noBook ? (Math.floor(r.qty + 1e-9) < 1 ? `<p class="al-lad-sell dim">Fração de ação: o BTG só aceita stop de quantidade inteira. Sem proteção possível por stop.</p>` : `<p class="al-lad-sell down"><b>⚠ Nenhum stop informado no BTG.</b> Se o preço desabar, nada sai sozinho: digite pelo menos o hard stop.</p>`) : ""}
    <label class="al-lad-loss">Perda máx. do principal${it(TIP.loss)} <input type="number" min="1" max="90" step="1" inputmode="decimal" data-alloc-loss data-asym="${esc(r.sym)}" value="${ls.own ? esc(plainNum(ls.L * 100, 1)) : ""}" placeholder="${esc(plainNum((o.params?.lossMax ?? 0.15) * 100, 1))}">% <small class="dim">${ls.own ? "desta posição" : "da carteira"} · sugestão p/ este ativo ≈ ${pc(Math.min(0.9, (1.5 * r.atr) / r.price), 0)} (1,5 ATR)${ls.rescued ? ` · contando do resgate em ${usd(ls.base)}` : ""}</small></label>
    ${sell ? `<p class="al-lad-sell down"><b>O motor manda ${sell.kind === "emergencia" ? "zerar" : `vender ${num(sell.qty, 0)}`} agora</b> (${esc(sell.title)}): veja o cartão abaixo. A escada vale para o que sobrar.</p>` : ""}
    <div class="tbl-wrap"><table class="al-table al-lad-t">
      <thead><tr><th></th><th>Qtd</th><th>Preço</th><th>Distância${it(TIP.bookDist)}</th><th>Garante${it(TIP.ladGain)}</th><th>Situação</th></tr></thead>
      <tbody>${rows.join("")}${addRow}</tbody></table></div></div>`; // prettier-ignore
}
export function ladderHtml(o) {
  const rows = o.rows.filter((r) => r.qty > 0);
  if (!rows.length) return "";
  return `<div class="al-book"><h3>Stops para digitar no BTG${it(TIP.book)}</h3>
    <label class="al-lad-loss">Perda máx. do principal (carteira)${it(TIP.loss)} <input type="number" min="1" max="90" step="1" inputmode="decimal" data-alloc-par="lossMax" value="${esc(plainNum((o.params?.lossMax ?? 0.15) * 100, 1))}">% <small class="dim">vale para toda posição sem valor próprio</small></label>
    <p class="al-book-sub">Venda stop · validade GTC (até cancelar) · quantidade inteira. Soma das quantidades = posição (o BTG rejeita vender mais do que tem). A escada sobe com a máxima: quando mudar, cancele e digite de novo.</p>
    <div class="al-lad-grid">${rows.map((r) => ladderCard(r, o)).join("")}</div></div>`; // prettier-ignore
}

function tableHtml(o) {
  const body = o.rows
    .map((r) => {
      const st = r.st.stop;
      const [txt, tone] = st ? (STOP_TXT[st.state] ?? ["?", "dim"]) : ["sem stop", "wait"];
      return `<tr>
        <td class="al-tk">${esc(r.sym)}${nameTip(o.positions.find((p) => p.sym === r.sym)?.name)}</td>
        <td>${num(r.qty, r.qty % 1 ? 3 : 0)}</td><td>${usd(r.price)}</td>
        <td>${r.noData ? "…" : dots(r)}</td>
        <td>${r.noData ? "–" : dist(r.price, r.lv.s1)}</td><td>${dist(r.price, r.mma50)}</td><td>${r.noData ? "–" : dist(r.price, r.lv.s3)}</td>
        <td class="${tone}">${esc(txt)}${st ? ` ${usd(st.price)}` : ""}</td>
        <td>${fin(r.beta?.beta) ? num(r.beta.beta, 2) : "–"}${r.beta?.est ? " est." : ""}</td>
        <td>${fin(o.exp.rc?.[r.sym]) && o.exp.sigma > 0 ? pc(o.exp.rc[r.sym] / o.exp.sigma, 0) : "–"}</td>
      </tr>`; // prettier-ignore
    })
    .join("");
  return `<div class="card al-pos"><h3>Posições</h3><div class="tbl-wrap"><table class="al-table">
    <thead><tr><th>Ativo</th><th>Qtd</th><th>Preço</th><th>Estágio${it(TIP.stage)}</th><th>até S1${it(TIP.s1)}</th><th>até MM50${it(TIP.s2)}</th><th>até S3${it(TIP.s3)}</th><th>Stop${it(TIP.cat)}</th><th>Beta${it(TIP.beta)}</th><th>Risco${it(TIP.rc)}</th></tr></thead>
    <tbody>${body}</tbody></table></div></div>`; // prettier-ignore
}

function detailHtml(r) {
  if (r.noData) return `<details class="al-det"><summary>${esc(r.sym)}</summary><p class="dim">${esc(r.notes[0] ?? "Carregando o histórico…")}</p></details>`; // prettier-ignore
  const st = r.st;
  const sc = st.stop ? stopScenarios(Math.min(st.stop.qty, r.qty), st.stop.price, r.price) : stopScenarios(Math.floor(r.qty), r.hard ?? r.lv.cat, r.price); // prettier-ignore
  const ext = st.ext
    ? `<div class="al-ext" data-keep><b>Alteração externa: ${st.ext.delta > 0 ? "−" : "+"}${num(Math.abs(st.ext.delta), 2)} ações sem recomendação correspondente.</b>${it(TIP.conciliacao)}
        <div class="al-btns"><button class="btn" data-alloc="ext-attr" data-asym="${esc(r.sym)}">Contar como redução dos estágios</button><button class="btn ghost" data-alloc="ext-ref" data-asym="${esc(r.sym)}">Nova referência (recomeçar)</button></div></div>` // prettier-ignore
    : "";
  const log = (st.log ?? []).slice(-6).reverse().map((l) => `<li><span class="dim">${new Date(l.at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span> ${esc(l.msg)}</li>`).join(""); // prettier-ignore
  return `<details class="al-det"><summary><b>${esc(r.sym)}</b> <span class="dim">${r.why ? esc(r.why) : "sem gatilho"}</span></summary>
    ${ext}
    ${rulerHtml(r)}
    <div class="al-figs">
      ${fig("Máxima", usd(r.peak), "Máxima desde o início do monitoramento (ou da nova referência). Todos os níveis são medidos a partir dela.")}
      ${fig("ATR", usd(r.atr), TIP.atr)}
      ${fig("S1", usd(r.lv.s1), TIP.s1, r.lv.s1)}
      ${fig("MM50", usd(r.mma50), TIP.s2)}
      ${fig("S3", usd(r.lv.s3), TIP.s3, r.lv.s3)}
      ${fig("Catástrofe", usd(r.lv.cat), TIP.cat, r.lv.cat)}
      ${fig("Limite de perda", r.loss?.stop ? `${usd(r.loss.stop)} (${pc(r.loss.L, 0)})` : "–", TIP.loss)}
      ${fig("Referência", `${num(st.qref, 2)} ações`, TIP.ref)}
      ${fig("Já reduzido", `${num(st.reduced ?? 0, 2)} (${pc(st.qref > 0 ? (st.reduced ?? 0) / st.qref : 0, 0)})`, TIP.stage)}
      ${r.paused ? fig("Pausa", "ativa", TIP.pausa) : ""}
    </div>
    ${sc ? `<p class="al-scen" data-keep>Se o stop executar: no preço ${usd(sc.atStop, 0)} · com deslize ${usd(sc.slip3, 0)} · gap de 10% ${usd(sc.gap, 0)}. Stop não garante preço.</p>` : ""}
    ${r.notes.map((n) => `<p class="wait" data-keep>${esc(n)}</p>`).join("")}
    <form class="al-stopform" data-alloc-form="${esc(r.sym)}">
      <span>Stop que está no BTG${it("Informe a ordem stop que você digitou no BTG (preço de disparo e quantidade). O app usa isso para avisar quando o preço cruzar e para conferir a próxima foto. Se cancelou, use 'Cancelei o stop'.")}</span>
      <label>Preço <input type="number" step="0.01" name="price" value="${esc(plainNum(st.stop?.price ?? r.hard ?? r.lv.cat, 2))}" inputmode="decimal"></label>
      <label>Qtd <input type="number" step="1" name="qty" value="${esc(String(st.stop?.qty ?? Math.floor(r.qty)))}" inputmode="numeric"></label>
      <button class="btn" type="submit">Salvar stop</button>
      ${st.stop && st.stop.state !== "cancelado" ? `<button class="btn ghost" type="button" data-alloc="stop-cancel" data-asym="${esc(r.sym)}">Cancelei o stop</button>` : ""}
    </form>
    ${log ? `<ul class="al-log">${log}</ul>` : ""}
  </details>`;
}

const PARAMS = [
  ["Emax", "Exposição máxima", TIP.emax, 0.1, 1],
  ["band", "Banda (faixa sem operar)", TIP.banda, 0.05, 1],
  ["k1", "S1 (ATR abaixo da máxima)", TIP.k, 0.5, 1],
  ["k3", "S3 (ATR)", TIP.k, 0.5, 1],
  ["kcat", "Hard stop / catástrofe (ATR)", TIP.k, 0.5, 1],
  ["lossMax", "Perda máx. do principal (carteira)", TIP.loss, 0.01, 100],
  ["lk1", "Escada: degrau 1 (ATR)", TIP.book, 0.5, 1],
  ["lk2", "Escada: degrau 2 (ATR)", TIP.book, 0.5, 1],
  ["lk3", "Escada: degrau 3 (ATR)", TIP.book, 0.5, 1],
  ["lf1", "Escada: fatia do degrau 1", TIP.book, 0.05, 100],
  ["lf2", "Escada: fatia do degrau 2", TIP.book, 0.05, 100],
  ["addK", "Comprar mais: recuo (ATR)", TIP.book, 0.25, 1],
  ["cmax", "Custo máximo do lote", TIP.cmax, 0.0005, 100],
  ["sigmaMeta", "Meta de volatilidade anual", TIP.sigma, 0.05, 100],
  ["ddCrit", "Queda crítica", TIP.ddCrit, 0.01, 100],
  ["pauseDays", "Pausa após redução (pregões)", TIP.pausa, 1, 1],
]; // prettier-ignore
function settingsHtml(P) {
  const rows = PARAMS.map(([k, label, tip, step, mul]) => {
    const pct = mul === 100;
    return `<label class="al-par"><span>${label}${it(tip)}</span><input type="number" step="${pct ? step * 100 : step}" data-alloc-par="${k}" value="${esc(plainNum(P[k] * mul, 4))}">${pct ? "%" : ""}<small class="dim">padrão ${plainNum(ALLOC_DEFAULTS[k] * mul, 4)}${pct ? "%" : ""}</small></label>`; // prettier-ignore
  }).join("");
  return `<details class="card al-set"><summary><b>Ajustes</b> <span class="dim">parâmetros do motor (${esc(P.regimeSym)} como regime)</span></summary>
    <div class="al-pars">${rows}
      <label class="al-par"><span>Recompor (experimental)${it(TIP.recompor)}</span><input type="checkbox" data-alloc-par="recompose" ${P.recompose ? "checked" : ""}></label>
    </div>
    <div class="al-btns"><button class="btn ghost" data-alloc="reset-params">Voltar ao padrão</button></div>
  </details>`; // prettier-ignore
}

export function viewAlloc() {
  const store = loadAlloc();
  const now = Date.now();
  const o = compute(store, now);
  if (!o)
    return `<div class="card al-hero"><h2>Alocação</h2><p class="dim">${state.portfolio ? "Sem posições do exterior com preço. Atualize o BTG na aba Posições." : "Importe a carteira ou atualize o BTG (Carteira › Posições) para a Alocação começar."}</p><p class="dim">${DISCLAIMER}</p></div>`; // prettier-ignore
  const today = nyClock(now).date;
  const ign = store.ign ?? {};
  const canAct = commandWindow(now);
  const pendCards = o.rows
    .filter(
      (r) =>
        r.st.pend &&
        ["aprovada", "informada"].includes(r.st.pend.status) &&
        now - (r.st.pend.at ?? now) <= 3 * 864e5,
    ) // prettier-ignore
    .map((r) =>
      actionCard(
        r.st.pend,
        o.positions.find((p) => p.sym === r.sym),
        r.st.pend,
        canAct,
        r,
        o.regular,
      ),
    );
  const acts = o.actions.filter((a) => a.kind === "emergencia" || ign[`${today}|${a.sym}|${a.kind}`] == null); // prettier-ignore
  const cards = acts.map((a) => actionCard(a, o.positions.find((p) => p.sym === a.sym), null, canAct, o.rows.find((r) => r.sym === a.sym), o.regular)); // prettier-ignore
  const calm = !cards.length && !pendCards.length;
  const dateOf = state.broker?.summary?.offshore?.positionsAsOf ?? state.broker?.asOf;
  return `<section class="al">
    ${ladderHtml(o)}
    ${momentHtml(now)}
    ${heroHtml(o)}
    ${pendCards.length ? `<h3 class="al-h">Em andamento</h3>${pendCards.join("")}` : ""}
    ${cards.length ? `<h3 class="al-h">O que fazer agora (${cards.length})</h3>${cards.join("")}` : ""}
    ${calm ? `<div class="card al-calm"><b>✓ Não operar.</b><span>Nenhum estágio atingido, exposição dentro da faixa e todo stop no lugar. ${o.loading ? "Ainda carregando o histórico de algum ativo." : "Nada a fazer agora."}</span></div>` : ""}
    ${tableHtml(o)}
    ${rsiSectionHtml(now)}
    <div class="card al-dets"><h3>Detalhes por ativo</h3>${o.rows.map((r) => detailHtml(r)).join("")}</div>
    ${GUIDE}
    ${settingsHtml(o.params)}
    <p class="al-foot dim" data-keep>Preços ${o.regular ? "ao vivo do pregão" : "fora do pregão (pré/pós ou último fechamento)"}${dateOf ? ` · foto do BTG ${esc(new Date(dateOf).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}` : ""}. O app não envia ordens: você digita no BTG. Ordem stop não garante o preço (em gap executa pior). Gatilhos de estágio usam fechamento diário e barras de 60 min já fechadas. ${DISCLAIMER}</p>
  </section>`; // prettier-ignore
}

// ───────── interações ─────────
function mutate(sym, fn) {
  const store = loadAlloc();
  const st = store[`a.${sym}`] ?? compute(store)?.positions.find((p) => p.sym === sym)?.st;
  if (!st) return;
  store[`a.${sym}`] = fn(st, store);
  saveAlloc(store);
  lastTrack = 0;
  hooks.render();
}
function actionFor(sym) {
  const store = loadAlloc();
  const o = compute(store);
  return o?.actions.find((a) => a.sym === sym) ?? null;
}

export function initAlloc() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-alloc]");
    if (!b) return;
    const sym = b.dataset.asym;
    const now = Date.now();
    const date = nyClock(now).date;
    const kind = b.dataset.alloc;
    if (kind === "reset-params") {
      const s = loadAlloc();
      s.cfg = { ...(s.cfg ?? {}), params: {} };
      saveAlloc(s);
      hooks.render();
      return;
    }
    if (kind === "ignore") {
      const s = loadAlloc();
      s.ign = Object.fromEntries(Object.entries(s.ign ?? {}).filter(([k]) => k.startsWith(date)));
      s.ign[`${date}|${sym}|${b.dataset.kind}`] = now;
      saveAlloc(s);
      hooks.render();
      return;
    }
    if (kind === "lad") {
      const price = Number(b.dataset.px);
      const qty = Number(b.dataset.qty);
      const n = b.dataset.n;
      if (!(price > 0) || !(qty > 0) || !n) return;
      return mutate(sym, (st) => n === "hard" ? userAction(st, "stop-set", { price, qty }, now, date) : userAction(st, "ladder-set", { n, price, qty }, now, date)); // prettier-ignore
    }
    if (kind === "rescue") {
      const price = Number(b.dataset.px);
      const qty = Number(b.dataset.qty);
      const base = Number(b.dataset.base);
      if (!(price > 0) || !(qty > 0) || !(base > 0)) return;
      return mutate(sym, (st) => userAction(st, "rescue", { price, qty, base }, now, date));
    }
    if (kind === "lad-clear") {
      const n = b.dataset.n;
      return mutate(sym, (st) => n === "hard" ? userAction(st, "stop-clear", {}, now, date) : userAction(st, "ladder-clear", { n }, now, date)); // prettier-ignore
    }
    if (["stop-hit", "stop-ok", "stop-cancel", "drop"].includes(kind))
      return mutate(sym, (st) => userAction(st, kind, {}, now, date));
    if (kind === "ext-attr" || kind === "ext-ref") {
      const r = state.valuation?.rows?.find((x) => x.sym === sym);
      return mutate(sym, (st) => resolveExternal(st, kind === "ext-attr" ? "attr" : "ref", r?.qty, r?.price, now, date)); // prettier-ignore
    }
    if (kind === "step") {
      const i = Number(b.dataset.i);
      mutate(sym, (st) => {
        let s = st;
        let pend = s.pend && ["aprovada", "informada"].includes(s.pend.status) ? s.pend : null;
        const a = pend ?? actionFor(sym);
        if (!a) return s;
        const kinds = pend?.kinds ?? stepKinds(a);
        const k = kinds[i];
        const steps = a.steps?.length ? a.steps : null;
        if (a.side === "sell" || a.side === "buy") {
          if (!pend) {
            s = userAction(
              s,
              "pend",
              { ...a, kind: a.side, act: a.kind, kinds, done: [] },
              now,
              date,
            );
            pend = s.pend;
          }
          if (k === "cancel") s = userAction(s, "stop-cancel", {}, now, date);
          if (k === "sell" || k === "buy") s = userAction(s, "informed", {}, now, date);
          if (k === "restop") s = userAction(s, "stop-set", { price: a.stopPrice, qty: a.restopQty }, now, date); // prettier-ignore
          const done = [...new Set([...(s.pend?.done ?? []), i])];
          s = { ...s, pend: { ...s.pend, done } };
          if (steps && done.length >= steps.length && s.pend.status === "aprovada") s = userAction(s, "informed", {}, now, date); // prettier-ignore
          return s;
        }
        // ações de stop (colocar / ajustar / sem proteção)
        if (k === "cancel") return userAction(s, "stop-cancel", {}, now, date);
        return userAction(s, "stop-set", { price: a.price, qty: a.qty }, now, date);
      });
    }
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest?.("form[data-alloc-form]");
    if (!f) return;
    e.preventDefault();
    const price = Number(f.price.value);
    const qty = Number(f.qty.value);
    if (!(price > 0) || !(qty > 0)) return;
    const now = Date.now();
    mutate(f.dataset.allocForm, (st) => userAction(st, "stop-set", { price, qty }, now, nyClock(now).date)); // prettier-ignore
  });
  document.addEventListener("change", (e) => {
    const lf = e.target.closest?.("input[data-alloc-loss]");
    if (lf) {
      const x = Number(lf.value);
      return mutate(lf.dataset.asym, (st) => userAction(st, "loss-set", { L: lf.value === "" || !fin(x) ? null : x / 100 })); // prettier-ignore
    }
    const t = e.target.closest?.("input[data-alloc-par]");
    if (!t) return;
    const k = t.dataset.allocPar;
    const s = loadAlloc();
    const par = { ...(s.cfg?.params ?? {}) };
    if (k === "recompose") par.recompose = t.checked;
    else {
      const def = PARAMS.find((p) => p[0] === k);
      const x = Number(t.value);
      if (t.value === "" || !fin(x) || x <= 0) delete par[k];
      else par[k] = x / (def?.[4] ?? 1);
    }
    s.cfg = { ...(s.cfg ?? {}), params: par };
    saveAlloc(s);
    lastTrack = 0;
    hooks.render();
  });
}
