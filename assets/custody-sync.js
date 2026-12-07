// Botão "Atualizar IBKR" (e futuras custódias): dispara a leitura na nuvem (rotina do Claude com o conector da
// corretora, via função custody-fire) e espera a tentativa nova em pendulo_custody. Só avisa sucesso com foto nova.
import { hooks, state } from "./state.js";
import { toast } from "./widgets.js";
import * as cloud from "./cloud.js";
import { syncCloud } from "./cloud-sync.js";
import { CUSTODY_NAME } from "./custody.js";

const POLL_MS = 4000;
/** Espera máxima: uma leitura da IBKR que funciona leva ~1–2 min (sessão na nuvem + 3 chamadas + conferência). */
export const CUSTODY_LIMIT_MS = 4 * 60000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const setBusy = (broker, busy) => {
  state.custodySync = { ...(state.custodySync ?? {}), [broker]: busy ? { busy, startedAt: Date.now() } : { busy } }; // prettier-ignore
  hooks.render();
};

export function custodyFailMsg(broker, why) {
  const n = broker === "IBKR" ? "IBKR" : (CUSTODY_NAME[broker] ?? broker);
  if (why === "nuvem_off")
    return `${n}: o botão ainda não dispara a leitura na nuvem (falta a rotina com o conector da corretora e o token dela na função custody-fire). Ver docs/CUSTODIAS.md.`; // prettier-ignore
  return `${n} não atualizado (${why || "falha na leitura"}). A Carteira segue com a última foto.`;
}

/** Marca da última tentativa (gravada ou recusada): muda quando a rotina termina, com ou sem sucesso. */
const mark = (r) =>
  Math.max(Date.parse(r?.lastAttemptAt ?? "") || 0, Date.parse(r?.syncedAt ?? "") || 0);

export async function refreshCustody(broker, onChanged) {
  if (state.custodySync?.[broker]?.busy) return;
  if (!cloud.cloudUser()) return toast(`Entre na sua conta para atualizar da ${broker}.`, "err");
  setBusy(broker, true);
  try {
    const fire = await cloud
      .fireCustody(broker)
      .catch((e) => ({ ok: false, why: cloud.authMessage(e) }));
    if (!fire?.ok) return toast(custodyFailMsg(broker, fire?.why), fire?.why === "nuvem_off" ? "warn" : "bad", 14000); // prettier-ignore
    const before = Math.max(
      Date.parse(fire.attemptAt ?? "") || 0,
      Date.parse(fire.syncedAt ?? "") || 0,
    );
    const until = Date.now() + CUSTODY_LIMIT_MS;
    let row = null;
    while (Date.now() < until) {
      await wait(POLL_MS);
      const rows = await cloud.pullCustody().catch(() => null);
      row = rows?.find((r) => r.broker === broker) ?? row;
      if (mark(row) > before) break;
      hooks.render(); // o botão mostra há quanto tempo espera
    }
    if (!(mark(row) > before))
      return toast(`${broker}: a leitura na nuvem não terminou em 4 min. A causa mais comum é a rotina sem o conector da corretora (claude.ai › Configurações › Conectores). A Carteira segue com a última foto.`, "err", 16000); // prettier-ignore
    if (await syncCloud({ force: true })) onChanged?.();
    if (row.status !== "ok") return toast(custodyFailMsg(broker, row.statusDetail), "err");
    toast(`Posições e caixa atualizados da ${broker}.`, "ok");
  } catch (e) {
    toast(custodyFailMsg(broker, cloud.authMessage(e)), "err");
  } finally {
    setBusy(broker, false);
  }
}
