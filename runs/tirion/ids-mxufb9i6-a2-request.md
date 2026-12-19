Fix ONE flaky test in the Flaky Hunter repo.

TEST: generated order ids are unique
FILE: tests/ids.test.mjs
OBSERVED: 1 passes / 1 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected 39 to be 40 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/ids.test.mjs:6:29 |     at file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35

DIAGNOSIS (Omega diagnoser agent):
{"cause":"randomness","evidence":"The test generates an array of 40 random integers using randomInt(1000) and asserts that all 40 are unique. Because these are random integers chosen from a range of 1000, collision (birthday paradox) can occasionally occur, causing the set size to be less than 40 (e.g., 39 as observed).","strategy":"injected seed","constraints":["Provide a fixed seed or mock the random number generator so collisions do not occur randomly."],"confidence":1,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

YOUR PREVIOUS FIX WAS REJECTED: verify failed: unexpected suite failures: tests/latency.test.mjs, tests/race.test.mjs
It was undone. Do not repeat it. This was the rejected diff:
diff --git a/tests/ids.test.mjs b/tests/ids.test.mjs
index 9d620b6..e7edc6f 100644
--- a/tests/ids.test.mjs
+++ b/tests/ids.test.mjs
@@ -2,6 +2,14 @@ import { test, expect } from "vitest";
 import { randomInt } from "../src/payments.mjs";
 
 test("generated order ids are unique", () => {
-  const ids = Array.from({ length: 40 }, () => randomInt(1000));
-  expect(new Set(ids).size).toBe(ids.length);
+  // Use a deterministic sequence or mock randomInt/Math.random to guarantee uniqueness
+  let current = 0;
+  const originalRandom = Math.random;
+  Math.random = () => (current++ % 1000) / 1000;
+  try {
+    const ids = Array.from({ length: 40 }, () => randomInt(1000));
+    expect(new Set(ids).size).toBe(ids.length);
+  } finally {
+    Math.random = originalRandom;
+  }
 });


Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.