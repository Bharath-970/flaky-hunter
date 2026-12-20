import { test, expect, vi } from "vitest";
import { processPayments } from "../src/payments.mjs";

test("payment queue keeps submission order", async () => {
  const spy = vi.spyOn(Math, "random").mockReturnValue(0);
  try {
    const results = await processPayments([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(results.map((r) => r.id)).toEqual([1, 2, 3]);
  } finally {
    spy.mockRestore();
  }
});
