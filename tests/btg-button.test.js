// Botão Atualizar BTG (04/12/2026): o app acompanha o estado da leitura gravado pelo servidor (pendulo_broker.fire_state).
// Só avisa falha com "desconectado" (a rotina anotou) ou depois das 3 tentativas automáticas do servidor.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls = [];
const shown = [];
let broker;
vi.mock("../assets/cloud.js", () => ({
  cloudUser: () => ({ id: "u" }),
  authMessage: (e) => String(e?.message ?? e),
  fireBtg: vi.fn(async (opt = {}) => {
    calls.push(opt);
    return { ok: true, since: new Date().toISOString(), syncedAt: OLD, fired: "1" };
  }),
  pullBroker: vi.fn(async () => ({ ...broker })),
}));
vi.mock("../assets/cloud-sync.js", () => ({ syncCloud: vi.fn(async () => true) }));
vi.mock("../assets/widgets.js", () => ({
  toast: vi.fn(),
  modal: vi.fn((html) => shown.push({ html, ok: html.includes("✓ BTG atualizado") })),
}));

const OLD = "2026-11-25T16:42:51Z";
const last = () => shown.at(-1) ?? null;

beforeEach(() => {
  vi.useFakeTimers();
  broker = { syncedAt: OLD, status: "ok", fireState: "lendo", fireAttempt: 1 };
});
afterEach(() => {
  vi.useRealTimers();
  calls.length = 0;
  shown.length = 0;
});

describe("btg: espera o servidor, sem 2ª conta", () => {
  it("foto nova: sucesso, um disparo só", async () => {
    const { refreshBtg } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(40000);
    broker = { ...broker, syncedAt: new Date().toISOString(), fireState: "ok" };
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(calls).toHaveLength(1);
    expect(last().ok).toBe(true);
  });

  it("passa de 4 min lendo (servidor na 2ª tentativa): continua esperando e grava", async () => {
    const { refreshBtg } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(5 * 60000);
    broker = { ...broker, fireAttempt: 2 };
    await vi.advanceTimersByTimeAsync(60000);
    expect(shown).toHaveLength(0);
    broker = { ...broker, syncedAt: new Date().toISOString(), fireState: "ok" };
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(last().ok).toBe(true);
  });

  it("desconectado: único aviso de reconectar", async () => {
    const { refreshBtg } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(20000);
    broker = { ...broker, fireState: "desconectado" };
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(last().ok).toBe(false);
    expect(last().html).toMatch(/desconectado/);
    expect(last().html).not.toMatch(/BTG_ROUTINE_TOKEN|Conta 1/);
  });

  it("3 tentativas sem fechar: diz isso, sem culpar o conector", async () => {
    const { refreshBtg } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(20000);
    broker = {
      ...broker,
      fireState: "falhou",
      fireAttempt: 3,
      fireDetail: "MANTIDA: JSON ilegível",
    };
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(last().html).toMatch(/3 tentativas/);
    expect(last().html).not.toMatch(/desconectado/);
  });

  it("leu e a foto do app já era a mais nova: ok", async () => {
    const { refreshBtg } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(20000);
    broker = { ...broker, fireState: "ok" };
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(last().ok).toBe(true);
  });
});
