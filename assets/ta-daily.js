// Motor de sinais, análise diária (swing): placar, backtest do próprio ativo e veredito. Funções puras.
import * as T from "./ta.js";
import { num, pct, pctU } from "./format.js";
import { fmtR, simulateR, tradeStats } from "./edge.js";
import { buildPlan, summarize, verdictOf, vote } from "./ta-signals-base.js";

const { clamp, isNum } = T;

// ───────────────────────── análise diária (swing) ─────────────────────────

/** Calcula todos os indicadores diários de uma vez (reaproveitado pelo placar de qualquer dia). */
export function prepareDaily(bars) {
  const { h, l, c, v } = bars;
  const vol = !bars.closeOnly && T.hasVolume(v);
  return {
    bars,
    n: c.length,
    vol,
    sma20: T.sma(c, 20),
    sma50: T.sma(c, 50),
    sma200: T.sma(c, 200),
    ema9: T.ema(c, 9),
    ema21: T.ema(c, 21),
    rsi: T.rsi(c),
    macd: T.macd(c),
    bb: T.bollinger(c),
    st: T.stochastic(h, l, c),
    atr: T.atr(h, l, c),
    adx: T.adx(h, l, c),
    obv: vol ? T.obv(c, v) : null,
    cmf: vol ? T.cmf(h, l, c, v) : null,
    mfi: vol ? T.mfi(h, l, c, v) : null,
    vavg: vol ? T.avgVolumePrior(v, 20) : null,
    roc20: T.roc(c, 20),
    hi20: T.highest(h, 20),
    lo20: T.lowest(l, 20),
  };
}

/** Estrutura (pivôs, níveis, Fibonacci, divergência) usando só os dados até a barra i. */
function structureAt(P, i) {
  const from = Math.max(0, i - 160);
  const { h, l } = P.bars;
  const sw = T.swings(h.slice(from, i + 1), l.slice(from, i + 1), 3).map((s) => ({
    ...s,
    i: s.i + from,
  }));
  const price = P.bars.c[i];
  const tol = Math.max(0.6 * (P.atr[i] ?? 0), 0.004 * price);
  const lv = T.levels(sw, price, tol);
  return {
    sw,
    dow: T.dowStructure(sw),
    levels: lv,
    fib: T.fibonacci(sw, price),
    div: T.divergence(sw, P.rsi, i + 1),
  };
}

/** Rank percentil (0 a 1) da largura das bandas hoje contra as últimas 126 barras: perto de 0 = "mola comprimida". */
function bwRank(bw, i, win = 126) {
  const x = bw[i];
  let n = 0;
  let below = 0;
  for (let j = Math.max(0, i - win); j < i; j++) {
    if (!isNum(bw[j])) continue;
    n++;
    if (bw[j] < x) below++;
  }
  return n >= 30 ? below / n : null;
}

/**
 * Placar do dia i (por padrão, o último). Retorna votos, categorias, veredito, timing e plano.
 * @param partialLast true se a última barra (hoje) ainda está em formação: o volume dela não vira sinal.
 */
/** Valores comuns a todas as regras do diário num pregão `i`; null se faltarem dados mínimos. */
function dailyContext(P, i, partialLast) {
  const { bars } = P;
  const c = bars.c[i];
  const atr = P.atr[i];
  if (!isNum(atr) || !isNum(P.sma50[i]) || !isNum(P.rsi[i])) return null;
  const st = structureAt(P, i);
  const adxV = P.adx.adx[i];
  const pdi = P.adx.pdi[i];
  const mdi = P.adx.mdi[i];
  const trending = isNum(adxV) && adxV >= 25;
  const trendDir = isNum(pdi) ? Math.sign(pdi - mdi) : 0;
  const r = P.rsi[i];
  const sup = st.levels.supports;
  const res = st.levels.resistances;
  const nearS = sup[0] && (c - sup[0].price) / atr < 0.8 ? sup[0] : null;
  const nearR = res[0] && (res[0].price - c) / atr < 0.8 ? res[0] : null;
  return {
    P,
    i,
    bars,
    c,
    atr,
    st,
    adxV,
    pdi,
    mdi,
    trending,
    trendDir,
    r,
    sup,
    res,
    nearS,
    nearR,
    partialLast,
  };
}

