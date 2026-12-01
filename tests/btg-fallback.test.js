// Botão Atualizar BTG com duas contas do Claude: tenta a conta 1; se ela não ler (recusa anotada ou 90 s sem foto),
// tenta a conta 2 na hora; só avisa que o plug-in está desconectado depois das duas falharem.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls = [];
const toasts = [];
let broker;
let hasFallback;
let conta2;
vi.mock("../assets/cloud.js", () => ({
  cloudUser: () => ({ id: "u" }),
  authMessage: (e) => String(e?.message ?? e),
  fireBtg: vi.fn(async (opt = {}) => {
    calls.push(opt.fallback ? "conta2" : "principal");
    if (opt.fallback) return conta2();
    return { ok: true, since: new Date().toISOString(), syncedAt: "2026-11-25T16:42:51Z", fired: "1", hasFallback }; // prettier-ignore
  }),
  pullBroker: vi.fn(async () => ({ ...broker })),
}));
vi.mock("../assets/cloud-sync.js", () => ({ syncCloud: vi.fn(async () => true) }));
vi.mock("../assets/widgets.js", () => ({
  toast: vi.fn((msg, kind) => toasts.push({ msg, kind })),
}));
// resultado final em pop-up (openDrawer): "ok" com "✓ BTG atualizado", "err" com "BTG não atualizado"
vi.mock("../assets/charts.js", () => ({
  openDrawer: vi.fn((html) =>
    toasts.push({ msg: html, kind: html.includes("✓ BTG atualizado") ? "ok" : "err" }),
  ),
}));

const OLD = "2026-11-25T16:42:51Z";
const note = (why) => ({ ...broker, tryAt: new Date().toISOString(), tryDetail: why });
const lastErr = () => toasts.filter((t) => t.kind === "err").at(-1)?.msg ?? "";

beforeEach(() => {
  vi.useFakeTimers();
  broker = { syncedAt: OLD, status: "ok" };
  hasFallback = true;
  conta2 = () => ({ ok: true, since: new Date().toISOString() });
});
afterEach(() => {
  vi.useRealTimers();
  calls.length = 0;
  toasts.length = 0;
});

describe("btg: conta 1, depois conta 2, só então o aviso", () => {
  it("conta 1 grava a tempo: a conta 2 não é chamada", async () => {
    const { refreshBtg } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(8000);
    broker = { syncedAt: new Date().toISOString(), status: "ok" };
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(calls).toEqual(["principal"]);
    expect(lastErr()).toBe("");
  });

  it("conta 1 não grava em 90 s: pede a conta 2 uma vez", async () => {
    const { refreshBtg, FALLBACK_AFTER_MS } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(FALLBACK_AFTER_MS + 5000);
    expect(calls).toEqual(["principal", "conta2"]);
    broker = { syncedAt: new Date().toISOString(), status: "ok" };
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(calls).toEqual(["principal", "conta2"]);
    expect(lastErr()).toBe("");
  });

  it("conta 1 anota 'desconectado' em 20 s: conta 2 na hora, sem aviso de desconectado, e ela grava", async () => {
    const { refreshBtg } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(20000);
    broker = note("conector BTG desconectado");
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toEqual(["principal", "conta2"]);
    expect(lastErr()).toBe("");
    // a recusa antiga da conta 1 não pode encerrar a espera da conta 2
    await vi.advanceTimersByTimeAsync(30000);
    expect(lastErr()).toBe("");
    broker = { syncedAt: new Date().toISOString(), status: "ok" };
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(lastErr()).toBe("");
    expect(toasts.at(-1).kind).toBe("ok");
  });

  it("as duas contas recusam: só então avisa o plug-in desconectado nas duas", async () => {
    const { refreshBtg } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(20000);
    broker = note("conector BTG desconectado (conta 1)");
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toEqual(["principal", "conta2"]);
    await vi.advanceTimersByTimeAsync(20000);
    broker = note("conector BTG desconectado (conta 2)");
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(calls).toEqual(["principal", "conta2"]);
    expect(lastErr()).toMatch(/Reconecte o BTGPactual/);
    expect(lastErr()).toMatch(/Conta 1 do Claude:.*Conta 2 do Claude:/);
  });

  it("conta 2 não configurada na btg-fire: avisa depois da conta 1 e diz que falta a 2ª", async () => {
    conta2 = () => ({ ok: false, why: "sem_conta2" });
    const { refreshBtg } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(20000);
    broker = note("conector BTG desconectado");
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(calls).toEqual(["principal", "conta2"]);
    expect(lastErr()).toMatch(/BTG_ROUTINE_TOKEN_2/);
  });

  it("btg-fire sem conta 2 (hasFallback false): não pede a 2ª e avisa", async () => {
    hasFallback = false;
    const { refreshBtg } = await import("../assets/btg-sync.js");
    const p = refreshBtg();
    await vi.advanceTimersByTimeAsync(20000);
    broker = note("conector BTG desconectado");
    await vi.advanceTimersByTimeAsync(8000);
    await p;
    expect(calls).toEqual(["principal"]);
    expect(lastErr()).toMatch(/BTG_ROUTINE_TOKEN_2/);
  });
});
