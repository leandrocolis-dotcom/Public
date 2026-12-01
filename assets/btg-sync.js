// Botão "Atualizar BTG": dispara a leitura na nuvem (rotina do Claude "BTG carteira na nuvem"). Sempre na nuvem,
// nunca no Mac (23/11/2026). Só avisa sucesso com a foto nova gravada.
import { hooks, state } from "./state.js";
import { modal, toast } from "./widgets.js";
import * as cloud from "./cloud.js";
import { syncCloud } from "./cloud-sync.js";
import { btgFireDone, btgResultHtml } from "./btg.js";

const CLOUD_POLL_MS = 4000;
/** Espera máxima pela foto nova. Uma leitura que funciona leva ~1–2 min (sessão na nuvem + 3 chamadas ao BTG +
 *  conferência); passar disso quase sempre é a rotina sem o conector BTG, então avisa logo em vez de 8 min. */
export const CLOUD_LIMIT_MS = 4 * 60000;
/** Duas contas do Claude (o conector do BTG só fica ativo numa por vez): a principal tem prioridade; sem foto nova
 *  em 90 s (uma leitura boa grava em ~50–60 s; sessão sem o conector termina em ~11 s sem gravar), o app pede a 2ª
 *  conta (btg-fire { fallback: true }), se ela estiver configurada. */
export const FALLBACK_AFTER_MS = 90000;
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

/** Aviso de quando a nuvem não grava no prazo: a causa mais comum e onde resolver. */
export const BTG_SLOW_MSG =
  "BTG: a leitura na nuvem não gravou. A causa mais comum é o conector BTG desconectado na conta do Claude da rotina (ele cai quando você conecta o BTG na outra conta): reconecte em claude.ai › Configurações › Conectores › BTGPactual. A Carteira segue com a última foto e atualiza sozinha se a leitura gravar depois."; // prettier-ignore

/** Horários da leitura automática na nuvem (dias úteis, Brasília): tarefa agendada "BTG carteira na nuvem". */
export const BTG_CLOUD_TIMES = ["10h41", "13h41", "16h41", "19h41", "22h41"];

export function btgFailMsg(why) {
  if (why === "nuvem_off")
    return `O botão ainda não dispara a leitura na nuvem (falta ligar o token da rotina). A foto do BTG se atualiza sozinha na nuvem nos dias úteis às ${BTG_CLOUD_TIMES.join(", ")}.`;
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
 * Aviso final quando nenhuma conta do Claude leu o BTG. `fails` = motivo por conta ({ "1": "...", "2": "..." });
 * `noSecond` = a 2ª conta não está configurada na btg-fire (só uma foi tentada).
 */
export function btgBothFailedMsg(fails = {}, noSecond = false) {
  const short = (why) => String(why).split(":")[0].trim(); // "conector BTG desconectado na conta…" sem o passo a passo
  const parts = Object.entries(fails)
    .filter(([, why]) => why)
    .map(([n, why]) => `Conta ${n} do Claude: ${short(why)}.`);
  if (noSecond)
    return `${parts.join(" ")} Só uma conta do Claude está ligada ao botão (segredos BTG_ROUTINE_TOKEN_2 e BTG_ROUTINE_TOKEN da função btg-fire no Supabase). A Carteira segue com a última foto.`; // prettier-ignore
  return `${parts.join(" ")} Reconecte o BTGPactual na conta que deve ler (claude.ai › Configurações › Conectores) e toque em "Reconectei — atualizar". A Carteira segue com a última foto.`; // prettier-ignore
}

/**
 * Pela nuvem: dispara a conta 1; se ela não ler (anotou recusa ou passou de 90 s sem foto), dispara a conta 2 na
 * hora; só avisa que o plug-in está desconectado depois das duas (ou da única configurada) falharem.
 */
async function viaCloud(fire, onChanged) {
  const done = btgFireDone(fire);
  const before = done ? -1 : Date.parse(fire.syncedAt ?? "") || 0;
  const start = Date.now();
  const gotPhoto = (b) => Date.parse(b?.syncedAt ?? "") > before;
  let until = start + CLOUD_LIMIT_MS;
  // conta em leitura agora: "2" se a btg-fire já caiu direto na 2ª (a 1ª recusou o disparo)
  let current = fire.fired === "2" ? "2" : "1";
  const fails = fire.firstWhy ? { 1: fire.firstWhy } : {};
  let canSecond = !!fire.hasFallback && current === "1" && !done;
  let noSecond = !fire.hasFallback && current === "1";
  let since = fire.since;
  let b = done ? await cloud.pullBroker().catch(() => null) : null;
  let failed = null;
  let seenTryAt = null;
  while (!gotPhoto(b) && Date.now() < until) {
    await wait(CLOUD_POLL_MS);
    b = await cloud.pullBroker().catch(() => b);
    if (gotPhoto(b)) break;
    failed = done ? null : btgTryFailed(b, since);
    // a recusa já atribuída à conta 1 (mesma anotação) não vale para a conta 2
    if (failed && seenTryAt && b?.tryAt === seenTryAt) failed = null;
    if (failed && current === "1") seenTryAt = b?.tryAt ?? null;
    const slow = Date.now() - start >= FALLBACK_AFTER_MS;
    if (canSecond && (failed || slow)) {
      fails[current] = failed || "não leu em 90 s";
      canSecond = false;
      const f2 = await cloud.fireBtg({ fallback: true }).catch((e) => ({ ok: false, why: cloud.authMessage(e) })); // prettier-ignore
      if (f2?.ok) {
        current = "2";
        since = f2.since ?? new Date().toISOString(); // a recusa da conta 1 não vale para a 2
        failed = null;
        toast("BTG: a conta 1 do Claude não leu; tentando a conta 2…", "warn", 8000);
        until = Math.max(until, Date.now() + 3 * 60000);
        hooks.render();
        continue;
      }
      if (f2?.why === "sem_conta2") noSecond = true;
      else fails[2] = f2?.why || "disparo recusado";
      break;
    }
    if (failed && !canSecond) {
      fails[current] = failed;
      break;
    }
    hooks.render(); // o botão mostra há quanto tempo espera
  }
  if (!gotPhoto(b)) {
    if (done) return btgReport(false, BTG_SLOW_MSG);
    if (!fails[current] && !failed) fails[current] = "não leu no prazo";
    return btgReport(false, btgBothFailedMsg(fails, noSecond));
  }
  if (await syncCloud({ force: true })) onChanged?.();
  if (b.status === "rejected") return btgReport(false, btgFailMsg(b.statusDetail));
  const pa = b.summary?.offshore?.positionsStale
    ? new Date(b.summary.offshore.positionsAsOf ?? "")
    : null;
  if (pa && Number.isFinite(pa.getTime()))
    return btgReport(true, `Brasil e totais do exterior atualizados, mas a leitura veio SEM as posições do exterior: a tabela segue com a foto de ${String(pa.getDate()).padStart(2, "0")}/${String(pa.getMonth() + 1).padStart(2, "0")} ${String(pa.getHours()).padStart(2, "0")}:${String(pa.getMinutes()).padStart(2, "0")}. Toque em Atualizar BTG de novo; se repetir, a rotina do Claude está com o roteiro antigo.`, true); // prettier-ignore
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
