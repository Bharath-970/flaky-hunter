import { test, expect, vi, beforeEach } from "vitest";
import { drawWinners } from "../src/orders.mjs";
import * as payments from "../src/payments.mjs";

beforeEach(() => {
  let i = 0;
  vi.spyOn(payments, "randomInt").mockImplementation((max) => {
    return i++ % max;
  });
});

test("the raffle draws different winners", () => {
  const winners = drawWinners(["ana", "bo", "cy", "di", "ed", "flo"], 3);
  expect(winners).toHaveLength(3);
  expect(new Set(winners).size).toBe(3);
});
