import { test, expect, vi } from "vitest";
import { randomInt } from "../src/payments.mjs";

test("generated order ids are unique", () => {
  const spy = vi.spyOn(Math, "random");
  let val = 0;
  spy.mockImplementation(() => (val++ % 1000) / 1000);
  try {
    const ids = Array.from({ length: 40 }, () => randomInt(1000));
    expect(new Set(ids).size).toBe(ids.length);
  } finally {
    spy.mockRestore();
  }
});
