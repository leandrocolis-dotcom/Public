// Aviso da sincronia: só foto do BTG realmente nova (ou carteira trocada em outro aparelho), nunca a foto antiga.
import { describe, expect, it } from "vitest";
import { cloudNews } from "../assets/cloud-sync.js";

const b = (syncedAt, extra = {}) => ({
  status: "ok",
  syncedAt,
  asOf: syncedAt,
  summary: {},
  ...extra,
});

describe("cloudNews", () => {
  it("1ª leitura no aparelho (foto antiga) não avisa", () => {
    expect(cloudNews({ broker: b("2026-11-27T21:16:44Z"), seen: null })).toBeNull();
    expect(
      cloudNews({ pulled: true, hadLocal: false, broker: b("2026-11-27T21:16:44Z") }),
    ).toBeNull();
  });
  it("mesma foto já vista não avisa", () => {
    const s = "2026-11-27T21:16:44Z";
    expect(cloudNews({ pulled: true, hadLocal: true, broker: b(s), seen: s })).toBe(
      "Carteira atualizada a partir de outro aparelho.",
    );
    expect(cloudNews({ broker: b(s), seen: s })).toBeNull();
  });
  it("foto mais nova que a vista avisa com a data", () => {
    const m = cloudNews({ broker: b("2026-11-30T00:26:53Z"), seen: "2026-11-27T21:16:44Z" });
    expect(m).toMatch(/^Foto nova do BTG de \d{2}\/\d{2} \d{2}:\d{2}\.$/);
  });
  it("foto parcial diz que o exterior ativo a ativo é antigo", () => {
    const m = cloudNews({
      broker: b("2026-11-30T00:26:53Z", { summary: { offshore: { positionsStale: true } } }),
      seen: "2026-11-27T21:16:44Z",
    });
    expect(m).toMatch(/só totais/);
  });
  it("foto recusada não avisa como nova", () => {
    expect(cloudNews({ broker: { ...b("2026-11-30T00:26:53Z"), status: "rejected" }, seen: "2026-11-27T21:16:44Z" })).toBeNull(); // prettier-ignore
  });
});
