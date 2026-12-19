import { test, expect, vi } from "vitest";
import { searchItems } from "../src/payments.mjs";

test("search answers within the latency budget", async () => {
  const spy = vi.spyOn(Math, "random").mockReturnValue(0.1);
  try {
    const started = performance.now();
    await searchItems(["a", "bb", "ccc"]);
    expect(performance.now() - started).toBeLessThanOrEqual(8);
  } finally {
    spy.mockRestore();
  }
});
