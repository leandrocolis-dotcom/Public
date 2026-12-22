// Atualizações de preço fora do canal de tempo real (antes espalhadas em app.js):
// - carteira com preço velho no pré/pregão/pós (refreshHeld, a cada 30 s no máximo);
// - sessão noturna 20:00–4:00 de NY (refreshNight, a cada minuto);
// - botão ⟳ / gesto na haste do pêndulo da Início (refreshPendulum).
// Toda cotação trazida aqui passa por `injectQuotes`: entra na central (outras telas não buscam de novo) e na
// base ao vivo do app (state.liveRaw). O app entrega rebuild/render/scheduleRender/toast em `makeLiveRefresh`.
import { barsKey, refreshBars } from "./bars-hub.js";
import { fmtTime } from "./format.js";
import { mergeQuotes, quoteTime, staleHeld } from "./live-feed.js";
import { fetchJSON } from "./net.js";
import { noteNight } from "./night-trail.js";
import { absorb, demandSyms, hub, nightStamp } from "./quote-hub.js";
import { REGIME_SYMS } from "./regime-history.js";
import { overnightOpen, symOpen } from "./sessions.js";
import { state } from "./state.js";

// setores dos EUA (Mercados › Visão geral): de madrugada valem os negócios noturnos de cada ETF, não o futuro
const NIGHT_ALWAYS = ["XLK", "XLC", "XLY", "XLF", "XLI", "XLV", "XLE", "XLB", "XLP", "XLU", "XLRE"];
const heldSyms = () => (state.portfolio?.holdings ?? []).map((h) => h.sym);

/** Junta cotações na central e na base ao vivo. Devolve true se a base mudou (o chamador refaz a conta). */
export function injectQuotes(quotes) {
  absorb(quotes);
  if (!state.liveRaw) return false;
  const next = mergeQuotes(state.liveRaw, quotes, "rest"); // busca fresca: pc/volume entram mesmo com preço do streamer mais novo
  if (next === state.liveRaw) return false;
  state.liveRaw = next;
  return true;
}

