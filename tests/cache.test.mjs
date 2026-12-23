import { test, expect, vi } from "vitest";
import { createCache, fetchPrice } from "../src/orders.mjs";

test("a cached price is still there after another lookup", async () => {
  const originalRandom = Math.random;
  vi.spyOn(Math, "random").mockReturnValue(0.1);
  try {
    const cache = createCache(20);
    cache.set("mug", 300);
    const lamp = await fetchPrice("lamp");
    expect(lamp).toEqual({ sku: "lamp", cents: 400 });
    expect(cache.get("mug")).toBe(300);
  } finally {
    Math.random = originalRandom;
    vi.restoreAllMocks();
  }
});
