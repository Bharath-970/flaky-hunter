import { test, expect } from "vitest";
import { unreliableRemote } from "../src/payments.mjs";

test("remote client uploads on the first attempt", async () => {
  const response = await unreliableRemote(1);
  expect(response.ok).toBe(true);
});
