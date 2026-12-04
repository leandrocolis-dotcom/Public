// Botão "Atualizar BTG": dispara a leitura na nuvem (rotina do Claude "BTG carteira (botão do app)"). Sempre na nuvem,
// nunca no Mac (23/11/2026). Desde 04/12/2026 (pedido do usuário) a leitura do BTG só acontece por este botão ou pelo
// "Reconectei — atualizar": sem horário automático. Só avisa sucesso com a foto nova gravada.
import { hooks, state } from "./state.js";
import { modal, toast } from "./widgets.js";
import * as cloud from "./cloud.js";
import { syncCloud } from "./cloud-sync.js";
import { btgFireDone, btgResultHtml } from "./btg.js";

const CLOUD_POLL_MS = 4000;
/** Espera máxima: o servidor tenta até 3 vezes (pendulo_btg_watch, supabase/btg-watch.sql; ~1 min cada quando dá
 *  certo, até 5 min cada quando não fecha), então o app acompanha até 16 min pelo estado gravado em pendulo_broker. */
export const CLOUD_LIMIT_MS = 16 * 60000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Resultado da atualização em pop-up (01/12/2026, pedido do usuário: os avisos saíram do cartão Contas BTG).
 * `ok` = atualizou; senão mostra o motivo e os botões para reconectar o conector e tentar de novo.
 */
export function btgReport(ok, msg, partial = false) {
  modal(btgResultHtml(ok, msg, partial));
}

const setBusy = (busy, startedAt = state.btgSync?.startedAt) => {
  state.btgSync = busy ? { busy, startedAt: startedAt ?? Date.now() } : { busy };
  hooks.render();
};

/** Aviso quando o app passou do prazo sem resposta do servidor (raro: o servidor encerra antes com ok/falhou). */
export const BTG_SLOW_MSG =
  "BTG: a leitura na nuvem ainda não terminou. A Carteira segue com a última foto e atualiza sozinha quando a leitura gravar."; // prettier-ignore

/** Conector BTG desconectado (a rotina anotou): o único caso em que o botão não atualiza por causa do BTG. */
export const BTG_DISCONNECTED_MSG =
  "O conector BTGPactual está desconectado na conta do Claude da rotina. Reconecte em claude.ai › Configurações › Conectores › BTGPactual e toque em \"Reconectei — atualizar\". A Carteira segue com a última foto."; // prettier-ignore

/** O servidor tentou 3 vezes e nenhuma leitura fechou (o conector respondeu, mas a cópia veio ilegível). */
export const btgRetriesMsg = (detail) =>
  `BTG não atualizado depois de 3 tentativas automáticas${detail ? ` (${String(detail).slice(0, 160)})` : ""}. Toque em Atualizar BTG de novo. A Carteira segue com a última foto.`; // prettier-ignore

export function btgFailMsg(why) {
  if (why === "nuvem_off")
    return "O botão ainda não dispara a leitura na nuvem (falta ligar o token da rotina na função btg-fire).";
  if (/paused/i.test(why ?? ""))
    return "BTG: a rotina ligada ao botão está pausada. Em claude.ai › Code › Rotinas, abra a rotina do BTG e retome (ou gere o token da API da rotina ativa e troque os segredos BTG_ROUTINE_URL/BTG_ROUTINE_TOKEN da função btg-fire). A Carteira segue com a última foto."; // prettier-ignore
  if (/HTTP 40[13]|unauthori[sz]ed|forbidden|invalid.*token/i.test(why ?? ""))
    return "BTG: o token da rotina do botão foi recusado (expirou ou foi trocado). Gere um novo em claude.ai › Code › Rotinas › BTG › API e grave em BTG_ROUTINE_TOKEN da função btg-fire. A Carteira segue com a última foto."; // prettier-ignore
  return `BTG não atualizado (${why || "falha na leitura"}). A Carteira segue com a última foto.`;
}

/**
 * A rotina anotou que tentou e NÃO gravou (pendulo_btg_note) depois do disparo? Devolve o motivo; o app para de
 * esperar na hora. `since` = hora do disparo (ISO).
 */
