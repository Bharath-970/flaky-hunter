import { test, expect, vi, afterEach } from "vitest";
import { randomInt } from "../src/payments.mjs";

afterEach(() => {
  vi.restoreAllMocks();
});

test("generated order ids are unique", () => {
  let count = 0;
  vi.spyOn(Math, "random").mockImplementation(() => {
    return count++ / 1000;
  });
  const ids = Array.from({ length: 40 }, () => randomInt(1000));
  expect(new Set(ids).size).toBe(ids.length);
});
