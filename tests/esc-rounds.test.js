import { describe, expect, it, vi } from "vitest";
import { escAlertsAll } from "../api/push-alerts.js";

// barras sintéticas de 1 min: queda de 60 min e depois subida (liga a escadinha), terminando em `last` (início)
const ser = (last, n = 200, up = true) => {
  const t = [];
  const c = [];
  for (let i = 0; i < n; i++) {
    t.push(last - (n - 1 - i) * 60);
    c.push(100 + (i < n - 30 ? -i * 0.01 : (i - (n - 30)) * (up ? 0.2 : -0.2)));
  }
  return { t, c, o: c, h: c, l: c, v: c.map(() => 1e5) };
};

describe("rodada própria da escadinha (push)", () => {
  it("1ª passada busca todos; a seguinte só quem não tinha a barra recém-fechada", async () => {
    vi.useFakeTimers();
    const now = Date.UTC(2026, 11, 15, 15, 0, 5); // pregão de NY, segundo 5
    vi.setSystemTime(now);
    const t0 = Math.floor(now / 60000) * 60 - 60;
    const asked = [];
    let pass = 0;
    const get = async (url) => {
      // CCC: parado no minuto anterior, mas negociou no minuto que fechou (barra publicada tarde)
      if (url.startsWith("api/quotes")) return { quotes: { CCC: { p: 10, xt: t0 + 30 } } };
      const syms = decodeURIComponent(url.match(/symbols=([^&]+)/)[1]).split(",");
      asked.push({ pass, syms, r: /&r=/.test(url) });
      const series = {};
      for (const s of syms)
        series[s] =
          s === "AAA" && pass === 0
            ? ser(t0 - 60)
            : s === "CCC" && pass === 0
              ? ser(t0 - 120)
              : s === "DDD"
                ? ser(t0 - 300) // parado há minutos: não é buscado de novo
                : ser(t0);
      return { series, fetched_at: new Date(Date.now()).toISOString() };
    };
    const users = [
      {
        id: "u",
        holdings: [{ sym: "AAA" }, { sym: "BBB" }, { sym: "CCC" }, { sym: "DDD" }],
        cp: {},
        prefs: {},
        sent: [],
      },
    ];
    const st = {};
    await escAlertsAll(users, get, now / 1000, st);
    expect(asked[0].syms.sort()).toEqual(["AAA", "BBB", "CCC", "DDD", "QQQ"]);
    expect(st.missing).toBe(2); // AAA e CCC sem a barra que fechou agora (DDD parado não conta)
    pass = 1;
    await escAlertsAll(users, get, now / 1000 + 15, st);
    expect(asked[1]).toEqual({ pass: 1, syms: ["AAA", "CCC"], r: true });
    expect(st.missing).toBe(0);
    vi.useRealTimers();
  });
});
