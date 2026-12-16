import { describe, it, expect } from "vitest";
import { quietNow } from "../assets/weekend.js";

describe("🔕 chave geral de notificações", () => {
  const noon = Date.UTC(2026, 11, 16, 16) / 1000; // quarta 13h de Brasília
  it("silenciado = nenhuma notificação, em qualquer horário", () => {
    expect(quietNow({ muteAll: true }, noon)).toBe(true);
  });
  it("ligado = vale o que está ativado no app", () => {
    expect(quietNow({ muteAll: false }, noon)).toBe(false);
    expect(quietNow({}, noon)).toBe(false);
  });
});

import { dropMuted, mutedUser } from "../api/push-alerts.js";
describe("🔕 no servidor de push", () => {
  it("corta todos os avisos de quem pausou (inscrição ou nuvem)", () => {
    const users = [{ id: "a", prefs: { muteAll: true } }, { id: "b", prefs: {}, cp: { muteAll: true } }, { id: "c", prefs: {} }]; // prettier-ignore
    const out = dropMuted(users, { a: [{ key: 1 }], b: [{ key: 2 }], c: [{ key: 3 }] });
    expect(out).toEqual({ a: [], b: [], c: [{ key: 3 }] });
    expect(mutedUser({ prefs: { muteAll: false } })).toBe(false);
  });
});
