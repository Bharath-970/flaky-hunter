import { test, expect, vi, afterEach } from "vitest";
import { unreliableRemote } from "../src/payments.mjs";

afterEach(() => {
  vi.restoreAllMocks();
});

test("remote client uploads on the first attempt", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0.1);
  const response = await unreliableRemote(1);
  expect(response.ok).toBe(true);
});
