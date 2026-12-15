// Motor Intraday V1 — M2 Tendência (seção 3 da spec; precedência da seção 5, passos 2 e 3). Puro; teste
// tests/ix-m2.test.js.
//
// Uma instância = uma máquina de estados com base, expiração e rearme PRÓPRIOS (T43): principal E5 e as sombras
// E10, D20, E5-S45 e E5-S15 são instâncias separadas criadas pelo motor (ix-engine.js). Instância shadow = todo evento
// com shadow: true (sem push). A variante de pressão de 3 min [HIPÓTESE] roda dentro da instância, em sombra
// (var `${id}-P3`).
//
// Regras (spec V1, 14/12/2026; alta descrita, baixa espelhada: fundo ↔ topo, protegido = topo, invalidação = close
// de 5 min > protegido):
// - SEM_TENDENCIA → EMERGENTE: close de 1 min > maior máxima dos n min anteriores (janela completa; E5 → 1º disparo
//   no minuto 6); base_emergente = menor mínima dessa janela; max_emergente; t_emergente. Sem novos EMERGENTE nos
//   últimos 15 min. Novos rompimentos com EMERGENTE ativo só atualizam max_emergente (sem evento);
// - EMERGENTE → FALHOU (close de 1 min < base) | EXPIRADA (30 min de relógio sem confirmação) → SEM_TENDENCIA;
//   não emitir FALHOU/EXPIRADA e novo EMERGENTE na mesma direção no mesmo fechamento; trava de rearme [HIPÓTESE]:
//   novo EMERGENTE só com close > max_emergente anterior OU após 10 min de relógio;
// - CONFIRMADA (com ou sem EMERGENTE prévio), só em 5 min COMPLETO: PIVÔ (dois fundos confirmados, o 2º mais alto,
//   ambos nos últimos `search` min de relógio, close de 5 min > topo entre eles; protegido = 2º fundo) ou ESCADA
//   (protegido = low(C1)); empate = uma confirmação, motivo "ambos", protegido = pivô, nível da escada gravado;
// - continuidade: o protegido só sobe (pivô: fundo novo mais alto + close de 5 min > topo entre o protegido e ele;
//   escada nova), nunca desce; novo avanço não gera EMERGENTE;
// - SOB_PRESSAO (1 min, sem push): close < menor mínima dos 5 min anteriores; sai com close > maior máxima dos 5 min
//   anteriores ou quando o protegido sobe. Com alta confirmada não se avalia baixa emergente (T38);
// - INVALIDADA: close de 5 min COMPLETO < protegido. 5 min incompleto < protegido → invalidacao_pendente; resolução
//   no próximo completo: INVALIDADA ou pendente_descartada. Não declarar baixa automaticamente;
// - todos os estados encerram no fechamento regular (finish).
// Onde a spec não cobre, o evento sai com flag caso_nao_especificado e campo `ne`; quando o caso não gera transição,
// sai um evento próprio de log (kind "caso_nao_especificado", sem push).
import { FLAG, IX_CFG } from "./ix-params.js";
import { haltIn, maxHigh, minLow, mkEvent, windowBefore } from "./ix-clock.js";
import { escadaAt, extremeBetween, tripleOk } from "./ix-struct.js";

export const M2_STATE = Object.freeze({
  SEM: "SEM_TENDENCIA",
  EMERG: "EMERGENTE",
  CONF: "CONFIRMADA",
});
/** Kinds de M2 com push (seção 6). Sombra nunca tem push; o motor consolida. */
export const M2_PUSH_KINDS = Object.freeze(["EMERGENTE", "CONFIRMADA", "INVALIDADA"]);

