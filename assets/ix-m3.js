// Motor Intraday V1 — M3: risco da posição comprada (seção 4 da spec). Puro; teste tests/ix-m3.test.js.
//
// Regras (spec V1, 14/12/2026):
// - existe só quando o usuário informa uma posição (qty > 0); independente de M1 e M2 (não recebe estado deles);
// - limite de risco do usuário: avaliado a CADA cotação (passo 0, fora do ciclo), ativo mesmo sem candles, pivô ou
//   tendência. Com cotação: evento imediato com horário intrabar. Só OHLC (nenhuma cotação caiu no candle): evento
//   atribuído ao candle, sem horário intrabar (não prometer o que o OHLC não reproduz);
// - deterioração no fechamento de 1 min (passo 5), regras gravadas em paralelo:
//   (a) close < menor mínima dos 3 min de relógio anteriores (janela completa obrigatória) [HIPÓTESE: 5 min em
//       paralelo, em sombra]; (b) close < último fundo ascendente confirmado (lastAscendingLow da estrutura de 5 min
//       da sessão). Sem fundo ascendente: (b) inativa com flag sem_fundo_ascendente; (a) continua;
// - ETF inverso: alta do subjacente = deterioração para quem está comprado no ETF, dito explicitamente.
//
// De onde vem o limite: o M3 RECEBE o preço-limite pronto e não recalcula a regra da Alocação. No app ele é o
// `pstop` salvo por ativo em advance() (alloc-engine.js) = evalPosition().loss.stop: preço médio (ou base do resgate)
// × (1 − lossMax da posição ou da carteira) + custo de saída por ação. alloc-alerts.js compara `p <= st.pstop`.
// Depois de um resgate (`st.rescue`) a Alocação deixa de avisar o limite: o motor decide se passa null nesse caso.
//
// Casos não especificados (flag caso_nao_especificado + campo `ne`; listados também em snapshot().ne):
// - limite_repetido: o limite dispara UMA vez por instância (= sessão); toques seguintes só contam em
//   snapshot().limitTouches (mesmo critério da Alocação: "não repete no dia");
// - toque_exato: "toca o limite" lido como p <= limite (mesma comparação da Alocação); p = limite leva a flag;
// - fora_do_pregao: cotação de pré/pós-mercado conta para o limite ("a cada cotação"), com flag;
// - segmento_desconhecido: sem sessão e sem `s` reconhecível não dá para saber se a cotação é do pregão regular;
// - limite_ausente: posição sem limite (null) → monitor de limite inativo; deterioração segue normal;
// - limite_ohlc_sem_cotacao: cotações caíram no candle sem tocar o limite, mas a mínima do OHLC tocou. Pelo
//   contrato o limite é da cotação nesse caso: não dispara LIMITE, só registra (sem push);
// - deterioracao_repetida: a deterioração é registrada em TODO fechamento que a satisfaz; `primeira` marca a
//   transição falso → verdadeiro (ou após fechamento não avaliado) e `consecutivos` a sequência. A repetição leva a
//   flag: o motor decide o push (sugestão: só `primeira`).
import { minLow, mkEvent, windowBefore } from "./ix-clock.js";
import { FLAG, IX_CFG } from "./ix-params.js";
import { lastAscendingLow } from "./ix-struct.js";
import { UNDERLYING } from "./mtfa.js";

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const SEGS = new Set(["pre", "regular", "post"]);

const NE_TXT = {
  limite_repetido: "limite tocado de novo na sessão: sem novo evento (dispara uma vez por sessão)",
  toque_exato: "toque exato (preço = limite) tratado como toque",
  fora_do_pregao: "cotação fora do pregão regular contou para o limite",
  segmento_desconhecido: "segmento da cotação desconhecido (sem sessão e sem `s`)",
  limite_ausente: "posição sem limite informado: monitor de limite inativo",
  limite_ohlc_sem_cotacao:
    "mínima do candle tocou o limite, mas as cotações do candle não: limite não disparado",
  deterioracao_repetida: "deterioração repetida em fechamentos seguidos: registrada de novo",
};

/** Percentual em pt-BR com sinal: 1.2 → "+1,20%". */
const pctTxt = (x) =>
  `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(2).replace(".", ",")}%`;

/**
 * M3 de uma posição numa sessão. position = { qty, avg, limit (preço-limite pronto ou null), inverse?, underlying?,
 * sym? }. sym na tabela UNDERLYING do app (mtfa.js) define inverso e subjacente; `inverse` explícito que contradiga a
 * tabela é erro. ses (opcional, de sessionOf) dá o minuto e o segmento da cotação; sem ela vale `s` da cotação.
 * Sem posição (null ou qty ≤ 0) devolve null: o M3 não existe.
 */
