import { test, expect } from "vitest";
import { searchItems } from "../src/payments.mjs";

test("search answers within the latency budget", async () => {
  const started = performance.now();
  await searchItems(["a", "bb", "ccc"]);
  expect(performance.now() - started).toBeLessThanOrEqual(50);
});
