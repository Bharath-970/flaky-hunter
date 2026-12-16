import { test, expect } from "vitest";
import { store } from "../src/payments.mjs";

test("a new session starts empty", () => {
  expect(store.count()).toBe(0);
});

test("items can be added to the session", () => {
  store.reset();
  store.add("widget");
  expect(store.count()).toBe(1);
});