/** Tendência: médias, MACD, ADX e estrutura de Dow. */
function trendVotes(k) {
  const { P, i, c, st, adxV, trendDir } = k;
  const votes = [];
  const s50 = P.sma50[i];
  votes.push(
    vote("tendencia", "sma50", c > s50 ? 1 : -1, 10,
      c > s50 ? "Preço acima da média de 50 dias" : "Preço abaixo da média de 50 dias",
      c > s50
        ? `O preço (${num(c)}) está acima da média dos últimos 50 pregões (${num(s50)}). Quem comprou nos últimos 2 meses está, em média, no lucro: sinal de força.`
        : `O preço (${num(c)}) está abaixo da média dos últimos 50 pregões (${num(s50)}). Quem comprou nos últimos 2 meses está, em média, no prejuízo: sinal de fraqueza.`,
      "sma"),
  ); // prettier-ignore
  const s200 = P.sma200[i];
  if (isNum(s200)) {
    votes.push(
      vote("tendencia", "sma200", c > s200 ? 1 : -1, 10,
        c > s200 ? "Acima da média de 200 dias (tendência maior de alta)" : "Abaixo da média de 200 dias (tendência maior de baixa)",
        c > s200
          ? `A média de 200 dias (${num(s200)}) é a "linha" entre mercado de alta e de baixa. Estar acima dela favorece quem compra.`
          : `A média de 200 dias (${num(s200)}) é a "linha" entre mercado de alta e de baixa. Estar abaixo dela favorece quem vende; comprar aqui é nadar contra a maré maior.`,
        "sma"),
    ); // prettier-ignore
    const golden = s50 > s200;
    votes.push(
      vote("tendencia", "cross", golden ? 0.8 : -0.8, 5,
        golden ? "Média de 50 acima da de 200 (\"cruz dourada\")" : "Média de 50 abaixo da de 200 (\"cruz da morte\")",
        golden
          ? "A média curta (50 dias) está acima da longa (200 dias): o mercado vem subindo há meses."
          : "A média curta (50 dias) está abaixo da longa (200 dias): o mercado vem caindo há meses.",
        "cross"),
    ); // prettier-ignore
  }
  const m = P.macd;
  if (isNum(m.signal[i])) {
    const above = m.line[i] > m.signal[i];
    const pos = m.line[i] > 0;
    const d = above && pos ? 1 : above ? 0.3 : pos ? -0.3 : -1;
    const fresh = [1, 2, 3].some(
      (k) => isNum(m.hist[i - k]) && Math.sign(m.hist[i - k]) !== Math.sign(m.hist[i]),
    );
    votes.push(
      vote("tendencia", "macd", d, 10,
        d > 0.5 ? "MACD positivo e acima do sinal" : d < -0.5 ? "MACD negativo e abaixo do sinal" : above ? "MACD virou para cima (ainda abaixo de zero)" : "MACD perdendo força (ainda acima de zero)",
        `O MACD compara a velocidade de duas médias. ${above ? "Está acima da linha de sinal: o impulso é de alta" : "Está abaixo da linha de sinal: o impulso é de baixa"}${fresh ? ", e isso mudou nos últimos 3 pregões (cruzamento recente)" : ""}.`,
        "macd"),
    ); // prettier-ignore
  }
  if (isNum(adxV)) {
    const strength = clamp((adxV - 15) / 20, 0, 1);
    votes.push(
      vote("tendencia", "adx", trendDir * strength, 10,
        adxV < 20 ? "Sem tendência clara (mercado lateral)" : trendDir > 0 ? "Tendência de alta com força" : "Tendência de baixa com força",
        adxV < 20
          ? `O ADX está em ${num(adxV, 0)} (abaixo de 20): o preço anda de lado. Nesse cenário, sinais de tendência falham mais; funciona melhor comprar perto do piso e vender perto do teto.`
          : `O ADX está em ${num(adxV, 0)} (${adxV >= 25 ? "tendência forte" : "tendência se formando"}) e os ${trendDir > 0 ? "compradores" : "vendedores"} dominam. Em tendência, o caminho mais provável é seguir o movimento.`,
        "adx"),
    ); // prettier-ignore
  }
  votes.push(
    st.dow.trend === "up"
      ? vote("tendencia", "dow", 1, 10, "Topos e fundos cada vez mais altos", "Cada topo e cada fundo recente ficou acima do anterior: é a definição clássica de tendência de alta (Teoria de Dow).", "dow")
      : st.dow.trend === "down"
        ? vote("tendencia", "dow", -1, 10, "Topos e fundos cada vez mais baixos", "Cada topo e cada fundo recente ficou abaixo do anterior: é a definição clássica de tendência de baixa (Teoria de Dow).", "dow")
        : vote("tendencia", "dow", 0, 10, "Topos e fundos sem direção clara", "Os últimos topos e fundos não seguem um padrão claro de alta nem de baixa.", "dow"),
  ); // prettier-ignore
  return votes;
}

