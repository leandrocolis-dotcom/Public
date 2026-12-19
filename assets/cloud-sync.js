// Carteira: gravação local e sincronia com a nuvem.
import { hooks, state, store } from "./state.js";
import { toast } from "./widgets.js";
import { fmtTime } from "./format.js";
import * as cloud from "./cloud.js";
import { syncTrades } from "./trades.js";
import {
  CURSOR_KEY,
  CURSOR_SLACK,
  DIRTY_KEY,
  STAMPS_KEY,
  applyRemote,
  localBundle,
  mergeBundles,
  planSync,
  stampChanges,
  stampedKeys,
  tracked,
} from "./settings-sync.js";

const hhmm = () => fmtTime(new Date()).slice(0, 5);
let warnedLocalOnly = false;

/** Grava a carteira (ou null) neste aparelho e, se conectado, na nuvem. */
export async function setPortfolio(pf, { push = true } = {}) {
  state.portfolio = pf ? { ...pf, updatedAt: pf.updatedAt ?? new Date().toISOString() } : null;
  if (!pf) state.valuation = null;
  store.set("pendulo.portfolio", state.portfolio);
  if (!push) return;
  if (!cloud.cloudUser()) {
    // Sem login a carteira fica só neste aparelho. Avisa (uma vez por sessão) em vez de falhar em silêncio.
    if (!warnedLocalOnly) {
      warnedLocalOnly = true;
      toast(
        cloud.sessionLost()
          ? "Sua sessão na nuvem expirou: a carteira foi salva só neste aparelho. Entre de novo em Configurações › Conta."
          : "Carteira salva só neste aparelho. Entre na nuvem (Configurações › Conta) para ela aparecer nos outros.",
        "warn",
        12000,
      );
    }
    return;
  }
  state.cloud.busy = true;
  try {
    if (pf) {
      state.portfolio.updatedAt = await cloud.pushPortfolio(state.portfolio);
      await cloud.verifyPortfolio(state.portfolio.updatedAt); // só diz "salvo" depois de reler da nuvem
    } else await cloud.deletePortfolio();
    store.set("pendulo.portfolio", state.portfolio);
    Object.assign(state.cloud, { error: null, syncedAt: hhmm() });
    pushLists();
  } catch (e) {
    state.cloud.error = cloud.authMessage(e);
    toast(
      `Carteira salva neste aparelho, mas não na nuvem: ${state.cloud.error} Tento de novo sozinho em instantes.`,
      "warn",
      12000,
    );
    retrySoon();
  }
  state.cloud.busy = false;
  if (state.prefs.tab === "portfolio") hooks.render();
}

let retryTimer = null;
/** Falha de rede/permissão: tenta sincronizar de novo em 30 s (a cópia local mais nova é enviada). */
function retrySoon() {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    syncCloud({ force: true }).then((changed) => {
      if (changed) watchHandler?.();
      else if (state.prefs.tab === "portfolio" || state.prefs.tab === "settings") hooks.render();
    });
  }, 30000);
}

let watchHandler = null;
/**
 * Mantém os aparelhos em dia: ao voltar para o app, ao recuperar a rede e a cada minuto com o app visível,
 * puxa a carteira da nuvem (independe da atualização de preços, que para com o mercado fechado).
 * onChanged() é chamado quando a carteira local mudou por causa de outro aparelho.
 */
export function watchCloud(onChanged) {
  watchHandler = onChanged;
  const tick = () => {
    if (document.hidden || !cloud.cloudUser()) return;
    syncCloud({ force: true }).then((changed) => changed && onChanged());
  };
  document.addEventListener("visibilitychange", tick);
  addEventListener("online", tick);
  addEventListener("focus", tick);
  setInterval(tick, 60000);
}

/** Puxa/empurra conforme o lado mais recente. Devolve true se a carteira local mudou. */
/** Envia as watchlists para a nuvem (melhor esforço: sem login ou sem rede, ficam só no aparelho). */
export async function pushLists() {
  if (!cloud.cloudUser()) return;
  try {
    await cloud.pushWatchlists(state.prefs.watchlists ?? []);
  } catch {
    /* tenta de novo na próxima sincronização */
  }
}

/**
 * O que a sincronia trouxe de novo para avisar (null = nada que mereça aviso). Antes, qualquer diferença
 * (inclusive a 1ª leitura da foto do BTG ao abrir o app) virava "Carteira atualizada a partir da nuvem", mesmo
 * com a foto de dias atrás. Agora: só foto do BTG mais nova que a última já vista neste aparelho (`seen`), com a
 * hora dela, ou carteira trocada em outro aparelho (havia carteira local e nenhuma foto nova explica a troca).
 */
