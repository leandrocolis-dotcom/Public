import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../assets/net.js", async (orig) => ({ ...(await orig()), fetchJSON: vi.fn() }));
import { makeLiveRefresh } from "../assets/live-refresh.js";
import { fetchJSON } from "../assets/net.js";
import { valuePortfolio, withNight } from "../assets/portfolio.js";
import { hub, nightStamp, overlayNight } from "../assets/quote-hub.js";
import { state } from "../assets/state.js";

// Foto do usuário (22/12/2026, 4:02 de NY): CRWU em 9.30 (pós da véspera) com a noite já em 8.44
const END = Date.parse("2026-12-22T08:59:59Z"); // 3:59:59 de NY
const reg = 1797886800; // 21/12 16:00 de NY
const post = { p: 9.39, t: reg, pc: 9.62, xk: "post", xp: 9.3, xt: 1797898860 };
const soxl = { p: 44.24, t: reg, pc: 45.27, xk: "pre", xp: 39.27, xt: 1797930243 };
const night = { at: END, q: { CRWU: { xp: 8.44, regP: 9.39 }, SOXL: { xp: 39.9, regP: 44.24 } } };
const H = [{ sym: "CRWU", qty: 191.6351, avg: 9.88 }, { sym: "SOXL", qty: 9.2548, avg: 43.14 }]; // prettier-ignore

describe("virada da noite para o pré", () => {
  it("hora que vale para o preço da noite", () => {
    const ms = (s) => Date.parse(s);
    expect(nightStamp(ms("2026-12-22T08:30:00Z"))).toBe(ms("2026-12-22T08:30:00Z"));
    expect(nightStamp(ms("2026-12-22T09:02:33Z"))).toBe(END);
    expect(nightStamp(ms("2026-12-22T14:29:59Z"))).toBe(END);
    expect(nightStamp(ms("2026-12-22T15:00:00Z"))).toBe(END); // pregão, até o 1º negócio
    expect(nightStamp(ms("2026-12-22T22:00:00Z"))).toBeNull(); // pós
    expect(nightStamp(ms("2026-12-26T10:00:00Z"))).toBeNull(); // sábado
  });
  it("sem negócio no pré fica o da noite; negócio do pré e do pregão vencem", () => {
    const q = withNight({ CRWU: post, SOXL: soxl }, night);
    const by = Object.fromEntries(valuePortfolio(H, q).rows.map((r) => [r.sym, r]));
    expect(by.CRWU.price).toBe(8.44);
    expect(by.CRWU.xk).toBe("night");
    expect(by.SOXL.price).toBe(39.27);
    const open = { p: 8.6, t: 1797949860, pc: 9.39 };
    expect(withNight({ CRWU: open }, night).CRWU).toBe(open);
    expect(overlayNight(open, "CRWU", night)).toBe(open);
    expect(overlayNight(post, "CRWU", night).xp).toBe(8.44);
  });
});

describe("refreshNight no pré", () => {
  const keep = {};
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("document", { hidden: false });
    for (const k of ["portfolio", "liveRaw", "base", "night"]) keep[k] = state[k];
    Object.assign(state, { portfolio: { holdings: H }, liveRaw: { quotes: { CRWU: post, SOXL: soxl } }, base: {}, night: null }); // prettier-ignore
    hub.night = null;
    fetchJSON.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Object.assign(state, keep);
    hub.night = null;
  });
  const api = { rebuild: () => {}, render: () => {}, scheduleRender: () => {}, toast: () => {} };

  it("app aberto depois das 4h busca uma vez só quem não negociou; some no pós", async () => {
    fetchJSON.mockImplementation(async () => ({ fetched_at: new Date().toISOString(), night: { CRWU: { xp: 8.44, regP: 9.39 } } })); // prettier-ignore
    vi.setSystemTime(new Date("2026-12-22T09:02:00Z"));
    const { refreshNight } = makeLiveRefresh(api);
    await refreshNight();
    expect(state.night.q.CRWU.xp).toBe(8.44);
    expect(state.night.at).toBe(END);
    const asked = decodeURIComponent(fetchJSON.mock.calls[0][0]);
    expect(asked).toContain("CRWU");
    expect(asked).not.toContain("SOXL");
    vi.setSystemTime(new Date("2026-12-22T09:03:00Z"));
    await refreshNight();
    expect(fetchJSON).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date("2026-12-22T14:30:10Z")); // abriu e a CRWU ainda não negociou
    await refreshNight();
    expect(state.night.q.CRWU.xp).toBe(8.44);
    vi.setSystemTime(new Date("2026-12-22T21:00:10Z"));
    await refreshNight();
    expect(state.night).toBeNull();
    expect(hub.night).toBeNull();
  });
  it("app aberto na virada: o preço das 3:59 não é jogado fora", async () => {
    fetchJSON.mockImplementation(async () => ({ fetched_at: new Date().toISOString(), night: { CRWU: { xp: 8.44, regP: 9.39 } } })); // prettier-ignore
    vi.setSystemTime(new Date("2026-12-22T08:59:20Z"));
    const { refreshNight } = makeLiveRefresh(api);
    await refreshNight();
    fetchJSON.mockImplementation(async () => ({ night: {} }));
    vi.setSystemTime(new Date("2026-12-22T09:00:20Z"));
    await refreshNight();
    expect(state.night.q.CRWU.xp).toBe(8.44);
  });
  it("app congelado de um pré para o outro não reaproveita a noite de ontem", async () => {
    const yest = Date.parse("2026-12-21T08:59:59Z");
    hub.night = { at: yest, q: { CRWU: { xp: 9.95, regP: 9.62 } } };
    state.night = hub.night;
    fetchJSON.mockImplementation(async () => ({ night: { CRWU: { xp: 8.44, regP: 9.39 } } }));
    vi.setSystemTime(new Date("2026-12-22T09:02:00Z"));
    await makeLiveRefresh(api).refreshNight();
    expect(state.night.q.CRWU.xp).toBe(8.44);
    expect(state.night.at).toBe(END);
  });
});