/** Força do movimento: RSI, estocástico e variação em 1 mês. */
function momentumVotes(k) {
  const { P, i, trending, trendDir, r } = k;
  const votes = [];
  {
    let d;
    let t;
    let x;
    if (r > 80)
      [d, t, x] = [
        -0.3,
        "RSI muito alto (esticado)",
        `O RSI está em ${num(r, 0)}: o preço subiu rápido demais. A tendência pode seguir, mas é um péssimo ponto para entrar; o risco de um recuo é alto.`,
      ];
    else if (r > 70)
      [d, t, x] = [
        0.2,
        "RSI alto (forte, mas perto do limite)",
        `O RSI está em ${num(r, 0)}: há força compradora, mas o preço já subiu bastante. Evite entrar com pressa.`,
      ];
    else if (r >= 55)
      [d, t, x] = [
        0.7,
        "RSI saudável (compradores no comando)",
        `O RSI está em ${num(r, 0)}: acima de 55 e abaixo de 70 é a zona típica de uma alta saudável.`,
      ];
    else if (r >= 45)
      [d, t, x] = [0, "RSI neutro", `O RSI está em ${num(r, 0)}: nenhum lado domina.`];
    else if (r >= 30)
      [d, t, x] = [
        -0.5,
        "RSI fraco (vendedores no comando)",
        `O RSI está em ${num(r, 0)}: abaixo de 45 costuma indicar um mercado de baixa ou sem força.`,
      ];
    else
      [d, t, x] = [
        0.3,
        "RSI muito baixo (esticado para baixo)",
        `O RSI está em ${num(r, 0)}: o preço caiu rápido demais. Pode haver um repique, mas é arriscado "pegar faca caindo" sem um sinal de virada.`,
      ];
    votes.push(vote("momentum", "rsi", d, 10, t, x, "rsi"));
  }
  if (isNum(P.st.d[i])) {
    const k = P.st.k[i];
    const d2 = P.st.d[i];
    let d = k > d2 ? 0.3 : -0.3;
    let t = k > d2 ? "Estocástico apontando para cima" : "Estocástico apontando para baixo";
    let x = `O estocástico mede onde o preço fechou dentro da faixa dos últimos 14 dias (${num(k, 0)} de 100). ${k > d2 ? "Está virando para cima" : "Está virando para baixo"}.`;
    if (k < 20 && k > d2)
      [d, t, x] = [
        1,
        "Estocástico saindo da zona de sobrevenda",
        `O estocástico (${num(k, 0)}) estava muito baixo e virou para cima: sinal clássico de repique.`,
      ];
    if (k > 80 && k < d2)
      [d, t, x] = [
        -1,
        "Estocástico saindo da zona de sobrecompra",
        `O estocástico (${num(k, 0)}) estava muito alto e virou para baixo: sinal clássico de recuo.`,
      ];
    if (trending && Math.sign(d) !== trendDir) d *= 0.4; // em tendência forte, oscilador contra a tendência pesa menos
    votes.push(vote("momentum", "stoch", d, 5, t, x, "stoch"));
  }
  if (isNum(P.roc20[i])) {
    const x = P.roc20[i];
    votes.push(
      vote("momentum", "roc", x / 0.08, 5,
        x >= 0 ? `Subiu ${pct(x)} em 1 mês` : `Caiu ${pctU(x)} em 1 mês`,
        `Variação dos últimos 20 pregões: ${pct(x)}. Ativos que sobem (ou caem) tendem a continuar na mesma direção no curto prazo (momentum).`,
        "roc"),
    ); // prettier-ignore
  }
  return votes;
}

