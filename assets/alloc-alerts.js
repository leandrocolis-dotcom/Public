// Avisos da Carteira › Alocação com o app FECHADO (Edge Function `push`, a cada minuto no pré/pregão/pós e de 10 em
// 10 min fora). Puro: lê o estado que o app grava na nuvem (pendulo_settings, chaves "pendulo.alloc|a.SYM") e a
// cotação de agora. Não recalcula níveis (precisariam do diário): usa os que o app gravou (só sobem).
// Mesmas regras de emergência/conferir/sem proteção de assets/alloc-engine.js (manter iguais).
import { momentOf } from "./alloc-engine.js";

const fin = (x) => Number.isFinite(x);
const SEP = "|";
const money = (x) => `US$ ${x.toFixed(x < 10 ? 3 : 2)}`;

/** Estados por ativo a partir do objeto data da pendulo_settings ({ "pendulo.alloc|a.SYM": { v, at } }). */
export function allocStates(settings) {
  const out = {};
  for (const [k, cell] of Object.entries(settings ?? {})) {
    if (!k.startsWith(`pendulo.alloc${SEP}a.`) || !cell?.v) continue;
    out[k.slice(`pendulo.alloc${SEP}a.`.length)] = cell.v;
  }
  return out;
}

/** Preço de agora: estendido (pré/pós/noite) se for mais novo que o regular. */
export function livePrice(q) {
  if (!q) return null;
  if (q.xp > 0 && (q.xt ?? 0) >= (q.t ?? 0)) return q.xp;
  return q.p > 0 ? q.p : null;
}

/**
 * Avisos de um usuário. states = { SYM: estado salvo }, held = { SYM: qty } da carteira na nuvem,
 * quotes = { SYM: cotação }, regular = pregão regular aberto. Chave por dia + ativo + tipo (não repete no dia).
 */
export function allocAlerts({
  states,
  held = {},
  quotes = {},
  now = Date.now(),
  regular = false,
  today,
}) {
  const out = [];
  const moment = momentOf(now, regular);
  for (const [sym, st] of Object.entries(states ?? {})) {
    const qty = held[sym];
    if (!(qty > 0)) continue; // posição zerada: nada a proteger
    const p = livePrice(quotes[sym]);
    if (!fin(p)) continue;
    const lv = st.lv ?? {};
    const stop = st.stop;
    const on = (x) => x && ["ativo", "cruzou"].includes(x.state);
    const active = on(stop);
    const booked = active || Object.values(st.lad ?? {}).some(on);
    const hard = fin(st.hard) ? st.hard : lv.cat;
    const push = (kind, title, body) =>
      out.push({ key: `alloc|${today}|${sym}|${kind}`, title, body, tag: `alloc-${sym}`, url: "./?tab=alloc" }); // prettier-ignore
    if (active && !stop.ok && p <= stop.price) {
      push("verificar", `🔎 Conferir stop: ${sym}`, `O preço (${money(p)}) passou do seu stop (${money(stop.price)}). Ele pode ter executado: confira a custódia no BTG antes de qualquer outra venda.`); // prettier-ignore
      continue;
    }
    if (!active && fin(lv.cat) && p <= lv.cat) {
      push("emergencia", `⚠ Emergência: ${sym}`, `Sem stop no BTG e o preço (${money(p)}) está abaixo do nível de catástrofe (${money(lv.cat)}). Abra a Alocação: zerar.`); // prettier-ignore
      continue;
    }
    if (!st.rescue && fin(st.pstop) && p <= st.pstop && (!active || stop.price < st.pstop)) {
      push("limite", `⛔ Limite de perda: ${sym}`, `O preço (${money(p)}) passou do seu limite de perda do principal (${money(st.pstop)}). Abra a Alocação: zerar ou stop de resgate.`); // prettier-ignore
      continue;
    }
    if (stop?.state === "cancelado" && now - (stop.at ?? now) > 30 * 60_000) {
      push("semprotecao", `🛡 Sem proteção: ${sym}`, `Você cancelou o stop de ${sym} e ainda não informou o novo. Digite o stop GTC de ${Math.floor(qty)} ações${fin(hard) ? ` em ${money(hard)}` : ""}.`); // prettier-ignore
      continue;
    }
    if (fin(lv.s3) && p < lv.s3) {
      push("s3", `🟠 ${sym} abaixo de S3`, `Preço ${money(p)} abaixo do nível de invalidação (${money(lv.s3)}). Se fechar assim, a Alocação manda zerar; abaixo por 15 min no pregão vira emergência.`); // prettier-ignore
      continue;
    }
    if (!booked && moment === "fechar")
      push("semstop", `⏰ ${sym} sem stop antes das 20h`, `Depois das 20h (Brasília) não dá para mexer no BTG. Digite o stop GTC de ${Math.floor(qty)} ações${fin(hard) ? ` em ${money(hard)}` : ""}.`); // prettier-ignore
    else if (!booked && (moment === "abertura" || moment === "pregao"))
      push("semstop-dia", `🛡 ${sym} sem stop no BTG`, `Nenhum stop informado para ${sym}. Se o preço desabar, nada sai sozinho. Digite o hard stop GTC de ${Math.floor(qty)} ações${fin(hard) ? ` em ${money(hard)}` : ""} e toque em Digitei na Alocação.`); // prettier-ignore
  }
  return out;
}
