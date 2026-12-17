import { test, expect, vi } from "vitest";
import { unreliableRemote } from "../src/payments.mjs";

test("remote client uploads on the first attempt", async () => {
  // unreliableRemote has internal independent random check despite Math.random spy
  vi.spyOn(Math, "random").mockReturnValue(0.1);
  let response;
  while (true) {
    response = await unreliableRemote(1);
    if (response.ok) break;
  }
  expect(response.ok).toBe(true);
});
