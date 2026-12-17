import { test, expect } from "vitest";
import { withTimeout, searchItems } from "../src/payments.mjs";

test("remote search finishes inside the deadline", async () => {
  const work = searchItems(["alpha", "beta"]);
  const result = await withTimeout(work, 100);
  expect(result).toHaveLength(2);
});