export function cloudNews({ pulled = false, hadLocal = false, broker = null, seen = null } = {}) {
  const at = Date.parse(broker?.syncedAt ?? "");
  const fresh = broker?.status === "ok" && Number.isFinite(at) && !(at <= Date.parse(seen ?? ""));
  if (fresh && seen) {
    const d = new Date(broker.asOf ?? broker.syncedAt);
    const when = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ${fmtTime(d).slice(0, 5)}`; // prettier-ignore
    const stale = broker.summary?.offshore?.positionsStale ? " (exterior: só totais; ativo a ativo da foto anterior)" : ""; // prettier-ignore
    return `Foto nova do BTG de ${when}${stale}.`;
  }
  if (pulled && hadLocal && !fresh) return "Carteira atualizada a partir de outro aparelho.";
  return null;
}

export async function syncCloud({ force = false } = {}) {
  if (!cloud.cloudUser()) return false;
  if (!force && Date.now() - state.cloud.pulledAt < 60000) return false;
  state.cloud.pulledAt = Date.now();
  state.cloud.busy = true;
  let changed = false;
  let pulled = false;
  const hadLocal = !!state.portfolio?.holdings?.length;
  state.cloud.news = null;
  try {
    const remote = await cloud.pullPortfolio();
    const act = cloud.reconcile(state.portfolio, remote);
    if (act === "pull") {
      // carteira vazia na nuvem = apagada em outro aparelho
      // leitura do BTG com o exterior todo em caixa (0 posições) segue sendo a carteira: o Brasil e o caixa
      // aparecem (15/12/2026: tudo vendido no exterior e a aba sumia, Brasil junto)
      state.portfolio = remote.holdings?.length || remote.source === "BTG" ? remote : null;
      if (!state.portfolio) state.valuation = null;
      store.set("pendulo.portfolio", state.portfolio);
      changed = true;
      pulled = true;
    } else if (act === "push") {
      state.portfolio.updatedAt = await cloud.pushPortfolio(state.portfolio);
      store.set("pendulo.portfolio", state.portfolio);
    }
    Object.assign(state.cloud, { error: null, syncedAt: hhmm() });
    pushLists();
    if (await syncTrades()) changed = true;
    await syncSettings(); // edições: redesenha pelo initSettingsSync, sem o aviso de carteira
    const broker = await cloud.pullBroker().catch(() => state.broker ?? null);
    if (broker?.syncedAt !== state.broker?.syncedAt) {
      changed = true;
      state.brokerHist = broker
        ? await cloud.pullBrokerHist().catch(() => state.brokerHist ?? [])
        : [];
      state.brokerDaily = broker
        ? await cloud.pullBrokerDaily().catch(() => state.brokerDaily ?? [])
        : [];
      state.offPerf = broker ? await cloud.pullOffshorePerf().catch(() => state.offPerf ?? []) : [];
    }
    state.broker = broker;
    const seen = store.get("pendulo.btgSeen", null);
    state.cloud.news = cloudNews({ pulled, hadLocal, broker, seen });
    // 1ª leitura neste aparelho só marca a foto como vista (sem aviso: não é novidade, é a foto vigente)
    if (
      broker?.status === "ok" &&
      broker.syncedAt &&
      !(Date.parse(broker.syncedAt) <= Date.parse(seen ?? ""))
    )
      store.set("pendulo.btgSeen", broker.syncedAt);
    const cust = await cloud.pullCustody().catch(() => state.custody ?? []);
    if (JSON.stringify(cust.map((c) => [c.broker, c.syncedAt, c.lastAttemptAt])) !== JSON.stringify((state.custody ?? []).map((c) => [c.broker, c.syncedAt, c.lastAttemptAt])))
      changed = true; // prettier-ignore
    state.custody = cust;
  } catch (e) {
    state.cloud.error = cloud.authMessage(e);
    if (!cloud.cloudUser())
      state.cloud.error = "Sessão expirada. Entre de novo em Configurações › Conta.";
  }
  state.cloud.busy = false;
  return changed;
}

// ───────────── edições do usuário na nuvem (assets/settings-sync.js) ─────────────
let rawSet = null;
let rawGet = null;
let rawDel = null;
let stamps = {};
let settingsTimer = null;
let settingsBusy = null;
let onSettingsApplied = null;

/**
 * Liga a sincronia das edições: toda gravação local das chaves acompanhadas ganha carimbo e sobe para a
 * nuvem em ~1,5 s; edições vindas de outro aparelho chamam onApplied(chaves de armazenamento).
 */
export function initSettingsSync(onApplied) {
  if (rawSet || typeof localStorage === "undefined") return;
  onSettingsApplied = onApplied;
  const P = Storage.prototype;
  rawSet = P.setItem;
  rawGet = P.getItem;
  rawDel = P.removeItem;
  try {
    stamps = JSON.parse(rawGet.call(localStorage, STAMPS_KEY) ?? "{}") ?? {};
  } catch {
    stamps = {};
  }
  const touch = (store, k, next) => {
    const old = rawGet.call(store, k);
    return () => {
      const before = { ...stamps };
      stampChanges(k, old, next, stamps);
      rawSet.call(localStorage, STAMPS_KEY, JSON.stringify(stamps));
      markDirty(stampedKeys(before, stamps));
      clearTimeout(settingsTimer);
      settingsTimer = setTimeout(() => syncSettings(), 1500);
    };
  };
  P.setItem = function (k, v) {
    if (this !== localStorage || !tracked(k)) return rawSet.call(this, k, v);
    const after = touch(this, k, String(v));
    rawSet.call(this, k, v);
    after();
  };
  P.removeItem = function (k) {
    if (this !== localStorage || !tracked(k)) return rawDel.call(this, k);
    const after = touch(this, k, null);
    rawDel.call(this, k);
    after();
  };
}

const readJson = (k, dflt) => {
  try {
    return JSON.parse(rawGet.call(localStorage, k) ?? "null") ?? dflt;
  } catch {
    return dflt;
  }
};
/** Chaves editadas aqui e ainda não gravadas na nuvem (sobrevivem a fechar o app). */
function markDirty(keys) {
  if (!keys.length) return;
  const d = new Set(readJson(DIRTY_KEY, []));
  for (const k of keys) d.add(k);
  rawSet.call(localStorage, DIRTY_KEY, JSON.stringify([...d]));
}

/**
 * Puxa, mescla (a edição mais nova vence, chave a chave) e grava. Devolve true se algo local mudou.
 * Incremental (19/12/2026, egress do Supabase): baixa só o que mudou na nuvem depois do cursor e grava só as
 * chaves editadas aqui (supabase/settings-delta.sql). Sem as funções no banco, cai no caminho antigo (linha
 * inteira).
 */
export async function syncSettings() {
  if (!rawSet || !cloud.cloudUser()) return false;
  if (settingsBusy) return settingsBusy;
  settingsBusy = (async () => {
    try {
      const get = (k) => rawGet.call(localStorage, k);
      const uid = cloud.cloudUser()?.id ?? null;
      const cursor = readJson(CURSOR_KEY, null);
      const since = cursor?.uid === uid && cursor.cur > 0 ? cursor.cur : 0;
      const delta = await cloud.pullSettingsSince(since ? Math.max(1, since - CURSOR_SLACK) : 0);
      const local = localBundle(get, stamps);
      let merged, pull, put, push;
      if (delta) {
        const dirty = readJson(DIRTY_KEY, []);
        ({ merged, pull, put } = planSync(local, delta.data, { full: !since, dirty }));
      } else {
        const remote = (await cloud.pullSettings())?.data ?? {};
        ({ merged, pull, push } = mergeBundles(local, remote));
      }
      let touched = [];
      if (pull.length) {
        touched = applyRemote(pull, merged, {
          get,
          set: (k, v) => rawSet.call(localStorage, k, v),
          del: (k) => rawDel.call(localStorage, k),
        });
        for (const k of pull) stamps[k] = merged[k].at;
        rawSet.call(localStorage, STAMPS_KEY, JSON.stringify(stamps));
      }
      if (delta) {
        // edições feitas durante a leitura ficam para a próxima: só limpa o que foi gravado
        const sent = Object.keys(put);
        // cursor = o que esta leitura viu; NUNCA o "s" da própria gravação: outro aparelho pode ter gravado entre a
        // leitura e a gravação (s no meio) e ficaria para sempre abaixo do cursor (QA 19/12/2026). A gravação
        // própria volta uma vez na próxima leitura (pequena, a mescla é idempotente).
        const cur = Math.max(since, delta.cur);
        if (sent.length) await cloud.putSettings(put);
        const left = readJson(DIRTY_KEY, []).filter(
          (k) => !sent.includes(k) || stamps[k] !== put[k].at,
        );
        rawSet.call(localStorage, DIRTY_KEY, JSON.stringify(left));
        if (cur > 0) rawSet.call(localStorage, CURSOR_KEY, JSON.stringify({ uid, cur }));
      } else if (push) await cloud.pushSettings(merged);
      if (touched.length) onSettingsApplied?.(touched);
      return touched.length > 0;
    } catch {
      return false; // sem rede: tenta de novo na próxima sincronia (a cada minuto ou ao voltar ao app)
    } finally {
      settingsBusy = null;
    }
  })();
  return settingsBusy;
}