export function btgTryFailed(b, since) {
  const t = Date.parse(b?.tryAt ?? "");
  const s = Date.parse(since ?? "");
  if (!Number.isFinite(t) || !Number.isFinite(s) || t < s - 5000) return null;
  if (Date.parse(b?.syncedAt ?? "") >= t) return null; // gravou depois da anotação
  return b.tryDetail || "a leitura na nuvem não gravou";
}

/**
 * Espera a leitura disparada: foto nova = sucesso; estado do servidor (pendulo_broker.fire_state) "desconectado" ou
 * "falhou" = aviso; "lendo" = segue esperando (o servidor repete sozinho até 3 vezes). Sem obrigação de 2ª conta.
 */
async function viaCloud(fire, onChanged) {
  const before = btgFireDone(fire) ? -1 : Date.parse(fire.syncedAt ?? "") || 0;
  const start = Date.now();
  const gotPhoto = (b) => Date.parse(b?.syncedAt ?? "") > before;
  let b = await cloud.pullBroker().catch(() => null);
  while (!gotPhoto(b) && Date.now() - start < CLOUD_LIMIT_MS) {
    if (b?.fireState === "desconectado") return btgReport(false, BTG_DISCONNECTED_MSG);
    if (b?.fireState === "falhou") {
      const why = b.fireDetail ?? "";
      return btgReport(
        false,
        /rotina recusou|não respondeu/.test(why) ? btgFailMsg(why) : btgRetriesMsg(why),
      );
    }
    if (b?.fireState === "ok") break; // leitura fechou sem foto mais nova (a do app já era a mais recente)
    if (state.btgSync?.busy) state.btgSync.attempt = b?.fireAttempt ?? 1;
    hooks.render(); // o botão mostra há quanto tempo espera e a tentativa
    await wait(CLOUD_POLL_MS);
    b = await cloud.pullBroker().catch(() => b);
  }
  if (!gotPhoto(b)) {
    if (b?.fireState === "ok") return btgReport(true, "O BTG foi lido e a Carteira já estava com a foto mais recente."); // prettier-ignore
    return btgReport(false, BTG_SLOW_MSG);
  }
  if (await syncCloud({ force: true })) onChanged?.();
  if (b.status === "rejected") return btgReport(false, btgFailMsg(b.statusDetail));
  const pa = b.summary?.offshore?.positionsStale
    ? new Date(b.summary.offshore.positionsAsOf ?? "")
    : null;
  if (pa && Number.isFinite(pa.getTime()))
    return btgReport(true, `Brasil e totais do exterior atualizados, mas a leitura veio SEM as posições do exterior: a tabela segue com a foto de ${String(pa.getDate()).padStart(2, "0")}/${String(pa.getMonth() + 1).padStart(2, "0")} ${String(pa.getHours()).padStart(2, "0")}:${String(pa.getMinutes()).padStart(2, "0")}. Toque em Atualizar BTG de novo para tentar trazer as posições.`, true); // prettier-ignore
  const at = new Date(b.syncedAt);
  btgReport(true, `Posições e valores atualizados do BTG às ${at.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.`); // prettier-ignore
}

/** `reconnected`: o usuário refez o login do conector BTG no claude.ai ("Reconectei"): marca a hora e lê na hora. */
export async function refreshBtg(onChanged, { reconnected = false } = {}) {
  if (state.btgSync?.busy) return;
  if (!cloud.cloudUser()) return toast("Entre na sua conta para atualizar do BTG.", "err");
  setBusy(true);
  try {
    const fire = await cloud
      .fireBtg({ reconnected })
      .catch((e) => ({ ok: false, why: cloud.authMessage(e) }));
    if (fire?.ok) return await viaCloud(fire, onChanged);
    btgReport(false, btgFailMsg(fire?.why));
  } catch (e) {
    btgReport(false, btgFailMsg(cloud.authMessage(e)));
  } finally {
    setBusy(false);
  }
}
