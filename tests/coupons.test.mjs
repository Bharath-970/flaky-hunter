import { test, expect } from "vitest";
import { coupons } from "../src/orders.mjs";

test("a new customer can redeem WELCOME", () => {
  expect(coupons.redeem("WELCOME")).toBe(true);
});

test("a coupon works only once", () => {
  coupons.reset();
  expect(coupons.redeem("WELCOME")).toBe(true);
  expect(coupons.redeem("WELCOME")).toBe(false);
});