/** Esticado ou calmo: bandas de Bollinger e distância da média de 20 dias. */
function volatilityVotes(k) {
  const { P, i, c, atr, trending, trendDir } = k;
  const votes = [];
  const bb = P.bb;
  if (isNum(bb.pctB[i])) {
    const pb = bb.pctB[i];
    const rank = bwRank(bb.bw, i);
    let d = (pb - 0.5) * 0.4;
    let t = "Preço no meio das bandas de Bollinger";
    let x = `As bandas de Bollinger mostram a faixa "normal" do preço. Ele está ${pb > 0.5 ? "na metade de cima" : "na metade de baixo"} dessa faixa: nada fora do comum.`;
    if (pb > 1) {
      if (trending && trendDir > 0)
        [d, t, x] = [
          0.4,
          "Preço colado na banda de cima, em tendência forte",
          'Em tendência forte, o preço pode "andar" na banda de cima por semanas. É sinal de força, não de topo.',
        ];
      else
        [d, t, x] = [
          -0.7,
          "Preço acima da banda de cima (esticado)",
          "O preço saiu da faixa normal para cima sem uma tendência forte por trás. Costuma voltar para a média: risco de recuo.",
        ];
    } else if (pb < 0) {
      if (trending && trendDir < 0)
        [d, t, x] = [
          -0.4,
          "Preço colado na banda de baixo, em tendência de baixa",
          'Em tendência de baixa forte, o preço pode "andar" na banda de baixo. É sinal de fraqueza, não de fundo.',
        ];
      else
        [d, t, x] = [
          0.7,
          "Preço abaixo da banda de baixo (esticado)",
          "O preço saiu da faixa normal para baixo sem uma tendência de baixa forte. Costuma voltar para a média: chance de repique.",
        ];
    }
    if (rank != null && rank <= 0.1) {
      d *= 0.5;
      t = `Mola comprimida (volatilidade mínima do semestre). ${t}`;
      x +=
        " Além disso, as bandas estão muito estreitas: costuma vir um movimento forte, mas a direção só aparece quando o preço romper uma das bandas.";
    }
    votes.push(vote("volatilidade", "bollinger", d, 8, t, x, "bollinger"));
  }
  if (isNum(P.sma20[i])) {
    const ext = (c - P.sma20[i]) / atr;
    const d = ext > 3 ? -0.6 : ext < -3 ? 0.4 : 0;
    votes.push(
      vote("volatilidade", "extensao", d, 7,
        ext > 3 ? "Muito longe da média de 20 dias (esticado para cima)" : ext < -3 ? "Muito longe da média de 20 dias (esticado para baixo)" : "Perto da média de 20 dias (sem esticar)",
        `O preço está a ${num(Math.abs(ext), 1)} "oscilações normais" (ATR) ${ext >= 0 ? "acima" : "abaixo"} da média de 20 dias. ${Math.abs(ext) > 3 ? "Quando o preço se afasta tanto, o elástico costuma puxar de volta." : "Distância normal: sem esticar."}`,
        "atr"),
    ); // prettier-ignore
  }
  return votes;
}

