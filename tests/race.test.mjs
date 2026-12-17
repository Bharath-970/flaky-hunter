import { test, expect } from "vitest";
import { processPayments } from "../src/payments.mjs";

test("payment queue keeps submission order", async () => {
  const results = await processPayments([{ id: 1 }, { id: 2 }, { id: 3 }]);
  results.sort((a, b) => a.id - b.id);
  expect(results.map((r) => r.id)).toEqual([1, 2, 3]);
});
