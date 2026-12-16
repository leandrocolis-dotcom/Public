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
