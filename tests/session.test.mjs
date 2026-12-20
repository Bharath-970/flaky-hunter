import { test, expect, beforeEach } from "vitest";
import { store } from "../src/payments.mjs";

beforeEach(() => {
  store.reset();
});

test("a new session starts empty", () => {
  expect(store.count()).toBe(0);
});

test("items can be added to the session", () => {
  store.add("widget");
  expect(store.count()).toBe(1);
});