/** Volume: OBV, fluxo de dinheiro (CMF) e volume relativo. */
function volumeVotes(k) {
  const { P, i, bars, partialLast } = k;
  const votes = [];
  if (P.vol && isNum(P.cmf[i]) && i >= 20) {
    const o20 = P.obv[i] - P.obv[i - 20];
    const av = P.vavg[i] * 20;
    const ratio = av ? o20 / av : 0;
    votes.push(
      vote("volume", "obv", ratio * 3, 8,
        ratio > 0.1 ? "Volume maior nos dias de alta (dinheiro entrando)" : ratio < -0.1 ? "Volume maior nos dias de queda (dinheiro saindo)" : "Volume equilibrado entre altas e quedas",
        `O OBV soma o volume nos dias de alta e subtrai nos de queda. Nos últimos 20 pregões, ${ratio > 0.1 ? "os dias de alta tiveram mais negócios: compradores mais convictos" : ratio < -0.1 ? "os dias de queda tiveram mais negócios: vendedores mais convictos" : "não houve diferença relevante"}.`,
        "obv"),
    ); // prettier-ignore
    const cm = P.cmf[i];
    votes.push(
      vote("volume", "cmf", cm / 0.2, 7,
        cm > 0.05 ? "Fechando perto da máxima do dia, com volume (acumulação)" : cm < -0.05 ? "Fechando perto da mínima do dia, com volume (distribuição)" : "Fechamentos sem viés",
        `O Chaikin Money Flow está em ${num(cm, 2)}. ${cm > 0.05 ? "Os fechamentos vêm perto da máxima: compradores levando o jogo" : cm < -0.05 ? "Os fechamentos vêm perto da mínima: vendedores levando o jogo" : "Perto de zero: sem vantagem clara."}`,
        "cmf"),
    ); // prettier-ignore
    const j = partialLast && i === P.n - 1 ? i - 1 : i;
    const rv = P.vavg[j] ? bars.v[j] / P.vavg[j] : 0;
    const ret = bars.c[j] / bars.c[j - 1] - 1;
    const strong = rv >= 1.5 && Math.abs(ret) >= 0.005;
    votes.push(
      vote("volume", "relvol", strong ? Math.sign(ret) * 0.8 : 0, 5,
        strong ? (ret > 0 ? "Alta recente com volume forte" : "Queda recente com volume forte") : "Volume normal no último pregão",
        strong
          ? `No último pregão completo o volume foi ${num(rv, 1)}x a média e o preço ${ret > 0 ? "subiu" : "caiu"} ${pctU(ret)}: movimento com convicção.`
          : `O volume do último pregão completo foi ${num(rv, 1)}x a média: nada fora do comum.`,
        "relvol"),
    ); // prettier-ignore
  }
  return votes;
}