export function createM3({ cfg = IX_CFG, position, ses = null }) {
  if (!position || !(position.qty > 0)) return null;
  const { qty, avg, limit = null } = position;
  if (limit !== null && !(fin(limit) && limit > 0))
    throw new TypeError(`M3: limite inválido (${limit}); use null quando não houver limite`);
  const u = position.sym ? UNDERLYING[position.sym] : undefined;
  if (u && typeof position.inverse === "boolean" && position.inverse !== u.inv)
    throw new TypeError(`M3: ${position.sym} é ${u.inv ? "" : "não "}inverso na tabela do app`);
  const inverse = u ? u.inv : position.inverse === true;
  const underlying = position.underlying ?? u?.refs[0] ?? null;
  const posicao = { qty, avg };

  const ne = new Map();
  const noteNe = (caso) => {
    if (!ne.has(caso)) ne.set(caso, { caso, texto: NE_TXT[caso] });
    return NE_TXT[caso];
  };
  if (limit === null) noteNe("limite_ausente");

  let knownSes = ses;
  const quoteMins = new Set(); // início (s/60) de cada minuto com cotação válida: o candle [t−60, t) foi coberto
  const lim = { hit: false, t: null, candleT: null, src: null, px: null, touches: 0, rejected: 0 };
  // última avaliação de cada regra: cond null = não avaliada (janela incompleta / regra inativa)
  const det = {
    a3: { cond: null, level: null, t: null, why: null, consecutivos: 0 },
    a5: { cond: null, level: null, t: null, why: null, consecutivos: 0 },
    b: { active: false, flags: [FLAG.NO_ASC], cond: null, level: null, t: null, consecutivos: 0 },
  };
  let ascLow = null;

  /** Segmento e minuto da sessão da cotação em t: candle [T−60, T) que fecha no minuto m. */
  function placeQuote(t, s) {
    if (knownSes) {
      const k = knownSes.seg ?? "regular";
      if (t < knownSes.openT) return { seg: k === "post" ? "regular" : "pre", min: null };
      if (t >= knownSes.closeT) return { seg: k === "pre" ? "regular" : "post", min: null };
      return { seg: k, min: Math.floor((t - knownSes.openT) / 60) + 1 };
    }
    return { seg: SEGS.has(s) ? s : null, min: null };
  }

  function fire(src, t, min, fields, flags) {
    lim.hit = true;
    lim.src = src;
    lim.t = src === "cotacao" ? t : null;
    lim.candleT = src === "ohlc" ? t : null;
    lim.px = fields.preco ?? fields.minima;
    return mkEvent("M3", src, "LIMITE", t, min, { limite: limit, fonte: src, ...fields, posicao }, flags); // prettier-ignore
  }

  /** Passo 0: cada cotação { p, t (s), s? }. Evento imediato se p <= limite (uma vez por sessão). */
  function onQuote({ p, t, s } = {}) {
    if (!(fin(p) && p > 0 && fin(t))) {
      lim.rejected++;
      return [];
    }
    quoteMins.add(Math.floor(t / 60));
    if (limit === null || p > limit) return [];
    lim.touches++;
    if (lim.hit) {
      noteNe("limite_repetido");
      return [];
    }
    const { seg, min } = placeQuote(t, s);
    const flags = [];
    const nes = [];
    if (p === limit) nes.push(noteNe("toque_exato"));
    if (seg === "pre" || seg === "post") nes.push(noteNe("fora_do_pregao"));
    if (seg === null) nes.push(noteNe("segmento_desconhecido"));
    if (nes.length) flags.push(FLAG.NE);
    const f = { preco: p, horarioIntrabar: t, candle: null, segmento: seg };
    if (nes.length) f.ne = nes.join("; ");
    return [fire("cotacao", t, min, f, flags)];
  }

  /** Limite pelo OHLC do candle que acabou de fechar, quando nenhuma cotação caiu nele. */
  function onBar(ctx) {
    knownSes = knownSes ?? ctx.ses;
    if (limit === null || ctx.bar.l > limit) return [];
    const covered = quoteMins.has(Math.floor((ctx.t - 60) / 60));
    if (covered) {
      if (lim.hit) return [];
      const f = { minima: ctx.bar.l, horarioIntrabar: null, candle: ctx.t, posicao, ne: noteNe("limite_ohlc_sem_cotacao") }; // prettier-ignore
      return [mkEvent("M3", "ohlc", "limite_ohlc_sem_cotacao", ctx.t, ctx.min, { limite: limit, ...f }, [FLAG.NE])]; // prettier-ignore
    }
    lim.touches++;
    if (lim.hit) {
      noteNe("limite_repetido");
      return [];
    }
    const flags = [];
    const f = { preco: null, minima: ctx.bar.l, horarioIntrabar: null, candle: ctx.t, segmento: ctx.ses.seg ?? "regular" }; // prettier-ignore
    if (ctx.bar.l === limit) {
      flags.push(FLAG.NE);
      f.ne = noteNe("toque_exato");
    }
    return [fire("ohlc", ctx.t, ctx.min, f, flags)];
  }

  /** Atualiza o estado de uma regra e devolve { primeira, consecutivos } (cond null = não avaliada). */
  function step(st, cond, level, t) {
    const primeira = cond === true && st.cond !== true;
    st.consecutivos = cond === true ? (primeira ? 1 : st.consecutivos + 1) : 0;
    Object.assign(st, { cond, level, t });
    return { primeira, consecutivos: st.consecutivos };
  }

  /** Regra (a) com janela de n minutos; variante "a3" (V1) ou "a5" (sombra). */
  function ruleA(ctx, n, variant, shadow, out, extraFlags) {
    const st = det[variant];
    const w = windowBefore(ctx.tape, ctx.min, n);
    if (!w.ok) {
      step(st, null, null, ctx.t);
      st.why = w.why;
      if (w.why === "inicio_sessao") return; // regra ainda não elegível: não é falta de dado
      const flags = [FLAG.WIN, ...(w.why === "paralisacao" ? [FLAG.HALT] : [])];
      const regra = `M3 (a): close < menor mínima dos ${n} min anteriores`;
      out.push(mkEvent("M3", variant, "janela_incompleta", ctx.t, ctx.min, { regra, why: w.why, missing: w.missing, shadow, posicao }, flags)); // prettier-ignore
      return;
    }
    st.why = null;
    const level = minLow(w.bars);
    const cond = ctx.bar.c < level;
    const { primeira, consecutivos } = step(st, cond, level, ctx.t);
    if (!cond) return;
    const flags = [...extraFlags];
    const f = { regra: "a", n, nivel: level, close: ctx.bar.c, primeira, consecutivos, shadow, posicao }; // prettier-ignore
    if (!primeira) {
      flags.push(FLAG.NE);
      f.ne = noteNe("deterioracao_repetida");
    }
    out.push(mkEvent("M3", variant, "DETERIORACAO", ctx.t, ctx.min, f, flags));
  }

  /** Passo 5: deterioração no fechamento de 1 min, (a), (a5) em sombra e (b) em paralelo. */
  function deteriorate(ctx) {
    knownSes = knownSes ?? ctx.ses;
    const out = [];
    ascLow = lastAscendingLow(ctx.struct);
    const bFlags = ascLow ? [] : [FLAG.NO_ASC];
    ruleA(ctx, cfg.m3.deterioN, "a3", false, out, bFlags);
    ruleA(ctx, cfg.shadow.deterio5, "a5", true, out, bFlags);
    const b = det.b;
    b.active = !!ascLow;
    b.flags = bFlags;
    if (!ascLow) {
      step(b, null, null, ctx.t);
      return out;
    }
    const cond = ctx.bar.c < ascLow.level;
    const { primeira, consecutivos } = step(b, cond, ascLow.level, ctx.t);
    if (!cond) return out;
    const fundo = { t: ascLow.t, level: ascLow.level, confirmedT: ascLow.confirmedT };
    const f = { regra: "b", nivel: ascLow.level, close: ctx.bar.c, fundo, primeira, consecutivos, shadow: false, posicao }; // prettier-ignore
    const flags = [];
    if (!primeira) {
      flags.push(FLAG.NE);
      f.ne = noteNe("deterioracao_repetida");
    }
    out.push(mkEvent("M3", "b", "DETERIORACAO", ctx.t, ctx.min, f, flags));
    return out;
  }

  /** T53: leitura da variação do subjacente (%, ex. 1.2 = +1,20%) para quem está comprado no ETF. */
  function underlyingText(chgPct) {
    const name = underlying ? `Subjacente ${underlying}` : "Subjacente";
    const tag = inverse ? " (ETF inverso)" : "";
    if (!fin(chgPct)) return `${name}: variação indisponível${tag}`;
    if (chgPct === 0) return `${name} ${pctTxt(0)}: subjacente estável${tag}`;
    const up = chgPct > 0;
    const bad = inverse ? up : !up;
    const eff = bad ? "deterioração para" : "a favor de";
    return `${name} ${pctTxt(chgPct)}: ${up ? "alta" : "queda"} do subjacente = ${eff} quem está comprado no ETF${tag}`; // prettier-ignore
  }

  function snapshot() {
    const pick = (st) => ({ ...st });
    return {
      limit,
      limitActive: limit !== null,
      limitHit: lim.hit,
      limitT: lim.t,
      limitCandleT: lim.candleT,
      limitSrc: lim.src,
      limitPx: lim.px,
      limitTouches: lim.touches,
      quotesRejected: lim.rejected,
      detA: pick(det.a3),
      detA5: pick(det.a5),
      detB: { ...det.b, flags: [...det.b.flags] },
      ascLow: ascLow ? { ...ascLow } : null,
      posicao: { ...posicao },
      inverse,
      underlying,
      ne: [...ne.values()],
    };
  }

  return { onQuote, onBar, deteriorate, underlyingText, snapshot };
}