export function makeLiveRefresh({ rebuild, render, scheduleRender, toast }) {
  // Carteira aberta: posição com preço velho (mais de 60 s) e mercado dela negociando é buscada direto, no
  // máximo a cada 30 s. Cobre o que o canal ainda não traz (sem login, ativo fora da presença) e o pré/pós ralo.
  let heldAt = 0;
  let heldBusy = false;
  const heldFull = new Map(); // ativo -> última busca completa (pc, volume)
  const heldTried = new Map(); // ativo -> última tentativa (o que não negocia no pré/pós não é pedido a cada 30 s)
  function refreshHeld(now = Date.now()) {
    if (heldBusy || now - heldAt < 30_000 || !state.liveRaw || state.loading) return;
    const open = heldSyms().filter((x) => symOpen(x, now));
    const stale = staleHeld(
      open.filter((x) => now - (heldTried.get(x) ?? 0) > 120_000),
      state.liveRaw.quotes,
      now / 1000,
    );
    // o streamer mantém a hora do preço sempre nova, então "preço velho" nunca dispara: a cada 10 min a carteira
    // aberta é buscada inteira mesmo assim (fechamento anterior, volume e máx./mín. do dia certos; QA 14/12/2026)
    const due = open.filter((x) => now - (heldFull.get(x) ?? 0) > 600_000);
    const syms = [...new Set([...stale, ...due])].slice(0, 60);
    if (!syms.length) return;
    heldAt = now;
    heldBusy = true;
    for (const x of syms) (heldTried.set(x, now), heldFull.set(x, now));
    fetchJSON(`api/quotes?only=1&extra=${encodeURIComponent(syms.join(","))}`)
      .then((j) => {
        const before = state.liveRaw.quotes;
        if (!injectQuotes(j?.quotes)) return;
        // trouxe preço novo: volta a valer o ritmo de 30 s; sem novidade, espera 2 min
        for (const x of syms)
          if (quoteTime(state.liveRaw.quotes[x]) > quoteTime(before[x])) heldTried.delete(x);
        rebuild({ fromFeed: true });
        const typing = document.activeElement?.closest?.("#view input, #view textarea, #view select"); // prettier-ignore
        if (!document.hidden && !typing) scheduleRender();
      })
      .catch(() => {})
      .finally(() => (heldBusy = false));
  }

  // Sessão noturna (corretoras 24h): o canal não tem esse preço (o Yahoo só o expõe por ativo, no gráfico);
  // a carteira pede a cada minuto em api/quotes?night= e aplica por cima do pós.
  // No pré e no pregão segue valendo para quem ainda não negociou (nightStamp): só busca, uma vez, o que falta.
  let nightBusy = false;
  let preTried = { at: 0, syms: new Set() };
  async function refreshNight() {
    // carteira + ativos das telas abertas (Watchlist, IFR...), até 50 em lotes de 25 (limite da API)
    const ok = (x) => /^[A-Z]{1,5}(-[A-Z])?$/.test(x);
    const held = heldSyms().filter(ok);
    const stamp = nightStamp();
    const inNight = overnightOpen();
    let syms = [...new Set([...demandSyms(Date.now(), held), ...NIGHT_ALWAYS])]
      .filter(ok)
      .slice(0, 50);
    if (!stamp || !syms.length) {
      hub.night = null;
      if (state.night) {
        state.night = null;
        if (state.base) rebuild();
      }
      return;
    }
    if (nightBusy || document.hidden) return;
    if (!inNight) {
      if (!state.liveRaw) return; // sem cotação ainda: não dá para saber quem já negociou no pré
      if (preTried.at !== stamp) preTried = { at: stamp, syms: new Set() };
      if (hub.night && stamp - hub.night.at > 8 * 3600_000) hub.night = state.night = null; // noite de outro dia (app congelado)
      const has = (x) => hub.night?.q?.[x] || preTried.syms.has(x);
      const last = (x) => Math.max(quoteTime(state.liveRaw.quotes[x]), quoteTime(hub.quotes[x]));
      syms = syms.filter((x) => !has(x) && last(x) * 1000 < stamp);
      if (!syms.length) return;
    }
    nightBusy = true;
    try {
      const lots = [syms.slice(0, 25), syms.slice(25)].filter((l) => l.length);
      const rs = await Promise.all(lots.map((l) => fetchJSON(`api/quotes?night=${encodeURIComponent(l.join(","))}`))); // prettier-ignore
      // no pré: o que já se sabia da noite fica, e a hora é a do fim dela
      const q = Object.assign({}, inNight ? null : hub.night?.q, ...rs.map((r) => r.night ?? {}));
      const at = inNight ? Date.parse(rs[0]?.fetched_at) || Date.now() : stamp;
      if (!inNight) for (const x of syms) preTried.syms.add(x);
      hub.night = { at, q };
      if (inNight) noteNight(q, at); // trilha da noite: o gráfico da janela do ativo passa por esses negócios
      state.night = { at, q: Object.fromEntries(held.filter((s) => q[s]).map((s) => [s, q[s]])) };
      if (state.base) {
        rebuild();
        scheduleRender();
      }
    } catch {
      // sem preço noturno: segue o pós da véspera
    } finally {
      nightBusy = false;
    }
  }

  /**
   * Botão ⟳ do pêndulo: atualiza SÓ o pêndulo, na hora (cotações das razões e barras de 5 min furando o cache
   * de 60 s da borda). `silent`: pedido pelo gesto na haste (pend-touch.js), sem aviso na tela.
   */
  async function refreshPendulum({ silent = false } = {}) {
    if (state.pendBusy) return;
    state.pendBusy = true;
    render();
    const [qR, bR] = await Promise.allSettled([
      fetchJSON(
        `api/quotes?only=1&extra=${encodeURIComponent(REGIME_SYMS.join(","))}&r=${Date.now()}`,
      ),
      refreshBars(barsKey({ symbols: REGIME_SYMS, win: "short" })),
    ]);
    if (qR.status === "fulfilled" && injectQuotes(qR.value?.quotes)) rebuild({ fromFeed: true });
    state.pendBusy = false;
    const fail = [qR.status === "rejected" && "cotações", bR.status === "rejected" && "barras de 5 min"].filter(Boolean); // prettier-ignore
    if (fail.length < 2) state.pendAt = Date.now();
    render();
    if (silent) return;
    if (fail.length === 2)
      toast("Pêndulo: falha ao atualizar (cotações e barras). Tente de novo em instantes.", "bad"); // prettier-ignore
    else if (fail.length)
      toast(`Pêndulo atualizado às ${fmtTime(new Date())}, sem ${fail[0]}.`, "warn"); // prettier-ignore
    else toast(`Pêndulo atualizado às ${fmtTime(new Date())}.`, "ok", 2500);
  }

  return { refreshHeld, refreshNight, refreshPendulum };
}