/** Pisos, tetos e padrões: suportes/resistências, rompimento de 4 semanas, candles, divergência e Fibonacci. */
function structureVotes(k) {
  const { P, i, bars, c, atr, st, sup, res, nearS, nearR, partialLast } = k;
  const votes = [];
  {
    let d = 0;
    let t = "Longe de pisos e tetos importantes";
    let x =
      sup[0] || res[0]
        ? `O piso mais próximo está em ${sup[0] ? num(sup[0].price) : "–"} e o teto mais próximo em ${res[0] ? num(res[0].price) : "–"}. O preço está no meio do caminho.`
        : "Sem pisos ou tetos claros no histórico recente.";
    if (nearR)
      [d, t, x] = [
        -0.6,
        "Colado em um teto (resistência)",
        `O preço está encostando em ${num(nearR.price)}, uma região onde ele já virou para baixo ${nearR.touches} vez(es). Ali costuma haver vendedores esperando.`,
      ];
    if (nearS)
      [d, t, x] = [
        0.6,
        "Perto de um piso (suporte)",
        `O preço está perto de ${num(nearS.price)}, uma região onde ele já virou para cima ${nearS.touches} vez(es). Ali costuma haver compradores esperando; se o piso romper, a ideia de compra falha.`,
      ];
    votes.push(vote("estrutura", "sr", d, 10, t, x, "sr"));
  }
  if (i >= 21) {
    const prevHi = T.highest(bars.h.slice(i - 20, i), 20).at(-1);
    const prevLo = T.lowest(bars.l.slice(i - 20, i), 20).at(-1);
    const rvOk =
      P.vol && P.vavg[i] && bars.v[i] / P.vavg[i] >= 1.2 && !(partialLast && i === P.n - 1);
    let d = 0;
    let t = "Dentro da faixa das últimas 4 semanas";
    let x = `O preço está entre a mínima (${num(prevLo)}) e a máxima (${num(prevHi)}) das últimas 4 semanas.`;
    if (c > prevHi)
      [d, t, x] = [
        rvOk ? 1 : 0.7,
        "Rompeu a máxima das últimas 4 semanas",
        `O preço fechou acima de ${num(prevHi)}, a máxima das últimas 4 semanas${rvOk ? ", com volume acima da média (rompimento confirmado)" : " (sem volume forte: confirme antes de confiar)"}.`,
      ];
    if (c < prevLo)
      [d, t, x] = [
        rvOk ? -1 : -0.7,
        "Perdeu a mínima das últimas 4 semanas",
        `O preço fechou abaixo de ${num(prevLo)}, a mínima das últimas 4 semanas${rvOk ? ", com volume acima da média" : " (sem volume forte)"}.`,
      ];
    votes.push(vote("estrutura", "donchian", d, 8, t, x, "donchian"));
  }
  const pats = [i, i - 1]
    .flatMap((j) => T.candlePatterns(bars, j, atr).map((p) => ({ ...p, ago: i - j })))
    .filter((p) => p.dir !== 0 && !bars.closeOnly);
  if (!bars.closeOnly) {
    const p = pats[0];
    const atLevel = (p?.dir > 0 && nearS) || (p?.dir < 0 && nearR);
    votes.push(
      p
        ? vote("estrutura", "candle", p.dir * (atLevel ? 1 : 0.5), 6,
            `Padrão de candle: ${p.name}${atLevel ? " em piso/teto" : ""}`,
            `Apareceu o padrão "${p.name}" ${p.ago ? "no pregão anterior" : "hoje"}, que sugere ${p.dir > 0 ? "virada para cima" : "virada para baixo"}. ${atLevel ? "Como ocorreu num piso/teto importante, pesa mais." : "Longe de pisos e tetos, candles isolados acertam pouco (perto de 55%); por isso o peso é menor."}`,
            "candle")
        : vote("estrutura", "candle", 0, 6, "Sem padrão de candle relevante", "Nenhum padrão clássico de virada nos últimos 2 pregões.", "candle"),
    ); // prettier-ignore
  }
  votes.push(
    st.div.bullish
      ? vote("estrutura", "divergence", 0.9, 8, "Divergência de alta no RSI", "O preço fez um fundo mais baixo, mas o RSI fez um fundo mais alto: a pressão vendedora está acabando. Sinal clássico de virada para cima.", "divergence")
      : st.div.bearish
        ? vote("estrutura", "divergence", -0.9, 8, "Divergência de baixa no RSI", "O preço fez um topo mais alto, mas o RSI fez um topo mais baixo: a alta está perdendo fôlego. Sinal clássico de virada para baixo.", "divergence")
        : vote("estrutura", "divergence", 0, 8, "Sem divergência entre preço e RSI", "Preço e RSI estão andando juntos: nenhum aviso de enfraquecimento.", "divergence"),
  ); // prettier-ignore
  if (st.fib) {
    const f = st.fib;
    const inZone = f.retr >= 0.34 && f.retr <= 0.66;
    const turning = f.dir === "up" ? c > bars.c[i - 1] : c < bars.c[i - 1];
    votes.push(
      vote("estrutura", "fib", inZone && turning ? (f.dir === "up" ? 0.7 : -0.7) : 0, 5,
        inZone ? (f.dir === "up" ? "Recuo na zona de Fibonacci de uma alta" : "Repique na zona de Fibonacci de uma queda") : "Fora da zona clássica de Fibonacci",
        inZone
          ? `O preço devolveu ${num(f.retr * 100, 0)}% da última ${f.dir === "up" ? "alta" : "queda"}. Entre 38% e 62% é onde os recuos "saudáveis" costumam terminar${turning ? " e o preço já está virando a favor da tendência" : ", mas ainda não virou"}.`
          : `O preço devolveu ${num(f.retr * 100, 0)}% da última ${f.dir === "up" ? "alta" : "queda"}: fora da zona clássica (38% a 62%).`,
        "fib"),
    ); // prettier-ignore
  }
  return { votes, pats };
}

