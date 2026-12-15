// Decisão por posição = IFR + velas (14/12/2026, pedido do usuário: "mesclar o IFR com a análise de velas para que
// cada posição responda em tempo real: vender ou comprar"). Puro (sem DOM). Modo sombra: regras escritas à mão,
// SEM backtest; os estudos do app reprovaram como previsão os sinais do IFR, a nota ≥ 70 e os padrões de vela
// (docs/ESTUDO-ENTRADA-ALVO.md, docs/ESTUDO-CANDLES-REVERSAO.md). O que esta decisão promete é COERÊNCIA (os dois
// motores dizendo a mesma coisa numa frase só) e DISCIPLINA de saída (risco primeiro), não vantagem.
//
// REGRAS REGISTRADAS (14/12/2026; não reajustar pelo resultado):
// 1. Três pilares, cada um de UMA pergunta:
//    TENDÊNCIA (para onde vai nas próximas horas?) = votos de 3 fontes independentes:
//      a) faixa do IFR 15 min (Cardwell/Brown, ifr-decide.js): alta +1, baixa −1, transição/sem faixa 0;
//      b) velas de 60 + 30 min (mtfa.js signalOf, velas fechadas): soma > 0,4 → +1, < −0,4 → −1, senão 0;
//      c) tendência curta (ifr-trend.js, 3 h de 5 min; único sinal com habilidade medida): alta +1, baixa −1.
//      Direção = +1/−1 com ≥ 2 votos a favor e nenhum contra; senão 0. Menos de 2 fontes com leitura = SEM LEITURA.
//    AGORA (o momento ajuda?) = vela de 5 min fechada (signalOf m5) + IFR 5 min virando (recuo na alta / repique na
//      baixa, ifr-decide.js) + lado da VWAP do dia + preço ao vivo caindo (rsi-live.js liveMove).
//      +1 = vela 5 min compradora (≥ 0,5) e preço não caindo; −1 = vela 5 min vendedora (≤ −0,5) ou preço caindo
//      com a vela não compradora; 0 = resto. "Recuo na alta" (IFR) conta +1 quando a vela 5 min não é vendedora.
//      Esticado = alta ≥ 1 ATR em 30 min (liveMove.late) OU preço ≥ 2 ATR acima da VWAP OU IFR 5 min ≥ 70.
//    RISCO (precedência, a primeira que valer ganha — exit-manager):
//      R1 preço ≤ limite de perda do principal (alloc-engine) → VENDER (zerar ou stop de resgate);
//      R2 vela de 5 min FECHADA ≤ stop do dia (ifr-stop.js, k × ATR de 5 min abaixo da máxima da sessão) → só trava
//         COMPRAR MAIS (15/12/2026: na 1ª conferência disparava em 6 de 8 posições num dia comum de recuo; stop de
//         2 ATR de 5 min é de day trade, não de posição — ESTUDO-IFR-NOTA: ~94% das saídas no stop);
//      R3 queda forte da carteira (ifr-rank.js strongDown) → REDUZIR no mínimo;
//      R4 limite de perda do dia batido (aba P&L) → COMPRAR MAIS vira MANTER ("pare por hoje").
//      R1 e R3 são urgentes (trocam na hora); R2 e R4 só travam compra.
// 2. Matriz Tendência × Agora (sem risco disparado):
//      +1/+1 COMPRAR MAIS se o IFR não manda proteger, nota de entrada ≥ 55, sem esticar, sem preço caindo, dados
//            frescos; senão MANTER com o motivo do bloqueio;
//      +1/0  MANTER;  +1/−1 MANTER (recuo dentro da alta: só o stop protege);
//       0/+1 MANTER (não aumentar);  0/0 MANTER;  0/−1 REDUZIR;
//      −1/+1 REDUZIR (use o repique); −1/0 REDUZIR;  −1/−1 VENDER.
// 3. Sem venda a descoberto (BTG): VENDER = zerar a posição; REDUZIR = vender parte (sugestão 1/3 a 1/2) ou subir
//    o stop. O app não envia ordens.
// 4. Histerese: decisão nova sem risco só vale depois de 2 barras de 5 min fechadas DIFERENTES com ela (como o
//    "O que fazer" do IFR); decisão por risco vale na hora. A memória é do aparelho (sessão), por ativo.

export const POS_CFG = Object.freeze({
  bigCut: 0.4, // soma das velas 60 + 30 min para votar
  nowCut: 0.5, // vela de 5 min para o "agora"
  minBuy: 55, // nota de entrada mínima para comprar mais (= DECIDE_CFG.minBuy)
  vwapK: 2, // ATR acima da VWAP = esticado
  hiIfr: 70, // IFR 5 min ≥ 70 = esticado
  hold: 2, // barras fechadas seguidas para trocar a decisão (histerese)
});

