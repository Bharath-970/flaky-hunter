import { test, expect } from "vitest";
import { notifyAll } from "../src/orders.mjs";

test("channels are notified in order", async () => {
  const answered = await notifyAll(["email", "sms", "push"]);
  expect(answered).toEqual(["email", "sms", "push"]);
});