/** Timing: o ativo é bom, mas é um bom momento de entrar? Devolve { status, text, zone }. */
function timingOf(k, votes, dir) {
  const { P, i, c, atr, r, sup, res, nearS, nearR } = k;
  const bb = P.bb;
  const ext = isNum(P.sma20[i]) ? (c - P.sma20[i]) / atr : 0;
  const overheated = r > 75 || ext > 2.5 || (isNum(bb.pctB[i]) && bb.pctB[i] > 1);
  const oversold = r < 28 || ext < -2.5 || (isNum(bb.pctB[i]) && bb.pctB[i] < 0);
  const brokeUp = votes.find((v) => v.id === "donchian")?.dir > 0.6;
  const pullbackTo = Math.max(
    ...[P.ema21[i], sup[0]?.price].filter((x) => isNum(x) && x < c),
    c - 1.5 * atr,
  );
  const bounceTo = Math.min(
    ...[P.ema21[i], res[0]?.price].filter((x) => isNum(x) && x > c),
    c + 1.5 * atr,
  );
  let timing = {
    status: "none",
    text: "Sem ideia de entrada: o placar está equilibrado.",
    zone: null,
  };
  if (dir > 0) {
    if (brokeUp && !overheated)
      timing = {
        status: "enter",
        text: "Entrada por rompimento: o preço passou da máxima de 4 semanas. Se for entrar, entre perto daqui e use a regra de saída abaixo.",
        zone: null,
      };
    else if (overheated || nearR)
      timing = {
        status: "wait",
        text: `O ativo está bom, mas o preço está esticado ou colado num teto. Espere um recuo até perto de ${num(pullbackTo)} para entrar com risco menor.`,
        zone: [pullbackTo, pullbackTo + 0.5 * atr],
      };
    else
      timing = {
        status: "enter",
        text: "O preço está numa zona razoável para entrar (não está esticado nem colado num teto).",
        zone: null,
      };
  } else if (dir < 0) {
    if (oversold || nearS)
      timing = {
        status: "wait",
        text: `A tendência é ruim, mas o preço já caiu muito ou está num piso. Vender agora é "vender no fundo": espere um repique até perto de ${num(bounceTo)}.`,
        zone: [bounceTo - 0.5 * atr, bounceTo],
      };
    else
      timing = {
        status: "enter",
        text: "Se já tem o ativo, é momento de reduzir. Se não tem, evite comprar.",
        zone: null,
      };
  }
  return timing;
}

export function scoreDailyAt(P, i = P.n - 1, { partialLast = false } = {}) {
  const k = dailyContext(P, i, partialLast);
  if (!k) return null;
  const { c, atr, st, adxV, pdi, mdi, r, sup, res } = k;
  const { votes: structure, pats } = structureVotes(k);
  const votes = [
    ...trendVotes(k),
    ...momentumVotes(k),
    ...volatilityVotes(k),
    ...volumeVotes(k),
    ...structure,
  ];
  const sum = summarize(votes);
  const verdict = verdictOf(sum.score);
  const dir = sum.score >= 20 ? 1 : sum.score <= -20 ? -1 : 0;

  const timing = timingOf(k, votes, dir);

  let plan = null;
  if (dir !== 0) {
    const entryPrice = timing.status === "wait" ? (timing.zone[0] + timing.zone[1]) / 2 : c;
    plan = buildPlan({
      dir,
      price: entryPrice,
      unit: atr,
      supports: sup.map((s) => s.price),
      resistances: res.map((s) => s.price),
      stopMin: 1.2,
      stopMax: 3,
    });
  }

  const m = P.macd;
  const bb = P.bb;
  return {
    i,
    price: c,
    atr,
    votes,
    ...sum,
    verdict,
    dir,
    timing,
    plan,
    struct: st,
    patterns: pats,
    ind: {
      rsi: r, adx: adxV, pdi, mdi, macd: m.line[i], macdSignal: m.signal[i], hist: m.hist[i],
      sma20: P.sma20[i], sma50: P.sma50[i], sma200: P.sma200[i], ema21: P.ema21[i], pctB: bb.pctB[i],
      stochK: P.st.k[i], cmf: P.cmf?.[i] ?? null, mfi: P.mfi?.[i] ?? null,
    }, // prettier-ignore
  };
}

