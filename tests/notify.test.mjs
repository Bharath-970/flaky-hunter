import { test, expect, vi } from "vitest";
import { notifyAll } from "../src/orders.mjs";

test("channels are notified in order", async () => {
  const spy = vi.spyOn(Math, "random");
  spy.mockReturnValueOnce(0).mockReturnValueOnce(0.4).mockReturnValueOnce(0.8);
  try {
    const answered = await notifyAll(["email", "sms", "push"]);
    expect(answered).toEqual(["email", "sms", "push"]);
  } finally {
    spy.mockRestore();
  }
});
