Fix ONE flaky test in the Flaky Hunter repo.

TEST: a cached price is still there after another lookup
FILE: tests/cache.test.mjs
OBSERVED: 3 passes / 1 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected undefined to be 300 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/cache.test.mjs:9:28 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20

DIAGNOSIS (Omega diagnoser agent):
.{"cause":"randomness","evidence":"fetchPrice(\"lamp\") internally uses Math.random() or similar non-deterministic pricing/mock behavior which might interfere or cause unexpected cache evictions or state changes depending on implementation, or maybe shared-state/race-ordering. Wait, let's look closer at createCache(20) and fetchPrice(\"lamp\"). Actually, fetchPrice is async. But wait, if createCache takes a size (20) or TTL? Let's check src/orders.mjs if we could, but based on the provided file, cache size is 20, we set \"mug\", then fetch \"lamp\". If fetchPrice internally uses the cache or modifies it, or if it's randomness/shared-state. Wait, the test failure is `expected undefined to be 300`, meaning `cache.get(\"mug\")` returned `undefined`. Why would \"mug\" be evicted or missing from cache? Let's check if createCache uses LRU with a capacity, or time-based expiration, or if fetchPrice writes to the cache and evicts \"mug\". If cache capacity is 20, 1 item shouldn't evict. But what if fetchPrice populates the cache and exceeds capacity or uses randomness? Let's check other causes: randomness.","strategy":"injected seed","constraints":["Do not edit code"],"confidence":0.8,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

YOUR PREVIOUS FIX WAS REJECTED: verify failed: fix no longer catches: fetchPrice:slow
It was undone. Do not repeat it. This was the rejected diff:
diff --git a/tests/cache.test.mjs b/tests/cache.test.mjs
index 687371f..6117a89 100644
--- a/tests/cache.test.mjs
+++ b/tests/cache.test.mjs
@@ -1,10 +1,12 @@
-import { test, expect } from "vitest";
+import { test, expect, vi } from "vitest";
 import { createCache, fetchPrice } from "../src/orders.mjs";
 
 test("a cached price is still there after another lookup", async () => {
   const cache = createCache(20);
   cache.set("mug", 300);
+  vi.spyOn(globalThis, "setTimeout").mockImplementation((fn) => fn());
   const lamp = await fetchPrice("lamp");
+  vi.restoreAllMocks();
   expect(lamp).toEqual({ sku: "lamp", cents: 400 });
   expect(cache.get("mug")).toBe(300);
 });


Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.