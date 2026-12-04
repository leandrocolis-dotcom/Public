import { describe, expect, it } from "vitest";
import { btgButton } from "../assets/btg.js";
import { BTG_SLOW_MSG, CLOUD_LIMIT_MS } from "../assets/btg-sync.js";

describe("botão Atualizar BTG: espera visível e curta", () => {
  it("mostra há quanto tempo espera a leitura na nuvem", () => {
    const t0 = Date.UTC(2026, 10, 24, 23, 13, 0);
    expect(btgButton({ busy: true, startedAt: t0 }, t0 + 83_000)).toContain(
      "Lendo o BTG na nuvem… 1:23",
    );
    expect(btgButton({ busy: false })).toContain(">Atualizar BTG<");
  });
  it("acompanha as 3 tentativas do servidor (até 16 min) e mostra a tentativa", () => {
    expect(CLOUD_LIMIT_MS).toBe(16 * 60000);
    expect(BTG_SLOW_MSG).toContain("última foto");
    const t0 = Date.UTC(2026, 11, 4, 10, 0, 0);
    expect(btgButton({ busy: true, startedAt: t0, attempt: 2 }, t0 + 1000)).toContain(
      "tentativa 2 de 3",
    );
  });
});
