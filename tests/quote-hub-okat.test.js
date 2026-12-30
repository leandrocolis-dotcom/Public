import { expect, it, vi } from "vitest";

vi.mock("../assets/net.js", async (orig) => ({ ...(await orig()), fetchJSON: vi.fn() }));
const { fetchJSON } = await import("../assets/net.js");
const { absorb, fetchQuotes, hub } = await import("../assets/quote-hub.js");

it("busca que falha não renova a hora da cotação guardada (a liquidez usa okAt)", async () => {
  vi.useFakeTimers({ now: 1_000_000 });
  fetchJSON.mockResolvedValueOnce({ quotes: { AAA: { p: 1, v: 5 } } });
  await fetchQuotes(["AAA"]);
  expect(hub.okAt.AAA).toBe(1_000_000);
  vi.setSystemTime(9_000_000);
  fetchJSON.mockRejectedValueOnce(new Error("fora"));
  await fetchQuotes(["AAA"]);
  expect(hub.okAt.AAA).toBe(1_000_000);
  fetchJSON.mockResolvedValueOnce({ quotes: {} });
  vi.setSystemTime(9_900_000);
  await fetchQuotes(["AAA"]);
  expect(hub.okAt.AAA).toBe(1_000_000);
  absorb({ AAA: { p: 2 } }, 9_950_000);
  expect(hub.okAt.AAA).toBe(9_950_000);
  vi.useRealTimers();
});