/** Decisões: rótulo curto, tom de cor (mesmo do app: up/down/wait/dim) e ordem de urgência (0 = mais urgente). */
export const POS_KEYS = Object.freeze({
  sell: { label: "Vender", tone: "down", rank: 0 },
  trim: { label: "Reduzir", tone: "wait", rank: 1 },
  add: { label: "Comprar mais", tone: "up", rank: 2 },
  hold: { label: "Manter", tone: "dim", rank: 3 },
  none: { label: "Sem leitura", tone: "na", rank: 4 },
});

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const usd = (x) => (fin(x) ? `US$ ${x.toFixed(2)}` : "–");

/** Pilar TENDÊNCIA: votos (−1/0/+1 ou null = sem leitura) e direção. */
export function trendPillar({ band, sig, tr }, cfg = POS_CFG) {
  const votes = [];
  const bk = band?.key;
  votes.push({
    src: "IFR",
    k: "Faixa do IFR 15 min",
    v: bk === "up" ? 1 : bk === "down" ? -1 : bk ? 0 : null,
    txt: bk === "up" ? "faixa de alta" : bk === "down" ? "faixa de baixa" : bk ? "em transição" : "sem leitura", // prettier-ignore
  });
  const big = [sig?.m60, sig?.m30].filter(fin);
  const s = big.reduce((a, b) => a + b, 0);
  votes.push({
    src: "Velas",
    k: "Velas 60 e 30 min",
    v: big.length ? (s > cfg.bigCut ? 1 : s < -cfg.bigCut ? -1 : 0) : null,
    txt: !big.length ? "sem leitura" : s > cfg.bigCut ? "compradores" : s < -cfg.bigCut ? "vendedores" : "indefinidas", // prettier-ignore
  });
  const tk = tr?.key;
  votes.push({
    src: "IFR",
    k: "Tendência curta (3 h)",
    v: tk === "up" ? 1 : tk === "down" ? -1 : tk === "rev" || tk === "none" ? 0 : null,
    txt: tk === "up" ? "alta" : tk === "down" ? "baixa" : tk === "rev" ? "vai e volta" : tk === "none" ? "sem tendência" : "aguardando 3 h de pregão", // prettier-ignore
  });
  const known = votes.filter((x) => x.v != null);
  const up = known.filter((x) => x.v > 0).length;
  const dn = known.filter((x) => x.v < 0).length;
  const dir = known.length < 2 ? null : up >= 2 && !dn ? 1 : dn >= 2 && !up ? -1 : 0;
  const n = dir > 0 ? up : dir < 0 ? dn : Math.max(up, dn);
  return { dir, votes, agree: n, of: known.length };
}

/** Pilar AGORA: direção do momento (−1/0/+1 ou null) + esticado. */
export function nowPillar({ sig, band, live, vwap, rsi5, atr }, cfg = POS_CFG) {
  const m5 = fin(sig?.m5) ? sig.m5 : null;
  const falling = !!live?.falling;
  const why = [];
  let dir = null;
  if (m5 != null) {
    dir =
      m5 >= cfg.nowCut && !falling ? 1 : m5 <= -cfg.nowCut || (falling && m5 < cfg.nowCut) ? -1 : 0;
    why.push({ src: "Velas", txt: m5 >= cfg.nowCut ? "vela de 5 min compradora" : m5 <= -cfg.nowCut ? "vela de 5 min vendedora" : "vela de 5 min neutra" }); // prettier-ignore
  }
  if (band?.pull && (m5 == null || m5 > -cfg.nowCut) && !falling) {
    dir = 1;
    why.push({
      src: "IFR",
      txt: `IFR 5 min voltou a ${Math.round(band.r5)} e virou para cima (recuo na alta)`,
    });
  } else if (band?.rally && (m5 == null || m5 < cfg.nowCut)) {
    dir = -1;
    why.push({ src: "IFR", txt: `IFR 5 min subiu a ${Math.round(band.r5)} e virou para baixo (repique na baixa)` }); // prettier-ignore
  }
  if (falling) why.push({ src: "Preço", txt: `preço caindo agora (${(live.d * 100).toFixed(1).replace("-", "−")}% em ~15 min)` }); // prettier-ignore
  if (vwap && fin(vwap.w)) why.push({ src: "Velas", txt: `${vwap.above ? "acima" : "abaixo"} da VWAP do dia (${usd(vwap.w)})` }); // prettier-ignore
  const ifr5 = fin(rsi5) ? rsi5 : null;
  const stretch = [
    live?.late ? "subiu ≥ 1 ATR em 30 min" : null,
    vwap && fin(vwap.distAtr) && vwap.distAtr >= cfg.vwapK ? `${vwap.distAtr.toFixed(1)} ATR acima da VWAP` : null, // prettier-ignore
    ifr5 != null && ifr5 >= cfg.hiIfr ? `IFR 5 min ${Math.round(ifr5)}` : null,
  ].filter(Boolean);
  void atr;
  return { dir, why, falling, stretch };
}

