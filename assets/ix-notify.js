// Motor Intraday V1 — push e deduplicação (seção 6 da spec). Puro; teste tests/ix-engine.test.js.
//
// Regras (spec V1):
// - push: A/B/D (consolidado), EMERGENTE, CONFIRMADA, INVALIDADA de ALTA (só a máquina principal do M2; baixa só
//   na tela e no log, pedido do usuário 14/12/2026) e eventos do M3 (deterioração só na 1ª vez de cada sequência);
// - sem push (card/log): SOB_PRESSAO, SAIU_PRESSAO, FALHOU, EXPIRADA, subida do protegido, invalidacao_pendente,
//   pendente_descartada, janela_incompleta, gradual, C ("confirmação em observação") e toda variante em sombra;
// - A e B no mesmo fechamento: dois registros, UM push "A+B"; variante posterior com alerta de abertura ainda ativo
//   (não invalidado): só card; rearme depois da invalidação pode gerar push;
// - A/B/D e EMERGENTE na mesma direção (alta) com alerta de abertura ativo e dentro de dedupMin [HIPÓTESE: 10 min]:
//   só card; os eventos continuam separados no log. A deduplicação não apaga nem altera registro nenhum.
import { IX_CFG } from "./ix-params.js";

const M1_PUSH = new Set(["A", "B", "D"]);
const M2_PUSH = new Set(["EMERGENTE", "CONFIRMADA", "INVALIDADA"]);
const M2_MAIN = "E5";

export const isM1Alert = (e) => e.mod === "M1" && e.kind === "ALERTA" && M1_PUSH.has(e.var) && !e.shadow; // prettier-ignore
// alerta de abertura deixa de estar ativo ao ser invalidado ou expirar (minuto 60 / fechamento)
export const isM1Invalid = (e) =>
  e.mod === "M1" && (e.kind === "INVALIDADO" || e.kind === "EXPIRADO");

/** O evento, sozinho, é do tipo que pode gerar push? (antes da deduplicação) */
export function pushable(e) {
  if (e.shadow) return false;
  if (isM1Alert(e)) return true;
  // push de tendência só na ALTA (pedido do usuário, 14/12/2026: entrar comprado cedo); baixa fica na tela e no log
  if (e.mod === "M2") return e.var === M2_MAIN && M2_PUSH.has(e.kind) && e.dir === "alta";
  // deterioração: só a passagem de falso para verdadeiro (o M3 registra todo fechamento que satisfaz a regra)
  if (e.mod === "M3")
    return e.kind === "LIMITE" || (e.kind === "DETERIORACAO" && e.primeira === true);
  return false;
}

const DIR_TXT = { alta: "alta", baixa: "baixa" };
const money = (x) => (x == null ? "—" : `US$ ${x.toFixed(2)}`);

function titleOf(sym, group) {
  const e = group[0];
  if (e.mod === "M1") return `${sym}: repique da abertura (${group.map((x) => x.var).join("+")})`;
  if (e.mod === "M2") {
    const d = DIR_TXT[e.dir] ?? "";
    if (e.kind === "EMERGENTE") return `${sym}: ${d} emergente (1 min)`;
    if (e.kind === "CONFIRMADA") return `${sym}: ${d} confirmada (${String(e.motivo ?? "").toLowerCase()})`; // prettier-ignore
    return `${sym}: tendência de ${d} invalidada`;
  }
  if (e.kind === "LIMITE") return `⛔ ${sym}: limite de risco tocado`;
  return `${sym}: posição perdendo força (${e.var})`;
}

function bodyOf(group) {
  const e = group[0];
  if (e.mod === "M1")
    return `Invalidação do padrão ${money(e.min_congelada)} · stop simulado ${money(e.stop)} · alvo ${money(e.alvo)}. Só alerta, não é ordem.`; // prettier-ignore
  if (e.mod === "M2" && e.kind === "CONFIRMADA") return `Fundo protegido ${money(e.protegido_depois ?? e.protegido)}.`; // prettier-ignore
  if (e.mod === "M2" && e.kind === "EMERGENTE") return `Base ${money(e.base_emergente)}: fechar abaixo dela = falhou.`; // prettier-ignore
  if (e.mod === "M2") return `Fechou 5 min além do protegido ${money(e.protegido_antes ?? e.protegido)}.`; // prettier-ignore
  if (e.kind === "LIMITE") return `Preço ${money(e.px ?? e.p)} no seu limite ${money(e.limite ?? e.limit)}.`; // prettier-ignore
  return `Fechamento abaixo de ${money(e.nivel ?? e.level)}.`;
}

/**
 * Consolidação de UM ativo numa sessão. take(eventos de um fechamento ou de uma cotação) → { pushes, cardOnly }.
 * push = { key, sym, t, title, body, seqs }. key é estável (ativo + data + horário + tipos): o servidor pula chaves
 * já enviadas, então refazer a sessão inteira não duplica aviso.
 */
export function createNotifier({ sym, date, cfg = IX_CFG, seg = "regular" }) {
  const tag = SEG_TAG[seg] ?? "";
  const activeM1 = new Map(); // id do alerta → t
  let lastM1PushT = null;
  return {
    take(events) {
      const pushes = [];
      const cardOnly = [];
      for (const e of events) if (isM1Invalid(e)) activeM1.delete(e.alertId ?? e.ref);
      const m1 = events.filter(isM1Alert);
      if (m1.length) {
        const t = m1[0].t;
        if (activeM1.size === 0) {
          pushes.push(mk(sym, date, t, m1, tag));
          lastM1PushT = t;
        } else cardOnly.push(...m1.map((e) => ({ ...ref(e), why: "alerta_de_abertura_ativo" })));
        for (const e of m1) activeM1.set(e.id ?? e.seq, t);
      }
      for (const e of events) {
        if (!pushable(e) || isM1Alert(e)) continue;
        const dedup =
          e.mod === "M2" &&
          e.kind === "EMERGENTE" &&
          e.dir === "alta" &&
          activeM1.size > 0 &&
          lastM1PushT != null &&
          e.t - lastM1PushT <= cfg.dedupMin * 60;
        if (dedup) cardOnly.push({ ...ref(e), why: "dedup_abertura" });
        else pushes.push(mk(sym, date, e.t, [e], tag));
      }
      return { pushes, cardOnly };
    },
  };
}

const ref = (e) => ({ seq: e.seq, mod: e.mod, kind: e.kind, var: e.var, t: e.t });

/** Selo do trecho no título do aviso (pré/pós, 15/12/2026); o regular segue sem selo e com a mesma chave. */
export const SEG_TAG = { pre: " · pré", regular: "", post: " · pós" };

function mk(sym, date, t, group, tag = "") {
  const kinds = group.map((e) => `${e.mod}.${e.kind}.${e.var}`).join("+");
  return {
    key: `ix|${sym}|${date}|${t}|${kinds}`,
    sym,
    t,
    title: titleOf(sym, group) + tag,
    body: bodyOf(group),
    seqs: group.map((e) => e.seq),
  };
}
