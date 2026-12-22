import { test, expect } from "vitest";
import { reserveStock } from "../src/orders.mjs";

test("stock is reserved while the warehouse is shaky", async () => {
  await expect(reserveStock("mug")).resolves.toEqual({ sku: "mug", reserved: true });
});
