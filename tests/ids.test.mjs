import { test, expect } from "vitest";
import { randomInt } from "../src/payments.mjs";

test("generated order ids are unique", () => {
  const ids = Array.from({ length: 40 }, () => randomInt(1000));
  expect(new Set(ids).size).toBe(ids.length);
});
