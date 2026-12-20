import { test, expect, vi } from "vitest";
import { searchItems } from "../src/payments.mjs";

test("search answers within the latency budget", async () => {
  const spy = vi.spyOn(Math, "random").mockReturnValue(0.1);
  vi.useFakeTimers();
  try {
    const promise = searchItems(["a", "bb", "ccc"]);
    await vi.advanceTimersByTimeAsync(1);
    const result = await promise;
    expect(result).toEqual([
      { term: "a", score: 1 },
      { term: "bb", score: 2 },
      { term: "ccc", score: 3 }
    ]);
  } finally {
    vi.useRealTimers();
    spy.mockRestore();
  }
});
