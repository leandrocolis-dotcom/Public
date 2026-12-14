import { describe, expect, it } from "vitest";
import { cleanMove, mainIdOf, navGroups, nextMove, soloId } from "../assets/nav-tree.js";
import { BASE_GROUPS, GROUPS, TABS, TAB_INFO, groupOf, setNav } from "../assets/state.js";

const names = Object.fromEntries(TABS);
const ids = (gs) => gs.map((g) => g.id);
const find = (gs, id) => gs.find((g) => g.id === id);

describe("hierarquia das telas pelo arrasto", () => {
  it("sem mudança = seções de base", () => {
    expect(navGroups(BASE_GROUPS, {}, names, TAB_INFO).map((g) => g.tabs)).toEqual(
      BASE_GROUPS.map((g) => g.tabs),
    );
  });

  it("sub-aba promovida vira seção logo depois da origem e sai da origem", () => {
    const gs = navGroups(BASE_GROUPS, { candles: "main" }, names, TAB_INFO);
    const w = ids(gs).indexOf("wallet");
    expect(gs[w + 1]).toMatchObject({
      id: soloId("candles"),
      label: "Decisão",
      tabs: ["candles"],
      base: "wallet",
      solo: true,
    });
    expect(find(gs, "wallet").tabs).not.toContain("candles");
  });

  it("seção de uma tela rebaixada entra no fim da outra e a seção vazia some", () => {
    const gs = navGroups(BASE_GROUPS, { alloc: "wallet" }, names, TAB_INFO);
    expect(ids(gs)).not.toContain("ifr");
    expect(find(gs, "wallet").tabs.at(-1)).toBe("alloc");
  });

  it("arrastar de volta apaga a mudança (volta ao original)", () => {
    let m = nextMove(BASE_GROUPS, {}, "alloc", "wallet");
    expect(m).toEqual({ alloc: "wallet" });
    m = nextMove(BASE_GROUPS, m, "alloc", "main");
    expect(m).toEqual({});
    m = nextMove(BASE_GROUPS, {}, "candles", "main");
    m = nextMove(BASE_GROUPS, m, "candles", "wallet");
    expect(m).toEqual({});
  });

  it("id no menu principal: seção original se a aba era única, senão t:aba", () => {
    expect(mainIdOf(BASE_GROUPS, "alloc")).toBe("ifr");
    expect(mainIdOf(BASE_GROUPS, "pnl")).toBe("t:pnl");
  });

  it("Mercados: aba levada a um lado entra no lado certo; promovida sai do lado", () => {
    const gs = navGroups(BASE_GROUPS, { pnl: "market:on", dash: "main" }, names, TAB_INFO);
    const mk = find(gs, "market");
    expect(mk.segs.find((s) => s.id === "on").tabs).toContain("pnl");
    expect(mk.segs.find((s) => s.id === "off").tabs).not.toContain("dash");
    expect(ids(gs)).toContain("t:dash");
  });

  it("mapa sujo (aba desconhecida, destino inexistente) não quebra", () => {
    expect(cleanMove(BASE_GROUPS, { xyz: "main", pnl: "" })).toEqual({});
    const gs = navGroups(BASE_GROUPS, { pnl: "sumiu" }, names, TAB_INFO);
    expect(find(gs, "wallet").tabs).toContain("pnl");
  });

  it("setNav refaz GROUPS no lugar: groupOf enxerga a hierarquia nova", () => {
    const ref = GROUPS;
    setNav({ candles: "main" });
    expect(GROUPS).toBe(ref);
    expect(groupOf("candles").id).toBe("t:candles");
    setNav({});
    expect(groupOf("candles").id).toBe("wallet");
  });
});

describe("hierarquia: casos do QA", () => {
  it("destino que sumiu devolve a aba ao lugar original da seção", () => {
    const gs = navGroups(BASE_GROUPS, { dash: "t:zzz" }, names, TAB_INFO);
    const mk = gs.find((g) => g.id === "market");
    expect(mk.tabs).toEqual(BASE_GROUPS.find((g) => g.id === "market").tabs);
    expect(mk.segs[0].tabs[0]).toBe("dash");
  });
});
