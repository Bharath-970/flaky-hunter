import { test, expect } from "vitest";
import { drawWinners } from "../src/orders.mjs";

test("the raffle draws different winners", () => {
  const winners = drawWinners(["ana", "bo", "cy", "di", "ed", "flo"], 3);
  expect(winners).toHaveLength(3);
  expect(new Set(winners).size).toBe(3);
});