const { SEM, EMERG, CONF } = M2_STATE;
const UP = "alta";
const DOWN = "baixa";
const opp = (d) => (d === UP ? DOWN : UP);
const side = (d) => (d === UP ? "up" : "down");
/** a além de b no sentido d (alta: acima; baixa: abaixo). */
const beyond = (d, a, b) => (d === UP ? a > b : a < b);
/** Extremo de candles no sentido d: alta = maior máxima; baixa = menor mínima. */
const ext = (d, bars) => (d === UP ? maxHigh(bars) : minLow(bars));
/** Pivôs que sustentam a direção d: fundos na alta, topos na baixa. */
const pivList = (st, d) => (d === UP ? st.lowPiv : st.highPiv);

function freshState() {
  return {
    state: SEM,
    dir: null,
    // CONFIRMADA
    protegido: null,
    protK: null, // bloco de 5 min do nível protegido (topo entre o protegido e um pivô novo)
    motivo: null,
    tConf: null,
    pivotLevel: null,
    escadaLevel: null,
    pressure: false,
    pressureShadow: false,
    pending: null, // { t, close } do 5 min incompleto que fechou além do protegido
    // EMERGENTE
    base: null,
    maxEmerg: null, // [NE] maior máxima (baixa: menor mínima) dos candles de rompimento
    tEmerg: null,
    emergFromMin: null, // 1º minuto da janela do rompimento (pos_paralisacao)
    // trava de rearme por direção: { t, maxEmerg, kind } do último FALHOU/EXPIRADA
    lock: { [UP]: null, [DOWN]: null },
    // contexto: último rompimento de 1 min (gatilho da instância) por direção
    lastBreak: { [UP]: null, [DOWN]: null },
    lastInvalid: null, // { t, dir }
    lastT: null,
  };
}

/**
 * Cria uma instância de M2. trigger: { kind: "emerg" | "donchian", n } (rompimento = close além do extremo dos n min
 * anteriores; Donchian-20 é o mesmo cálculo com n = 20). search = janela de busca de pivôs (min de relógio).
 * pressureShadowN = null desliga a variante de pressão em sombra.
 */
