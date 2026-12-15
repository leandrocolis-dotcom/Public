// Motor Intraday V1 — M1, alerta de abertura (seções 2, 5, 7 e 8 da spec). Puro; teste tests/ix-m1.test.js.
//
// Contrato com o motor (ix-engine.js), a cada fechamento de 1 min, na ordem da seção 5:
//   invalidate(ctx) → passo 1: invalidação dos alertas anteriores (low estritamente < min_congelada) e avanço das
//                     simulações abertas (entrada na abertura do candle seguinte ao alerta; alvo/stop/horizonte);
//   evaluate(ctx)   → passos 2–3 da seção 2.4: min_anterior = min_corrente; atualiza min_corrente e qualificação;
//                     avalia A/B/D/gradual/C; tentativas; janela_incompleta;
//   finish(ctx)     → fechamento regular: episódios abertos expiram, alertas ativos expiram, simulações abertas viram
//                     tempo_truncado (saída no último fechamento);
//   snapshot()      → episódios, alertas e simulações (serializável), para card e log.
// ctx vem de createCycle(...).next(bar, { openRef, prevClose }) (ix-cycle.js).
// Eventos (kind): ALERTA, SUPRIMIDO, INVALIDADO, EXPIRADO (alerta), SIM (evento entrada | sem_entrada |
// sem_entrada_para_alvo | saida), QUALIFICADO, EPISODIO, janela_incompleta (FLAG.WIN), OBSERVACAO (C),
// OPENING_RANGE, OPEN_REF_ALTERADA, RECUPERACAO_INDEFINIDA. Todo evento tem id único; INVALIDADO e EXPIRADO
// também têm alertId (o que ix-notify.js lê).
//
// Regras (spec V1, 14/12/2026):
// - GAP_BAIXA: open_ref vs prev_close; recuperação = (close − open_ref)/(prev_close − open_ref); alvo = prev_close.
//   QUEDA_POS_ABERTURA: open_ref vs min_corrente; recuperação = (close − min_corrente)/(open_ref − min_corrente);
//   alvo = open_ref. Os dois tipos são episódios separados; nunca escolher o de melhor R/R;
// - choque ≥ 2% qualificável com fechamentos até o minuto 20; novos alertas até o fechamento do minuto 60;
// - A/B/D/gradual exigem os 3 minutos de relógio anteriores (windowBefore): primeiro disparo no 4º minuto;
// - A: close > maior máxima dos 3 anteriores, recuperação ≥ 20%, candle não toca a mínima de referência;
//   B: A após 3 candles sem tocar a mínima (o 3º pode ser o do sinal; toque exato reinicia);
//   D: low < min_anterior, close > maior máxima dos 3 anteriores, recuperação ≥ 20% com a nova mínima;
//   gradual: ≥ 3 candles após a mínima sem tocá-la, recuperação ≥ 20%, sem rompimento (com rompimento = A/B/D);
//   C: só "confirmação em observação", sem push;
// - min_congelada: A/B = min_corrente no fechamento do alerta; D = mínima do candle do alerta. Invalidação = candle
//   posterior com low estritamente < min_congelada. Stop = floorTick(min_congelada − max(1 tick, 0,05 × ATR 1 min));
// - até 2 tentativas por (tipo × variante × timeframe), a 2ª só após invalidar a 1ª; 3º sinal = suprimido;
// - simulação (seção 8): entrada na ABERTURA do candle seguinte; abertura < min_congelada → sem_entrada; entrada ≥
//   alvo → sem_entrada_para_alvo; stop e alvo no mesmo candle → ambiguo (pessimista e otimista); horizonte de 30 min;
//   passou do fechamento → tempo_truncado. Invalidação do padrão NÃO encerra a simulação.
// - nunca preencher preço futuro no evento original: entrada e R realizado saem em eventos SIM posteriores.
// Onde a spec não cobre o caso: flag caso_nao_especificado + campo ne (lista nos comentários "[NE]").
import { IX_CFG, FLAG } from "./ix-params.js";
import { floorTick, haltIn, maxHigh, mkEvent, windowBefore } from "./ix-clock.js";

const TIPOS = ["GAP_BAIXA", "QUEDA_POS_ABERTURA"];
const REGRAS = ["A", "B", "D", "gradual"];
const PUSH = new Set(["A", "B", "D"]); // seção 6: push só de A/B/D (consolidado pelo motor)
const EPS = 1e-9; // tolerância de ponto flutuante nas comparações de limiar (2%, 20%)
const r10 = (x) => +x.toFixed(10); // só para gravar (0,05 × 3 = 0,15000000000000002)