/**
 * Quanto esse tipo de sinal já funcionou neste ativo: para cada dia com placar de compra (>= +20) ou
 * de venda (<= -20), olha o retorno `h` pregões depois. Sinais com menos de h pregões entre si não se repetem
 * (evita contar o mesmo movimento várias vezes). Resultado é histórico, não promessa.
 */
export function backtestDaily(P, { h = 5, start = 210 } = {}) {
  const c = P.bars.c;
  const buys = [];
  const sells = [];
  const all = [];
  let blockBuy = -1;
  let blockSell = -1;
  const buyIdx = [];
  const sellIdx = [];
  for (let i = Math.max(start, 60); i < P.n - h; i++) {
    const fwd = c[i + h] / c[i] - 1;
    all.push(fwd);
    const a = scoreDailyAt(P, i);
    if (!a) continue;
    if (a.score >= 20) buyIdx.push(i);
    else if (a.score <= -20) sellIdx.push(i);
    if (a.score >= 20 && i > blockBuy) {
      buys.push(fwd);
      blockBuy = i + h - 1;
    } else if (a.score <= -20 && i > blockSell) {
      sells.push(fwd);
      blockSell = i + h - 1;
    }
  }
  // Trades simulados em R (lição 13): abertura seguinte, stop 2,5 ATR, saída em 20 pregões, custo por perna.
  const buyR = tradeStats(simulateR(P.bars, buyIdx, P.atr, { dir: 1 }));
  const sellR = tradeStats(simulateR(P.bars, sellIdx, P.atr, { dir: -1 }));
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  return {
    h,
    days: all.length,
    base: avg(all),
    buy: {
      n: buys.length,
      avg: avg(buys),
      hit: buys.length ? buys.filter((x) => x > 0).length / buys.length : null,
    },
    sell: {
      n: sells.length,
      avg: avg(sells),
      hit: sells.length ? sells.filter((x) => x < 0).length / sells.length : null,
    },
    buyR,
    sellR,
  };
}

/** Texto simples do histórico do sinal para a direção atual (1 compra, -1 venda). */
export function backtestText(bt, dir) {
  if (!bt || !dir) return null;
  const s = dir > 0 ? bt.buy : bt.sell;
  if (!s.n)
    return `Nos últimos ${bt.days} pregões, este ativo não teve um sinal parecido para comparar.`;
  const word = dir > 0 ? "compra" : "venda";
  const good = dir > 0 ? "subiu" : "caiu";
  const few = s.n < 8 ? " São poucos casos: não dá para confiar muito neste número." : "";
  const edge = dir > 0 ? s.avg - bt.base : bt.base - s.avg;
  const r = dir > 0 ? bt.buyR : bt.sellR;
  const rTxt = r?.n
    ? ` Simulando operações de verdade (entrada na abertura seguinte, stop de 2,5 ATR, saída em 20 pregões, custos incluídos): ${r.n} operações, acerto de ${Math.round(r.winRate * 100)}% (precisa de ${r.breakeven != null ? Math.round(r.breakeven * 100) : "–"}% para empatar), expectativa de ${fmtR(r.expectancy)} por operação${r.profitFactor != null && Number.isFinite(r.profitFactor) ? `, profit factor ${num(r.profitFactor, 2)}` : ""}.`
    : "";
  return `Nos últimos ${bt.days} pregões, as ${s.n} vezes em que o placar deu sinal de ${word} neste ativo, o preço ${good} em ${Math.round(s.hit * 100)}% dos casos nos ${bt.h} pregões seguintes (variação média ${pct(s.avg)}; num dia qualquer foi ${pct(bt.base)}). ${edge > 0.002 ? "Foi melhor do que um dia qualquer." : "Não foi melhor do que um dia qualquer."}${few}${rTxt}`;
}

/** Prepara e pontua um ativo diário de uma vez. */
export function analyzeDaily(bars, opts = {}) {
  const P = prepareDaily(bars);
  const a = scoreDailyAt(P, P.n - 1, opts);
  if (!a) return null;
  return { P, ...a };
}