/** Pilar RISCO: a primeira regra que vale (R1..R4) ou null. */
export function riskPillar({ px, close = null, lossStop, dayStop, alarm, pnlStop }) {
  const cx = fin(close) ? close : px; // stop do dia lido no FECHAMENTO da vela de 5 min (evita o ruído do tique)
  if (fin(px) && fin(lossStop) && px <= lossStop)
    return { key: "sell", code: "R1", urgent: true, txt: `Preço ${usd(px)} abaixo do limite de perda do principal (${usd(lossStop)})`, act: "zerar ou pôr o stop de resgate (aba IFR › Stops)" }; // prettier-ignore
  if (fin(cx) && fin(dayStop?.stop) && cx <= dayStop.stop)
    return { key: null, code: "R2", urgent: false, txt: `Vela de 5 min fechou em ${usd(cx)}, abaixo do stop do dia (${usd(dayStop.stop)})`, act: "não aumente; se opera no dia, é a saída do day trade" }; // prettier-ignore
  if (alarm)
    return { key: "trim", code: "R3", urgent: true, txt: "Queda forte: tendência ≤ −50 e momento vendedor no IFR", act: "confira o stop na corretora; sem stop, reduza" }; // prettier-ignore
  if (pnlStop) return { key: null, code: "R4", urgent: false, txt: "Limite de perda do dia batido (aba P&L)", act: "não aumente posição hoje" }; // prettier-ignore
  return null;
}

const MATRIX = {
  "1|1": "add",
  "1|0": "hold",
  "1|-1": "hold",
  "0|1": "hold",
  "0|0": "hold",
  "0|-1": "trim",
  "-1|1": "trim",
  "-1|0": "trim",
  "-1|-1": "sell",
};
const WORST = (a, b) => (POS_KEYS[a].rank <= POS_KEYS[b].rank ? a : b);

/**
 * Decisão de uma posição. `x` = {
 *   ifr: linha do IFR (ifrRow: todo, rank, read, alarm) · tr · band · live (liveMove + px)
 *   sig: classes das velas { m60, m30, m5, m1 } (mtfa.signalOf) · vwap (mtfa.vwapOf) · rsi5 (IFR 5 min das velas)
 *   atr (ATR de 5 min) · px (preço agora) · close (fechamento da última vela de 5 min) · lossStop (limite de perda do principal) · dayStop (suggestStop)
 *   pnlStop (limite de perda do dia batido) · avg (preço médio) }
 * Devolve { key, label, tone, line, plan, trend, now, risk, why[], blocked, urgent }.
 */
