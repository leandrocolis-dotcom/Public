// Hierarquia das telas editável pelo usuário (14/12/2026, pedido do usuário): arrastar uma sub-aba para o menu
// principal a promove a seção própria; arrastar uma seção de uma tela só para a barra de sub-abas a rebaixa.
// Puro: recebe as seções-base (GROUPS de state.js) e o mapa salvo `prefs.navMove` = { idDaAba: destino },
// destino = "main" (seção própria) ou o id da seção (com o lado do mercado opcional: "market:off").
// Nada é apagado: tirar a entrada do mapa devolve a aba à seção de origem.

/** Id da seção criada para uma aba promovida. */
export const soloId = (tab) => `t:${tab}`;

/** Seção-base de uma aba. */
const baseOf = (base, tab) => base.find((g) => g.tabs.includes(tab)) ?? null;

/**
 * Mapa limpo: só abas conhecidas e destinos que mudam algo (voltar à seção de origem, ou promover a aba que
 * já é a única da sua seção, não é mudança e sai do mapa).
 */
export function cleanMove(base, move = {}) {
  const out = {};
  for (const [tab, to] of Object.entries(move ?? {})) {
    const b = baseOf(base, tab);
    if (!b || typeof to !== "string" || !to) continue;
    if (to === "main" ? b.tabs.length === 1 : to.split(":")[0] === b.id) continue;
    out[tab] = to;
  }
  return out;
}

/**
 * Seções efetivas: as de base sem as abas que saíram, + uma seção por aba promovida (logo depois da seção de
 * origem), + as abas rebaixadas no fim da seção de destino (e do lado, em Mercados). Seção que fica vazia some;
 * destino que não existe mais devolve a aba à origem. `names` = { id: rótulo }, `info` = { id: frase }.
 */
export function navGroups(base, move = {}, names = {}, info = {}) {
  const mv = cleanMove(base, move);
  const out = [];
  for (const g of base) {
    const keep = g.tabs.filter((t) => !mv[t]);
    out.push({
      ...g,
      tabs: keep,
      ...(g.segs
        ? { segs: g.segs.map((s) => ({ ...s, tabs: s.tabs.filter((t) => !mv[t]) })) }
        : {}),
    });
    for (const t of g.tabs)
      if (mv[t] === "main")
        out.push({
          id: soloId(t),
          label: names[t] ?? t,
          q: info[t] ?? "",
          tabs: [t],
          base: g.id,
          solo: true,
        });
  }
  for (const [t, to] of Object.entries(mv)) {
    if (to === "main") continue;
    const [gid, side] = to.split(":");
    const g = out.find((x) => x.id === gid && x.tabs.length);
    if (!g) {
      // destino sumiu: volta à origem, no lugar de sempre (ordem da seção-base)
      const bg = baseOf(base, t);
      const b = out.find((x) => x.id === bg.id);
      const back = (list, all) => all.filter((x) => x === t || list.includes(x));
      b.tabs = back(b.tabs, bg.tabs);
      if (b.segs) b.segs = b.segs.map((s, k) => ({ ...s, tabs: back(s.tabs, bg.segs[k].tabs) }));
      continue;
    }
    g.tabs.push(t);
    const seg = g.segs?.find((s) => s.id === side) ?? g.segs?.[0];
    if (seg) seg.tabs.push(t);
  }
  return out.filter((g) => g.tabs.length);
}

/**
 * Próximo mapa depois de soltar a aba `tab`: `to` = "main" (menu principal) ou chave da barra de sub-abas
 * ("wallet", "market:off"…). Devolve o mapa já limpo.
 */
export function nextMove(base, move = {}, tab, to) {
  return cleanMove(base, { ...(move ?? {}), [tab]: to });
}

/** Máximo de seções no menu principal: 7 cabem no dock de 390 px com toque ≥ 40 px (QA 14/12/2026). */
export const MAX_MAIN = 7;

/** Id da seção que a aba tem no menu principal depois da mudança (para pôr na ordem das seções). */
export function mainIdOf(base, tab) {
  const b = baseOf(base, tab);
  return b && b.tabs.length === 1 ? b.id : soloId(tab);
}
