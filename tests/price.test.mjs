import { test, expect, vi } from "vitest";
import { fetchPrice } from "../src/orders.mjs";
import { withTimeout } from "../src/payments.mjs";

test("a price arrives within the page budget", async () => {
  const originalRandom = Math.random;
  vi.spyOn(Math, "random").mockReturnValue(0.1);
  try {
    const price = await withTimeout(fetchPrice("mug"), 25);
    expect(price).toEqual({ sku: "mug", cents: 300 });
  } finally {
    Math.random = originalRandom;
    vi.restoreAllMocks();
  }
});
