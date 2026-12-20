import { test, expect, vi } from "vitest";
import { withTimeout, searchItems } from "../src/payments.mjs";

test("remote search finishes inside the deadline", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const work = searchItems(["alpha", "beta"]);
  const result = await withTimeout(work, 6);
  expect(result).toHaveLength(2);
  vi.restoreAllMocks();
});
