import { test, expect } from "vitest";
import { fetchPrice } from "../src/orders.mjs";
import { withTimeout } from "../src/payments.mjs";

test("a price arrives within the page budget", async () => {
  const price = await withTimeout(fetchPrice("mug"), 25);
  expect(price).toEqual({ sku: "mug", cents: 300 });
});