export function posDecide(x, cfg = POS_CFG) {
  const trend = trendPillar(x, cfg);
  const nowP = nowPillar({ ...x, rsi5: x.rsi5 ?? x.band?.r5 }, cfg);
  const risk = riskPillar({ px: x.px, close: x.close, lossStop: x.lossStop, dayStop: x.dayStop, alarm: !!x.ifr?.alarm, pnlStop: !!x.pnlStop }); // prettier-ignore
  const stale = !!x.ifr?.read?.stale;
  const why = [...trend.votes.map((v) => ({ src: v.src, txt: `${v.k}: ${v.txt}`, v: v.v })), ...nowP.why.map((w) => ({ ...w, v: null }))]; // prettier-ignore
  const ifrTodo = x.ifr?.todo;
  if (ifrTodo?.label) why.push({ src: "IFR", txt: `O que fazer do IFR: ${ifrTodo.label}${fin(x.ifr?.rank?.score) ? ` · nota ${Math.round(x.ifr.rank.score)}` : ""}`, v: null }); // prettier-ignore
  let key;
  let blocked = null;
  if (trend.dir == null || nowP.dir == null || stale) {
    key = "none";
    blocked = stale ? "dados atrasados" : trend.dir == null ? "faltam leituras de tendência" : "falta a vela de 5 min fechada"; // prettier-ignore
  } else {
    key = MATRIX[`${trend.dir}|${nowP.dir}`];
    if (key === "add") {
      const score = x.ifr?.rank?.score;
      blocked =
        ifrTodo?.tone === "sell"
          ? `o IFR manda proteger (${ifrTodo.label})`
          : !fin(score) || score < cfg.minBuy
            ? `nota de entrada ${fin(score) ? Math.round(score) : "–"} < ${cfg.minBuy}`
            : nowP.stretch.length
              ? `esticado: ${nowP.stretch.join(", ")}`
              : nowP.falling
                ? "preço caindo agora"
                : null;
      if (blocked) key = "hold";
    }
  }
  if (risk?.key && key !== "none") key = WORST(key, risk.key);
  else if (risk?.key) key = risk.key;
  if ((risk?.code === "R4" || risk?.code === "R2") && key === "add") {
    key = "hold";
    blocked = risk.code === "R4" ? "limite de perda do dia batido" : "abaixo do stop do dia";
  }
  const K = POS_KEYS[key];
  const stopTxt = fin(x.dayStop?.stop) ? `stop do dia ${usd(x.dayStop.stop)}` : null;
  const plan = {
    sell: risk?.code === "R1" ? "Zere a posição ou ponha o stop de resgate (aba IFR › Stops)." : "Tendência e momento contra: zere a posição (sem venda a descoberto).", // prettier-ignore
    trim: risk?.urgent ? `${risk.txt}: ${risk.act}.` : trend.dir < 0 ? "Tendência virou contra: venda 1/3 a 1/2 ou suba o stop; use repiques para sair." : "Momento virou contra sem tendência definida: reduza parte ou aperte o stop.", // prettier-ignore
    add: `Tendência e momento a favor; compra só com stop${stopTxt ? ` (${stopTxt})` : ""}.`,
    hold: blocked ? `Mantenha; não aumente: ${blocked}.${stopTxt ? ` Proteção: ${stopTxt}.` : ""}` : trend.dir > 0 && nowP.dir < 0 ? `Recuo dentro da alta: mantenha; só o stop protege${stopTxt ? ` (${stopTxt})` : ""}.` : `Mantenha${stopTxt ? `; proteção: ${stopTxt}` : ""}.`, // prettier-ignore
    none: `Sem leitura suficiente: ${blocked ?? "aguarde as barras"}.`,
  }[key];
  const tTxt = trend.dir == null ? "sem leitura" : trend.dir > 0 ? `alta ${trend.agree}/${trend.of}` : trend.dir < 0 ? `baixa ${trend.agree}/${trend.of}` : "indefinida"; // prettier-ignore
  const nTxt =
    nowP.dir == null
      ? "sem leitura"
      : nowP.dir > 0
        ? "a favor"
        : nowP.dir < 0
          ? "contra"
          : "neutro";
  const line = `Tendência ${tTxt} · agora ${nTxt}${risk ? ` · ${risk.code === "R4" ? "pare por hoje" : risk.urgent ? "risco" : "abaixo do stop do dia"}` : ""}`;
  return { key, label: K.label, tone: K.tone, rank: K.rank, line, plan, trend, now: nowP, risk, why, blocked, urgent: !!risk?.urgent }; // prettier-ignore
}

/**
 * Histerese: a decisão mostrada só troca depois de `cfg.hold` barras de 5 min FECHADAS diferentes com a nova; risco
 * urgente e "sem leitura" trocam na hora. `mem` = { shown, cand, n, bar } por ativo.
 */
export function steadyPos(mem, d, bar, cfg = POS_CFG) {
  const fresh = { shown: d.key, cand: null, n: 0, bar };
  if (!mem?.shown || d.urgent || d.key === "none" || mem.shown === "none" || bar == null) return { show: d, pending: null, mem: fresh }; // prettier-ignore
  if (d.key === mem.shown) return { show: d, pending: null, mem: fresh };
  const n = mem.cand === d.key ? mem.n + (bar !== mem.bar ? 1 : 0) : 1;
  if (n >= cfg.hold) return { show: d, pending: null, mem: fresh };
  const K = POS_KEYS[mem.shown];
  return { show: { ...d, key: mem.shown, label: K.label, tone: K.tone, rank: K.rank, plan: `Sinal novo "${d.label}" em confirmação: vale se a próxima vela de 5 min fechar igual. Por ora, ${K.label.toLowerCase()}.` }, pending: d.label, mem: { shown: mem.shown, cand: d.key, n, bar } }; // prettier-ignore
}