export function createM2({
  cfg = IX_CFG,
  id = "E5",
  trigger = { kind: "emerg", n: cfg.m2.emergN },
  search = cfg.m2.pivotSearchMin,
  shadow = false,
  pressureN = cfg.m2.pressureN,
  pressureShadowN = cfg.shadow.pressure3,
} = {}) {
  if (
    !["emerg", "donchian"].includes(trigger?.kind) ||
    !(Number.isInteger(trigger.n) && trigger.n > 0)
  )
    throw new Error(`M2 ${id}: gatilho inválido ${JSON.stringify(trigger)}`);
  if (!(Number.isInteger(search) && search > 0)) throw new Error(`M2 ${id}: search inválido`);
  if (!(Number.isInteger(pressureN) && pressureN > 0))
    throw new Error(`M2 ${id}: pressureN inválido`);
  if (pressureShadowN !== null && !(Number.isInteger(pressureShadowN) && pressureShadowN > 0))
    throw new Error(`M2 ${id}: pressureShadowN inválido`);

  let s = freshState();
  const p3Var = `${id}-P3`;

  const label = () => (s.state === CONF && s.pressure ? `${CONF}/SOB_PRESSAO` : s.state);

  /** Campos do TrendLog (seção 7) no estado atual; cada evento sobrescreve o que mudou. */
  const trend = () => ({
    dir: s.dir,
    estado: label(),
    transicao: null,
    motivo: s.motivo,
    nivel_pivo: s.pivotLevel,
    nivel_escada: s.escadaLevel,
    protegido_antes: s.protegido,
    protegido_depois: s.protegido,
    base_emergente: s.base,
    max_emergente: s.maxEmerg,
    t_emergente: s.tEmerg,
  });

  const ev = (ctx, kind, fields, flags = [], v = id, sh = shadow) =>
    mkEvent(
      "M2",
      v,
      kind,
      ctx.t,
      ctx.min,
      { ...fields, atr1m: ctx.atr1.atr, atr5m: ctx.atr5, ...(sh ? { shadow: true } : {}) },
      flags,
    );

  /** Anexa as notas de caso não especificado (campo ne + flag). */
  const withNe = (fields, flags, notes) =>
    notes.length ? [{ ...fields, ne: notes.join(" | ") }, [...flags, FLAG.NE]] : [fields, flags];

  /** pos_paralisacao: a evidência do evento (do minuto fromMin até agora) tocou paralisação. */
  const haltFrom = (ctx, fromMin) =>
    haltIn(ctx.tape, Math.max(1, fromMin), ctx.min) ? [FLAG.HALT] : [];

  /** janela_incompleta de uma regra de 1 min (windowBefore). */
  const janela1 = (ctx, regra, w, n, v = id, sh = shadow) =>
    ev(
      ctx,
      "janela_incompleta",
      { ...trend(), regra, janela_n: n, motivo_janela: w.why, faltantes: w.missing },
      [FLAG.WIN, ...(w.why === "paralisacao" ? [FLAG.HALT] : [])],
      v,
      sh,
    );

  const clearEmerg = () => {
    s.base = null;
    s.maxEmerg = null;
    s.tEmerg = null;
    s.emergFromMin = null;
  };
  const clearTrend = () => {
    s.protegido = null;
    s.protK = null;
    s.motivo = null;
    s.tConf = null;
    s.pivotLevel = null;
    s.escadaLevel = null;
    s.pressure = false;
    s.pressureShadow = false;
    s.pending = null;
  };

  // ------------------------------------------------------------------ passo 2: 5 min

  /**
   * Pivô e escada de confirmação na direção d no fechamento do bloco c5. Par de pivôs: o 2º mais recente primeiro
   * (protegido mais novo), e para ele o 1º mais recente que satisfaça a regra. gap = algum par candidato com faixa
   * entre os pivôs incompleta (não avaliável).
   */
  function evalDir(ctx, c5, d) {
    const st = ctx.struct;
    const from = c5.t - search * 60;
    const list = pivList(st, d).filter((p) => p.confirmedK <= c5.k && p.t >= from);
    let pair = null;
    let gap = false;
    for (let j = list.length - 1; j >= 1 && !pair; j--) {
      for (let i = j - 1; i >= 0; i--) {
        const p1 = list[i];
        const p2 = list[j];
        if (!beyond(d, p2.level, p1.level)) continue;
        const ex = extremeBetween(st, p1.k, p2.k, side(d));
        if (!ex.complete) {
          gap = true;
          continue;
        }
        if (beyond(d, c5.c, ex.level)) {
          pair = { p1, p2, extremo: ex.level };
          break;
        }
      }
    }
    const esc = escadaAt(st, ctx.tape, c5.k, side(d));
    return { d, pair, esc: esc.ok ? esc : null, gap };
  }

  function confirmation(ctx, c5, out, invalidatedNow) {
    const b5 = { t5: c5.t, bloco: c5.k };
    const dirs = s.state === EMERG ? [s.dir, opp(s.dir)] : [UP, DOWN];
    const res = dirs.map((d) => evalDir(ctx, c5, d));
    const hits = res.filter((r) => r.pair || r.esc);
    if (!hits.length) {
      if (res.some((r) => r.gap))
        out.push(
          ev(
            ctx,
            "janela_incompleta",
            { ...trend(), ...b5, regra: "PIVO", etapa: "CONFIRMACAO", motivo_janela: "faixa_entre_pivos_incompleta" }, // prettier-ignore
            [FLAG.WIN],
          ),
        );
      return;
    }
    if (hits.length === 2 && s.state !== EMERG) {
      out.push(
        ev(
          ctx,
          "caso_nao_especificado",
          {
            ...trend(),
            ...b5,
            regra: "CONFIRMADA",
            direcoes: [UP, DOWN],
            ne: "confirmação de alta e de baixa no mesmo fechamento de 5 min, sem EMERGENTE: nenhuma aplicada",
          },
          [FLAG.NE],
        ),
      );
      return;
    }
    const h = hits[0];
    const notes = [];
    if (hits.length === 2)
      notes.push(
        "confirmação nas duas direções no mesmo fechamento: aplicada a do EMERGENTE ativo",
      );
    const emerg =
      s.state === EMERG ? { dir: s.dir, base: s.base, maxEmerg: s.maxEmerg, t: s.tEmerg } : null;
    if (emerg && emerg.dir !== h.d)
      notes.push(
        "EMERGENTE ativo de um lado e confirmação do outro: aplicada a confirmação (pivô/escada confirmam sem " +
          "EMERGENTE prévio); o EMERGENTE termina sem FALHOU/EXPIRADA",
      );
    if (invalidatedNow)
      notes.push(
        "CONFIRMADA no mesmo fechamento de 5 min da INVALIDADA (por estrutura própria, não baixa automática)",
      );
    const motivo = h.pair && h.esc ? "ambos" : h.pair ? "PIVO" : "ESCADA";
    const prot = h.pair ? h.pair.p2.level : h.esc.level;
    const protK = h.pair ? h.pair.p2.k : h.esc.k1;
    const fromMin = Math.min(
      h.pair ? 5 * (h.pair.p1.k - 1) - 4 : Infinity,
      h.esc ? 5 * h.esc.k1 - 4 : Infinity,
    );
    const same = emerg && emerg.dir === h.d;
    const [fields, flags] = withNe(
      {
        ...trend(),
        ...b5,
        dir: h.d,
        transicao: `${label()}→${CONF}`,
        motivo,
        nivel_pivo: h.pair ? h.pair.p2.level : null,
        nivel_escada: h.esc ? h.esc.level : null,
        pivo1: h.pair ? h.pair.p1.level : null,
        extremo_entre: h.pair ? h.pair.extremo : null,
        protegido_antes: null,
        protegido_depois: prot,
        base_emergente: same ? emerg.base : null,
        max_emergente: same ? emerg.maxEmerg : null,
        t_emergente: same ? emerg.t : null,
        ...(emerg && !same ? { emergente_encerrado: emerg } : {}),
      },
      haltFrom(ctx, fromMin),
      notes,
    );
    out.push(ev(ctx, "CONFIRMADA", fields, flags));
    clearEmerg();
    clearTrend();
    s.state = CONF;
    s.dir = h.d;
    s.protegido = prot;
    s.protK = protK;
    s.motivo = motivo;
    s.tConf = c5.t;
    s.pivotLevel = h.pair ? h.pair.p2.level : null;
    s.escadaLevel = h.esc ? h.esc.level : null;
    s.lock = { [UP]: null, [DOWN]: null };
  }

  /** Saída da pressão porque o protegido subiu (principal e variante de sombra). */
  function exitPressureOnRaise(ctx, out) {
    if (s.pressure) {
      s.pressure = false;
      out.push(
        ev(ctx, "SAIU_PRESSAO", {
          ...trend(),
          transicao: `${CONF}/SOB_PRESSAO→${CONF}`,
          motivo_saida: "protegido_sobe",
        }),
      );
    }
    if (s.pressureShadow) {
      s.pressureShadow = false;
      out.push(
        ev(
          ctx,
          "SAIU_PRESSAO",
          { ...trend(), transicao: `${CONF}/SOB_PRESSAO→${CONF}`, motivo_saida: "protegido_sobe", janela_n: pressureShadowN }, // prettier-ignore
          [],
          p3Var,
          true,
        ),
      );
    }
  }

  function raise(ctx, c5, out, level, k, why, extra, notes) {
    const flags0 = haltFrom(ctx, 5 * s.protK - 4);
    const [fields, flags] = withNe(
      {
        ...trend(),
        t5: c5.t,
        bloco: c5.k,
        transicao: `${label()}→${label()}`,
        motivo_subida: why,
        protegido_depois: level,
        ...extra,
      },
      flags0,
      notes,
    );
    s.protegido = level;
    s.protK = k;
    out.push(ev(ctx, "PROTEGIDO_SOBE", fields, flags));
    exitPressureOnRaise(ctx, out);
  }

  function continuity(ctx, c5, out) {
    const st = ctx.struct;
    const d = s.dir;
    let gap = false;
    let raised = false;
    for (const p of pivList(st, d)) {
      if (p.confirmedK > c5.k || p.k <= s.protK || !beyond(d, p.level, s.protegido)) continue;
      const ex = extremeBetween(st, s.protK, p.k, side(d));
      if (!ex.complete) {
        gap = true;
        continue;
      }
      if (!beyond(d, c5.c, ex.level)) continue;
      const notes =
        p.t < c5.t - search * 60
          ? ["pivô fora da janela de busca: a continuidade por pivô não é limitada pela busca"]
          : [];
      raise(ctx, c5, out, p.level, p.k, "PIVO", { nivel_pivo_novo: p.level, extremo_entre: ex.level }, notes); // prettier-ignore
      raised = true;
    }
    const esc = escadaAt(st, ctx.tape, c5.k, side(d));
    if (esc.ok && beyond(d, esc.level, s.protegido)) {
      raise(ctx, c5, out, esc.level, esc.k1, "ESCADA", { nivel_escada_nova: esc.level }, []);
      raised = true;
    }
    if (!raised && gap)
      out.push(
        ev(
          ctx,
          "janela_incompleta",
          { ...trend(), t5: c5.t, bloco: c5.k, regra: "PIVO", etapa: "CONTINUIDADE", motivo_janela: "faixa_entre_pivos_incompleta" }, // prettier-ignore
          [FLAG.WIN],
        ),
      );
    // Confirmação na direção oposta com a tendência ainda válida: não aplicada ("vale até invalidação").
    const o = evalDir(ctx, c5, opp(d));
    if (o.pair || o.esc)
      out.push(
        ev(
          ctx,
          "caso_nao_especificado",
          {
            ...trend(),
            t5: c5.t,
            bloco: c5.k,
            regra: "CONFIRMADA",
            dir_oposta: opp(d),
            motivo_oposto: o.pair && o.esc ? "ambos" : o.pair ? "PIVO" : "ESCADA",
            ne: "confirmação na direção oposta com tendência CONFIRMADA não invalidada: não aplicada",
          },
          [FLAG.NE],
        ),
      );
  }

  function invalidate(ctx, c5, out, pend) {
    const [fields, flags] = [
      {
        ...trend(),
        t5: c5.t,
        bloco: c5.k,
        transicao: `${label()}→${SEM}`,
        protegido_depois: null,
        close5: c5.c,
        pendente: !!pend,
        ...(pend ? { pendente_t: pend.t } : {}),
      },
      haltFrom(ctx, 5 * s.protK - 4),
    ];
    out.push(ev(ctx, "INVALIDADA", fields, flags));
    s.lastInvalid = { t: ctx.t, dir: s.dir };
    clearTrend();
    s.state = SEM;
    s.dir = null;
  }

  /** Passo 2 para um bloco de 5 min. Devolve true se invalidou. */
  function onBlock(ctx, c5, out) {
    const b5 = { t5: c5.t, bloco: c5.k };
    const etapa = s.state === CONF ? "CONTINUIDADE" : "CONFIRMACAO";
    // 5 min incompleto (ou tríade com bloco incompleto/ausente/paralisação): sem pivô, sem escada.
    const triOk = c5.k < 3 || tripleOk(ctx.struct, ctx.tape, c5.k) !== null;
    if (!c5.complete || !triOk) {
      const halt = haltIn(ctx.tape, 5 * Math.max(1, c5.k - 2) - 4, 5 * c5.k);
      out.push(
        ev(
          ctx,
          "janela_incompleta",
          {
            ...trend(),
            ...b5,
            regra: "PIVO+ESCADA",
            etapa,
            motivo_janela: c5.complete ? "triade_incompleta" : "5min_incompleto",
            presentes: c5.n,
          },
          [FLAG.WIN, ...(halt ? [FLAG.HALT] : [])],
        ),
      );
    }
    // Invalidação do protegido (ou pendência).
    let inv = false;
    if (s.state === CONF) {
      const against = beyond(opp(s.dir), c5.c, s.protegido);
      const halt = haltFrom(ctx, 5 * s.protK - 4);
      if (c5.complete && s.pending) {
        const pend = s.pending;
        s.pending = null;
        if (against) {
          invalidate(ctx, c5, out, pend);
          inv = true;
        } else {
          const notes =
            c5.c === s.protegido
              ? [
                  "5 min completo fechou igual ao protegido: não é invalidação (exige além); pendência descartada",
                ]
              : [];
          const [fields, flags] = withNe(
            { ...trend(), ...b5, close5: c5.c, pendente_t: pend.t, close5_pendente: pend.close },
            [FLAG.DISC, ...halt],
            notes,
          );
          out.push(ev(ctx, "pendente_descartada", fields, flags));
        }
      } else if (c5.complete && against) {
        invalidate(ctx, c5, out, null);
        inv = true;
      } else if (!c5.complete && against) {
        s.pending = { t: c5.t, close: c5.c };
        out.push(
          ev(ctx, "invalidacao_pendente", { ...trend(), ...b5, close5: c5.c, presentes: c5.n }, [
            FLAG.PEND,
            ...halt,
          ]),
        );
      }
    }
    // Confirmação / continuidade: só 5 min completo.
    if (c5.complete) {
      if (s.state === CONF) continuity(ctx, c5, out);
      else confirmation(ctx, c5, out, inv);
    }
    return inv;
  }

  // ------------------------------------------------------------------ passo 3: 1 min

  function pressureStep(ctx, n, key, v, sh, out) {
    const d = s.dir;
    const c = ctx.bar.c;
    const w = windowBefore(ctx.tape, ctx.min, n);
    if (w.why === "inicio_sessao") return;
    const regra = s[key] ? "SAIU_PRESSAO" : "SOB_PRESSAO";
    if (!w.ok) {
      out.push(janela1(ctx, regra, w, n, v, sh));
      return;
    }
    if (!s[key]) {
      const lvl = ext(opp(d), w.bars);
      if (!beyond(opp(d), c, lvl)) return;
      const fields = { ...trend(), transicao: `${CONF}→${CONF}/SOB_PRESSAO`, nivel_pressao: lvl, janela_n: n }; // prettier-ignore
      s[key] = true;
      out.push(ev(ctx, "SOB_PRESSAO", fields, [], v, sh));
    } else {
      const lvl = ext(d, w.bars);
      if (!beyond(d, c, lvl)) return;
      const fields = { ...trend(), transicao: `${CONF}/SOB_PRESSAO→${CONF}`, nivel_saida: lvl, janela_n: n, motivo_saida: "rompimento" }; // prettier-ignore
      s[key] = false;
      out.push(ev(ctx, "SAIU_PRESSAO", fields, [], v, sh));
    }
  }

  function tryEmerg(ctx, d, w, ended, out) {
    const c = ctx.bar.c;
    // 3.3: não emitir FALHOU/EXPIRADA e novo EMERGENTE na mesma direção no mesmo fechamento.
    if (ended[d]) return;
    const notes = [];
    const lk = s.lock[d];
    if (cfg.m2.rearmLock && lk) {
      const byTime = ctx.t - lk.t >= cfg.m2.rearmMin * 60;
      const byPrice = beyond(d, c, lk.maxEmerg);
      if (!byTime && !byPrice) return;
      if (!byTime)
        notes.push(
          "trava liberada por preço; max_emergente = maior máxima (baixa: menor mínima) dos candles de " +
            "rompimento do EMERGENTE anterior",
        );
      if (d === DOWN)
        notes.push("trava de rearme espelhada na baixa: close < min_emergente anterior OU 10 min");
    }
    if (ended[opp(d)])
      notes.push(
        "EMERGENTE no mesmo fechamento de FALHOU/EXPIRADA da direção oposta (a proibição é só na mesma direção)",
      );
    if (s.lastInvalid && ctx.t - s.lastInvalid.t < cfg.m2.rearmMin * 60)
      notes.push(
        "EMERGENTE a menos de 10 min de uma INVALIDADA: trava de rearme não aplicada (a spec cita só " +
          "FALHOU/EXPIRADA)",
      );
    const lvl = ext(d, w.bars);
    s.state = EMERG;
    s.dir = d;
    s.base = ext(opp(d), w.bars);
    s.maxEmerg = d === UP ? ctx.bar.h : ctx.bar.l;
    s.tEmerg = ctx.t;
    s.emergFromMin = ctx.min - trigger.n;
    s.lock[d] = null;
    const [fields, flags] = withNe(
      {
        ...trend(),
        transicao: `${SEM}→${EMERG}`,
        nivel_rompido: lvl,
        janela_n: trigger.n,
        gatilho: trigger.kind,
      },
      [],
      notes,
    );
    out.push(ev(ctx, "EMERGENTE", fields, flags));
  }

  return {
    /** Passo 2 da seção 5 para cada bloco de 5 min publicado neste fechamento. */
    step5(ctx) {
      s.lastT = ctx.t;
      const events = [];
      let invalidated = false;
      for (const { c5 } of ctx.fives) if (onBlock(ctx, c5, events)) invalidated = true;
      return { events, invalidated };
    },

    /** Passo 3 da seção 5: FALHOU/EXPIRADA → EMERGENTE → SOB_PRESSAO/SAIU_PRESSAO. */
    step1(ctx, opts) {
      if (typeof opts?.invalidatedNow !== "boolean")
        throw new Error(`M2 ${id}.step1: invalidatedNow (boolean) obrigatório`);
      const { invalidatedNow } = opts;
      s.lastT = ctx.t;
      const out = [];
      const c = ctx.bar.c;
      const n = trigger.n;
      const w = windowBefore(ctx.tape, ctx.min, n);
      if (w.ok)
        for (const d of [UP, DOWN]) if (beyond(d, c, ext(d, w.bars))) s.lastBreak[d] = ctx.t;
      const ended = { [UP]: false, [DOWN]: false };

      // FALHOU / EXPIRADA
      if (s.state === EMERG) {
        const d = s.dir;
        const fail = beyond(opp(d), c, s.base);
        const tLim = s.tEmerg + cfg.m2.expireMin * 60;
        const exp = ctx.t >= tLim;
        if (fail || exp) {
          const kind = fail ? "FALHOU" : "EXPIRADA";
          const notes = [];
          if (fail && exp) notes.push("FALHOU e EXPIRADA no mesmo fechamento: registrado FALHOU");
          if (!fail && ctx.t > tLim)
            notes.push(
              "sem candle no minuto exato de t_emergente + 30 min: EXPIRADA no primeiro fechamento depois",
            );
          const [fields, flags] = withNe(
            { ...trend(), transicao: `${EMERG}→${SEM}`, t_limite: tLim },
            haltFrom(ctx, s.emergFromMin),
            notes,
          );
          out.push(ev(ctx, kind, fields, flags));
          s.lock[d] = { t: ctx.t, maxEmerg: s.maxEmerg, kind };
          ended[d] = true;
          clearEmerg();
          s.state = SEM;
          s.dir = null;
        } else if (w.ok) {
          if (beyond(d, c, ext(d, w.bars)))
            s.maxEmerg =
              d === UP ? Math.max(s.maxEmerg, ctx.bar.h) : Math.min(s.maxEmerg, ctx.bar.l);
          else if (beyond(opp(d), c, ext(opp(d), w.bars)))
            out.push(
              ev(
                ctx,
                "caso_nao_especificado",
                {
                  ...trend(),
                  regra: "EMERGENTE",
                  dir_oposta: opp(d),
                  nivel_rompido: ext(opp(d), w.bars),
                  ne: "rompimento na direção oposta com EMERGENTE ativo (sem FALHOU): não avaliado",
                },
                [FLAG.NE],
              ),
            );
        }
      }

      // EMERGENTE (só sem tendência; com tendência confirmada não há EMERGENTE em nenhuma direção). No mesmo
      // fechamento de uma INVALIDADA não sai EMERGENTE (T37: "só INVALIDADA"; não declarar baixa automaticamente).
      const allowedTime = ctx.min <= ctx.ses.closeMin - cfg.m2.noNewLastMin;
      if (s.state === SEM && !invalidatedNow && allowedTime && w.why !== "inicio_sessao") {
        if (!w.ok) out.push(janela1(ctx, "EMERGENTE", w, n));
        else
          for (const d of [UP, DOWN])
            if (beyond(d, c, ext(d, w.bars))) {
              tryEmerg(ctx, d, w, ended, out);
              break;
            }
      }

      // SOB_PRESSAO / SAIU_PRESSAO (nunca no fechamento em que o 5 min invalidou).
      if (s.state === CONF && !invalidatedNow) {
        pressureStep(ctx, pressureN, "pressure", id, shadow, out);
        if (pressureShadowN !== null) pressureStep(ctx, pressureShadowN, "pressureShadow", p3Var, true, out); // prettier-ignore
      }
      return out;
    },

    /** Fechamento regular: todos os estados encerram e não passam para o dia seguinte. */
    finish(ctx) {
      const out = [];
      if (s.pending)
        out.push(
          ev(
            ctx,
            "pendente_descartada",
            {
              ...trend(),
              pendente_t: s.pending.t,
              close5_pendente: s.pending.close,
              motivo_descarte: "fim_pregao",
              ne: "pendência aberta no fechamento regular, sem 5 min completo para resolver: descartada",
            },
            [FLAG.DISC, FLAG.NE],
          ),
        );
      if (s.state !== SEM)
        out.push(
          ev(ctx, "ENCERRADA", {
            ...trend(),
            transicao: `${label()}→${SEM}`,
            motivo_encerramento: "fechamento_regular",
          }),
        );
      s = freshState();
      return out;
    },

    snapshot() {
      let adv = null;
      if (s.state === EMERG) adv = s.lastBreak[s.dir];
      else if (s.state === CONF)
        adv = s.lastBreak[s.dir] === null ? s.tConf : Math.max(s.lastBreak[s.dir], s.tConf);
      const since = adv === null || s.lastT === null ? null : (s.lastT - adv) / 60;
      const lk = (x) => (x ? { ...x } : null);
      return {
        state: s.state,
        dir: s.dir,
        protegido: s.protegido,
        motivo: s.motivo,
        tConf: s.tConf,
        base: s.base,
        maxEmerg: s.maxEmerg,
        tEmerg: s.tEmerg,
        pressure: s.pressure,
        pressureShadow: pressureShadowN === null ? null : s.pressureShadow,
        lastAdvanceT: adv,
        minSinceAdvance: since,
        // [HIPÓTESE] rótulo após cfg.m2.staleAdvanceMin
        semAvanco:
          s.state === CONF && since !== null && since >= cfg.m2.staleAdvanceMin
            ? `sem avanço há ${Math.floor(since)} min`
            : null,
        pending: s.pending ? { ...s.pending } : null,
        escadaLevel: s.escadaLevel,
        pivotLevel: s.pivotLevel,
        lock: { [UP]: lk(s.lock[UP]), [DOWN]: lk(s.lock[DOWN]) },
      };
    },
  };
}