// [NE] textos dos casos não especificados (campo ne dos eventos).
const NE = {
  choqueGap: "base do choque GAP_BAIXA: (prev_close − open_ref)/prev_close",
  choqueQueda: "base do choque QUEDA_POS_ABERTURA: (open_ref − min_corrente)/open_ref",
  refMudou:
    "open_ref/prev_close mudou durante a sessão: eventos emitidos mantidos; qualificação não é desfeita; " +
    "avaliações seguintes usam a referência nova",
  recIndef:
    "denominador da recuperação ≤ 0: recuperação indefinida, nenhuma variante que a exige dispara",
  dois: "GAP_BAIXA e QUEDA_POS_ABERTURA ativos: cada um usa a própria min_corrente (mínima da sessão regular)",
  gradCong:
    "min_congelada da gradual não definida: usada a min_corrente no fechamento do alerta (como A/B)",
  gradPush: "push da gradual não definido: sem push",
  C:
    "regra do C não detalhada: fundo mais alto = pivô de 1 min (regra 3.1) acima da mínima de referência; " +
    "rompimento = close > maior máxima da mínima até esse fundo; janela dos 3 min exigida",
  orNull: "duração do opening range não configurada (cfg.m1.orMin = null): não calculado",
  horizonte: "horizonte de 30 min contado da entrada (abertura do candle seguinte ao alerta)",
  entradaGap:
    "minuto seguinte ao alerta sem candle: entrada na abertura do primeiro candle presente",
  semEntradaHorizonte: "nenhum candle entre o alerta e o fim do horizonte: sem entrada",
  faltantes: "minutos sem candle durante a simulação: pulados, sem fabricar candle",
  horizonteBuraco: "último minuto do horizonte sem candle: saída no último fechamento presente",
  fimDados: "dados terminaram antes do horizonte: saída no último fechamento presente",
  fimSemEntrada: "fechamento regular antes do candle de entrada: sem entrada",
  repetido:
    "condição repetida com o alerta da mesma chave ativo: não é nova tentativa (só no snapshot)",
};

const neOf = (list) => (list.length ? { ne: list.join(" | ") } : {});
const flagsNe = (list, flags = []) => (list.length ? [...flags, FLAG.NE] : flags);

