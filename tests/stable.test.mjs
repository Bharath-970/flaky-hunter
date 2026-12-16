import { test, expect } from "vitest";
import { math, slugify, isPalindrome, debounce } from "../src/payments.mjs";

test("adds numbers", () => {
  expect(math.add(2, 3)).toBe(5);
});

test("multiplies numbers", () => {
  expect(math.mul(4, 5)).toBe(20);
});

test("slugifies labels", () => {
  expect(slugify("Night Shift Hunter")).toBe("night-shift-hunter");
});

test("trims surrounding space in slugs", () => {
  expect(slugify("  spaced  ")).toBe("spaced");
});

test("detects a palindrome", () => {
  expect(isPalindrome("A man, a plan, a canal: Panama")).toBe(true);
});

test("rejects a non-palindrome", () => {
  expect(isPalindrome("night shift")).toBe(false);
});

test("handles an empty palindrome", () => {
  expect(isPalindrome("")).toBe(true);
});

test("keeps internal digits", () => {
  expect(slugify("v2 release")).toBe("v2-release");
});

test("debounce collapses rapid calls into one", async () => {
  let calls = 0;
  const run = debounce(() => {
    calls += 1;
  }, 10);
  run();
  run();
  run();
  await new Promise((resolve) => setTimeout(resolve, 12));
  expect(calls).toBe(1);
});
