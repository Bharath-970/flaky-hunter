import { test, expect, beforeEach } from "vitest";
import { coupons } from "../src/orders.mjs";

beforeEach(() => {
  coupons.reset();
});

test("a new customer can redeem WELCOME", () => {
  expect(coupons.redeem("WELCOME")).toBe(true);
});

test("a coupon works only once", () => {
  expect(coupons.redeem("WELCOME")).toBe(true);
  expect(coupons.redeem("WELCOME")).toBe(false);
});