export function createM1({ cfg = IX_CFG, tf = "1m" } = {}) {
  const P = cfg.m1;
  const st = {
    init: false,
    finished: false,
    minC: Infinity, // min_corrente: menor mínima da sessão regular até o candle (inclusive)
    minCMin: null, // minuto do candle da min_corrente
    minA: Infinity, // min_anterior
    stab: 0, // candles seguidos após a mínima sem tocá-la (B e gradual)
    refs: null, // última { openRef, prevClose } vista
    or: { estado: null, max: null, ate_min: P.orMin },
    orHi: -Infinity,
    eps: {},
    alerts: [], // registros (inclusive suprimidos), na ordem
    tries: new Map(), // chave → alertas não suprimidos
    supN: new Map(), // chave → sinais suprimidos
    sims: [],
  };

  const keyOf = (tipo, v) => `${tipo}|${v}|${tf}`;

  function newEp(tipo) {
    return {
      id: `M1:${tipo}`,
      tipo,
      estado: "aguardando", // aguardando | qualificado | nao_qualificado | expirado
      elegivel: false,
      choque: null,
      base_choque: null,
      t_qualificacao: null,
      min_qualificacao: null,
      choque_antes_da_janela_minima: false,
      open_ref_qualificacao: null,
      variantes_alertaram: [],
      recIndef: false,
      cDone: [],
    };
  }

  function epEvent(ep, t, min) {
    return mkEvent("M1", null, "EPISODIO", t, min, {
      id: `${ep.id}:${ep.estado}`,
      tipo: ep.tipo,
      estado: ep.estado,
      elegivel: ep.elegivel,
      qualificado: ep.t_qualificacao != null,
      t_qualificacao: ep.t_qualificacao,
      choque_antes_da_janela_minima: ep.choque_antes_da_janela_minima,
      variantes_alertaram: [...ep.variantes_alertaram],
      sem_alerta: ep.variantes_alertaram.length === 0,
    });
  }

  /** Choque do tipo com o que se sabe agora. null = referência ausente. */
  function shockOf(tipo, ctx) {
    const o = ctx.openRef;
    if (tipo === "GAP_BAIXA") {
      if (!o || ctx.prevClose == null) return null;
      return { choque: (ctx.prevClose - o.px) / ctx.prevClose, base: NE.choqueGap };
    }
    if (!o) return null;
    return { choque: (o.px - st.minC) / o.px, base: NE.choqueQueda };
  }

  /** Recuperação e alvo do tipo. val null = denominador ≤ 0 ou referência ausente. */
  function recOf(tipo, ctx) {
    const o = ctx.openRef;
    const c = ctx.bar.c;
    if (tipo === "GAP_BAIXA") {
      if (!o || ctx.prevClose == null) return { val: null, alvo: null, indef: false };
      const den = ctx.prevClose - o.px;
      return den > 0
        ? { val: (c - o.px) / den, alvo: ctx.prevClose, indef: false }
        : { val: null, alvo: ctx.prevClose, indef: true };
    }
    if (!o) return { val: null, alvo: null, indef: false };
    const den = o.px - st.minC;
    return den > 0
      ? { val: (c - st.minC) / den, alvo: o.px, indef: false }
      : { val: null, alvo: o.px, indef: true };
  }

  const openSims = (key) => st.sims.filter((s) => s.key === key && s.fase !== "encerrada");

  /** Sinal de uma variante: nova tentativa, repetição do alerta ativo ou suprimido. */
  function signal(ep, v, ctx, info, out) {
    const key = keyOf(ep.tipo, v);
    const list = st.tries.get(key) ?? [];
    const last = list.at(-1);
    if (last && last.estado === "ativo") {
      last.repetidos.push(ctx.min); // [NE] repetido
      return;
    }
    const k = ctx.bar;
    const tick = ctx.ses.tick;
    const atr = ctx.atr1.atr ?? null;
    const minCong = v === "D" ? k.l : st.minC;
    const folga = r10(atr != null ? Math.max(tick, P.slackAtrK * atr) : tick);
    const stop = floorTick(minCong - folga, tick);
    const risco = k.c - stop;
    const ne = [];
    if (v === "gradual") ne.push(NE.gradCong, NE.gradPush);
    if (TIPOS.every((t) => st.eps[t]?.estado === "qualificado")) ne.push(NE.dois);
    const flags = atr == null ? [FLAG.NO_ATR] : [];
    const base = {
      tipo: ep.tipo,
      tf,
      open_ref: ctx.openRef ? { ...ctx.openRef } : null,
      prev_close: ctx.prevClose,
      min_anterior: st.minA,
      min_corrente: st.minC,
      min_congelada: minCong,
      tick,
      atr1m: atr,
      atr_usado: atr != null ? "atr1m" : null,
      atr1m_gap: ctx.atr1.gap,
      folga,
      stop,
      preco_sinal: k.c,
      alvo: info.alvo,
      recuperacao: info.rec,
      maior_maxima_janela: info.hh,
      r_inicial: risco,
      r_inicial_atr: atr != null ? risco / atr : null,
      rr_indicativo: (info.alvo - k.c) / risco,
      or_estado: st.or.estado,
      or_max: st.or.estado === "fechado" ? st.or.max : null,
    };

    if (list.length >= P.maxTries) {
      const n = (st.supN.get(key) ?? 0) + 1;
      st.supN.set(key, n);
      const rec = {
        id: `M1:${ep.tipo}:${v}:${tf}:s${n}`,
        var: v,
        t: ctx.t,
        min: ctx.min,
        ...base,
        estado: "suprimido",
        tentativa: list.length + n,
        push: false,
        ...neOf(ne),
        flags: flagsNe(ne, flags),
      };
      st.alerts.push(rec);
      out.push(
        mkEvent("M1", v, "SUPRIMIDO", ctx.t, ctx.min, { id: rec.id, ...base, estado: "suprimido", tentativa: rec.tentativa, push: false, ...neOf(ne) }, rec.flags), // prettier-ignore
      );
      return;
    }

    const tentativa = list.length + 1;
    const id = `M1:${ep.tipo}:${v}:${tf}:${tentativa}`;
    const sobre = openSims(key).map((s) => s.id);
    const push = PUSH.has(v);
    const fields = { id, ...base, estado: "ativo", tentativa, push, sobreposicao: sobre, ...neOf(ne) }; // prettier-ignore
    const evFlags = flagsNe(ne, flags);
    const rec = { ...fields, var: v, t: ctx.t, min: ctx.min, repetidos: [], flags: evFlags };
    list.push(rec);
    st.tries.set(key, list);
    st.alerts.push(rec);
    if (!ep.variantes_alertaram.includes(v)) ep.variantes_alertaram.push(v);
    st.sims.push({
      id: `${id}:sim`,
      key,
      alerta: id,
      tipo: ep.tipo,
      var: v,
      tf,
      principal: tentativa === 1, // comparação principal por episódio usa só a 1ª
      sobreposicao: sobre,
      fase: "aguardando_entrada", // aguardando_entrada | em_curso | encerrada
      resultado: "pendente",
      min_alerta: ctx.min,
      horizonte_ate_min: ctx.min + P.horizonMin, // [NE] horizonte
      min_congelada: minCong,
      stop,
      alvo: info.alvo,
      atr1m: atr,
      entrada: null,
      t_entrada: null,
      saida: null,
      t_saida: null,
      r_realizado: null,
      cenarios: null,
      faltantes: [],
      ultimo: null,
    });
    out.push(mkEvent("M1", v, "ALERTA", ctx.t, ctx.min, fields, evFlags));
  }

  /** C: fundo mais alto (pivô de 1 min acima da mínima) + rompimento da maior máxima desde a mínima. [NE] C */
  function checkC(ep, ctx, out) {
    const bars = ctx.tape.bars;
    const m0 = st.minCMin;
    for (let j = ctx.min - 1; j > m0; j--) {
      const a = bars.get(j - 1);
      const b = bars.get(j);
      const c = bars.get(j + 1);
      if (!a || !b || !c || haltIn(ctx.tape, j - 1, j + 1)) continue;
      if (!(b.l > st.minC && b.l < a.l && b.l <= c.l)) continue;
      // fundo mais alto mais recente: só ele vale
      const seg = [];
      for (let m = m0; m <= j; m++) if (bars.has(m)) seg.push(bars.get(m));
      if (seg.length !== j - m0 + 1 || haltIn(ctx.tape, m0, j)) return;
      const topo = maxHigh(seg);
      if (ctx.bar.c > topo && !ep.cDone.includes(j)) {
        ep.cDone.push(j);
        out.push(
          mkEvent(
            "M1",
            "C",
            "OBSERVACAO",
            ctx.t,
            ctx.min,
            {
              id: `${ep.id}:C:${j}`,
              tipo: ep.tipo,
              tf,
              confirmacao: "em_observacao",
              push: false,
              min_corrente: st.minC,
              minuto_min_corrente: m0,
              fundo_mais_alto: b.l,
              minuto_fundo: j,
              topo,
              preco_sinal: ctx.bar.c,
              ne: NE.C,
            },
            [FLAG.NE],
          ),
        );
      }
      return;
    }
  }

  function evalVariants(ep, ctx, out) {
    const w = windowBefore(ctx.tape, ctx.min, P.lookback);
    if (!w.ok) {
      if (w.why === "inicio_sessao") return; // ainda não elegível: não é falta de dado
      out.push(
        mkEvent(
          "M1",
          null,
          FLAG.WIN,
          ctx.t,
          ctx.min,
          {
            id: `${ep.id}:janela:${ctx.min}`,
            tipo: ep.tipo,
            tf,
            rule: REGRAS.join("/"),
            regras: [...REGRAS],
            motivo: w.why,
            faltantes: [...w.missing],
          },
          w.why === "paralisacao" ? [FLAG.WIN, FLAG.HALT] : [FLAG.WIN],
        ),
      );
      return;
    }
    const r = recOf(ep.tipo, ctx);
    if (r.indef && !ep.recIndef) {
      ep.recIndef = true;
      out.push(
        mkEvent("M1", null, "RECUPERACAO_INDEFINIDA", ctx.t, ctx.min, { id: `${ep.id}:rec_indef`, tipo: ep.tipo, tf, open_ref: { ...ctx.openRef }, prev_close: ctx.prevClose, min_corrente: st.minC, ne: NE.recIndef }, [FLAG.NE]), // prettier-ignore
      );
    }
    const k = ctx.bar;
    const hh = maxHigh(w.bars);
    const brk = k.c > hh;
    const touch = k.l <= st.minA; // toca (ou rompe) a mínima de referência
    const newLow = k.l < st.minA;
    const recOk = r.val != null && r.val >= P.recovMin - EPS;
    const sat = [];
    if (brk && !touch && recOk) sat.push("A");
    if (brk && !touch && recOk && st.stab >= P.stabilizeN) sat.push("B");
    if (brk && newLow && recOk) sat.push("D");
    if (!brk && st.stab >= P.gradualN && recOk) sat.push("gradual");
    const info = { rec: r.val, alvo: r.alvo, hh };
    for (const v of sat) signal(ep, v, ctx, info, out);
    checkC(ep, ctx, out);
  }

  function closeSim(sim, out, ctx, evento, campos, ne = []) {
    sim.fase = "encerrada";
    sim.resultado = campos.resultado;
    out.push(
      mkEvent(
        "M1",
        sim.var,
        "SIM",
        ctx.t,
        ctx.min,
        { id: `${sim.id}:${evento}`, sim: sim.id, alerta: sim.alerta, tipo: sim.tipo, tf, evento, ...campos, ...neOf(ne) }, // prettier-ignore
        flagsNe(ne),
      ),
    );
  }

  const rOf = (sim, px) => (px - sim.entrada) / (sim.entrada - sim.stop);

  function exitSim(sim, out, ctx, resultado, saida, tSaida, ne = [], extra = {}) {
    sim.saida = saida;
    sim.t_saida = tSaida;
    sim.r_realizado = saida == null ? null : rOf(sim, saida);
    if (sim.faltantes.length) ne = [...ne, NE.faltantes];
    closeSim(sim, out, ctx, "saida", {
      resultado,
      entrada: sim.entrada,
      stop: sim.stop,
      alvo: sim.alvo,
      saida,
      t_saida: tSaida,
      r_realizado: sim.r_realizado,
      horizonte_ate_min: sim.horizonte_ate_min,
      faltantes: [...sim.faltantes],
      ...extra,
    }, ne); // prettier-ignore
  }

  /** Avança uma simulação aberta com o candle de ctx (passo 1). */
  function advance(sim, ctx, out) {
    const k = ctx.bar;
    if (sim.fase === "aguardando_entrada") {
      if (k.min > sim.horizonte_ate_min) {
        closeSim(sim, out, ctx, "sem_entrada", { resultado: "sem_entrada" }, [NE.semEntradaHorizonte]); // prettier-ignore
        return;
      }
      const ne = k.min !== sim.min_alerta + 1 ? [NE.entradaGap] : [];
      if (k.o < sim.min_congelada) {
        closeSim(sim, out, ctx, "sem_entrada", { resultado: "sem_entrada", abertura: k.o, min_congelada: sim.min_congelada }, ne); // prettier-ignore
        return;
      }
      if (k.o >= sim.alvo) {
        closeSim(sim, out, ctx, "sem_entrada_para_alvo", { resultado: "sem_entrada_para_alvo", abertura: k.o, alvo: sim.alvo }, ne); // prettier-ignore
        return;
      }
      sim.fase = "em_curso";
      sim.entrada = k.o;
      sim.t_entrada = k.t - 60; // abertura do candle de entrada
      const r = k.o - sim.stop;
      out.push(
        mkEvent(
          "M1",
          sim.var,
          "SIM",
          ctx.t,
          ctx.min,
          {
            id: `${sim.id}:entrada`,
            sim: sim.id,
            alerta: sim.alerta,
            tipo: sim.tipo,
            tf,
            evento: "entrada",
            resultado: "pendente",
            entrada: k.o,
            t_entrada: sim.t_entrada,
            stop: sim.stop,
            alvo: sim.alvo,
            min_congelada: sim.min_congelada,
            r_entrada: r,
            r_entrada_atr: sim.atr1m != null ? r / sim.atr1m : null,
            rr_entrada: (sim.alvo - k.o) / r,
            horizonte_ate_min: sim.horizonte_ate_min,
            sobreposicao: [...sim.sobreposicao],
            ...neOf(ne),
          },
          flagsNe(ne),
        ),
      );
    } else {
      if (k.min > sim.horizonte_ate_min) {
        exitSim(sim, out, ctx, "tempo", sim.ultimo.c, sim.ultimo.t, [NE.horizonte, NE.horizonteBuraco]); // prettier-ignore
        return;
      }
      if (k.min !== sim.ultimo.min + 1)
        for (let m = sim.ultimo.min + 1; m < k.min; m++) sim.faltantes.push(m);
    }
    // saídas no candle (OHLC): a abertura é o primeiro preço; abertura além do nível = saída na abertura
    if (k.o <= sim.stop) return exitSim(sim, out, ctx, "stop", k.o, k.t);
    if (k.o >= sim.alvo) return exitSim(sim, out, ctx, "alvo", k.o, k.t);
    const hitS = k.l <= sim.stop;
    const hitA = k.h >= sim.alvo;
    if (hitS && hitA) {
      const cenarios = {
        pessimista: { resultado: "stop", saida: sim.stop, r_realizado: rOf(sim, sim.stop) },
        otimista: { resultado: "alvo", saida: sim.alvo, r_realizado: rOf(sim, sim.alvo) },
      };
      sim.cenarios = cenarios;
      return exitSim(sim, out, ctx, "ambiguo", null, k.t, [], { cenarios });
    }
    if (hitS) return exitSim(sim, out, ctx, "stop", sim.stop, k.t);
    if (hitA) return exitSim(sim, out, ctx, "alvo", sim.alvo, k.t);
    if (k.min === sim.horizonte_ate_min)
      return exitSim(sim, out, ctx, "tempo", k.c, k.t, [NE.horizonte]);
    sim.ultimo = { min: k.min, t: k.t, c: k.c };
  }

  function guard(name) {
    if (st.finished) throw new Error(`M1.${name}: chamado depois de finish()`);
  }

  return {
    /** Passo 1 da precedência: invalidações e avanço das simulações abertas. */
    invalidate(ctx) {
      guard("invalidate");
      const out = [];
      const k = ctx.bar;
      for (const a of st.alerts) {
        if (a.estado !== "ativo" || a.min >= ctx.min || !(k.l < a.min_congelada)) continue;
        a.estado = "invalidado";
        a.t_invalidacao = ctx.t;
        out.push(
          mkEvent("M1", a.var, "INVALIDADO", ctx.t, ctx.min, { alertId: a.id, alerta: a.id, tipo: a.tipo, tf, tentativa: a.tentativa, low: k.l, min_congelada: a.min_congelada, estado: "invalidado" }), // prettier-ignore
        );
      }
      for (const s of st.sims) if (s.fase !== "encerrada" && s.min_alerta < ctx.min) advance(s, ctx, out); // prettier-ignore
      return out;
    },

    /** Passos 2–3 da seção 2.4: mínimas e qualificação; A/B/D/gradual/C. */
    evaluate(ctx) {
      guard("evaluate");
      const out = [];
      const k = ctx.bar;
      if (!st.init) {
        st.init = true;
        if (P.orMin == null) {
          st.or.estado = "nao_configurado";
          out.push(mkEvent("M1", null, "OPENING_RANGE", ctx.t, ctx.min, { estado: "nao_configurado", max: null, ne: NE.orNull }, [FLAG.NE])); // prettier-ignore
        } else st.or.estado = "em_formacao";
      }
      // referências: mudança no meio da sessão [NE] refMudou
      const refs = { openRef: ctx.openRef ? { ...ctx.openRef } : null, prevClose: ctx.prevClose };
      if (st.refs?.openRef && JSON.stringify(st.refs) !== JSON.stringify(refs))
        out.push(
          mkEvent("M1", null, "OPEN_REF_ALTERADA", ctx.t, ctx.min, { antes: st.refs, depois: refs, ne: NE.refMudou }, [FLAG.NE]), // prettier-ignore
        );
      st.refs = refs;

      // passo 2: min_anterior = min_corrente; atualizar min_corrente
      st.minA = st.minC;
      if (k.l < st.minC) {
        st.minC = k.l;
        st.minCMin = ctx.min;
      }
      st.stab = k.l <= st.minA ? 0 : st.stab + 1;

      // opening range: "em formação" até a janela fechar
      if (st.or.estado === "em_formacao") {
        if (ctx.min <= P.orMin) st.orHi = Math.max(st.orHi, k.h);
        if (ctx.min >= P.orMin) {
          st.or.estado = "fechado";
          st.or.max = Number.isFinite(st.orHi) ? st.orHi : null;
          out.push(mkEvent("M1", null, "OPENING_RANGE", ctx.t, ctx.min, { estado: "fechado", max: st.or.max, ate_min: P.orMin })); // prettier-ignore
        }
      }

      for (const tipo of TIPOS) {
        const ep = (st.eps[tipo] ??= newEp(tipo));
        if (ep.estado === "expirado" || ep.estado === "nao_qualificado") continue;
        if (ep.estado === "qualificado" && ctx.min > P.alertMaxMin) {
          ep.estado = "expirado";
          out.push(epEvent(ep, ctx.t, ctx.min));
          continue;
        }
        if (ep.estado === "aguardando") {
          if (ctx.min > P.shockMaxMin) {
            ep.estado = "nao_qualificado";
            out.push(epEvent(ep, ctx.t, ctx.min));
            continue;
          }
          const sh = shockOf(tipo, ctx);
          if (sh) ep.elegivel = true;
          if (sh && sh.choque >= P.shockPct - EPS) {
            ep.estado = "qualificado";
            ep.choque = sh.choque;
            ep.base_choque = sh.base;
            ep.t_qualificacao = ctx.t;
            ep.min_qualificacao = ctx.min;
            ep.choque_antes_da_janela_minima = ctx.min < P.lookback + 1;
            ep.open_ref_qualificacao = { ...ctx.openRef };
            const flags = [FLAG.NE];
            if (ep.choque_antes_da_janela_minima) flags.push(FLAG.EARLY_SHOCK);
            out.push(
              mkEvent("M1", null, "QUALIFICADO", ctx.t, ctx.min, {
                id: `${ep.id}:qualificado`,
                tipo,
                tf,
                choque: sh.choque,
                open_ref: { ...ctx.openRef },
                prev_close: ctx.prevClose,
                min_corrente: st.minC,
                choque_antes_da_janela_minima: ep.choque_antes_da_janela_minima,
                ne: sh.base,
              }, flags), // prettier-ignore
            );
          }
        }
        if (ep.estado === "qualificado" && ctx.min <= P.alertMaxMin) evalVariants(ep, ctx, out);
      }
      return out;
    },

    /** Fechamento regular: episódios, alertas e simulações abertos encerram. Idempotente. */
    finish(ctx) {
      if (st.finished) return [];
      st.finished = true;
      const out = [];
      const t = ctx.ses.closeT;
      const min = ctx.ses.closeMin;
      for (const tipo of TIPOS) {
        const ep = st.eps[tipo];
        if (!ep || (ep.estado !== "aguardando" && ep.estado !== "qualificado")) continue;
        ep.estado = ep.estado === "qualificado" ? "expirado" : "nao_qualificado";
        out.push(epEvent(ep, t, min));
      }
      for (const a of st.alerts) {
        if (a.estado !== "ativo") continue;
        a.estado = "expirado";
        out.push(mkEvent("M1", a.var, "EXPIRADO", t, min, { alertId: a.id, alerta: a.id, tipo: a.tipo, tf, tentativa: a.tentativa, estado: "expirado" })); // prettier-ignore
      }
      const last = ctx.tape.bars.get(ctx.tape.last);
      const fctx = { t, min };
      for (const s of st.sims) {
        if (s.fase === "encerrada") continue;
        if (s.fase === "aguardando_entrada") {
          closeSim(s, out, fctx, "sem_entrada", { resultado: "sem_entrada" }, [NE.fimSemEntrada]);
          continue;
        }
        const ne = s.horizonte_ate_min > ctx.ses.closeMin ? [NE.horizonte] : [NE.horizonte, NE.fimDados]; // prettier-ignore
        if (last.min > s.ultimo.min + 1)
          for (let m = s.ultimo.min + 1; m < last.min; m++) s.faltantes.push(m);
        exitSim(s, out, fctx, "tempo_truncado", last.c, last.t, ne);
      }
      return out;
    },

    /** Estado serializável para card e log. */
    snapshot() {
      return structuredClone({
        tf,
        sessao: {
          min_corrente: Number.isFinite(st.minC) ? st.minC : null,
          min_anterior: Number.isFinite(st.minA) ? st.minA : null,
          minuto_min_corrente: st.minCMin,
          estabilizacao: st.stab,
        },
        opening_range: { ...st.or },
        episodios: TIPOS.filter((t) => st.eps[t]).map((t) => {
          const { recIndef, cDone, ...ep } = st.eps[t];
          return { ...ep, recuperacao_indefinida: recIndef, c_fundos: cDone };
        }),
        alertas: st.alerts,
        simulacoes: st.sims.map(({ key, ultimo, ...s }) => ({ ...s, chave: key, ultimo })),
      });
    },
  };
}
