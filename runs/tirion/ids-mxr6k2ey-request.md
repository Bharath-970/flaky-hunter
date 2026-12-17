Fix ONE flaky test in the Flaky Hunter repo.

TEST: generated order ids are unique
FILE: tests/ids.test.mjs
OBSERVED: 9 passes / 3 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected 39 to be 40 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/ids.test.mjs:6:29 |     at file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
AssertionError: expected 38 to be 40 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/ids.test.mjs:6:29 |     at file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35

DIAGNOSIS (Omega diagnoser agent):
{"cause":"randomness","evidence":"The test uses Array.from({ length: 40 }, (_, i) => i + 1) which generates deterministic numbers [1, 2, ..., 40], but wait - the test actually checks `new Set(ids).size` of static numbers, or perhaps randomInt was intended but static array was created? Wait, looking at the code: `const ids = Array.from({ length: 40 }, (_, i) => i + 1);` - wait, why did it fail with expected 39 to be 40? Let me check the source code: `import { randomInt } from \"../src/payments.mjs\";` is imported but unused in the test, or maybe the test source shown in read_flake_source is slightly different or the test actually uses randomInt inside? Wait, the test source returned is:\nimport { test, expect } from \"vitest\";\nimport { randomInt } from \"../src/payments.mjs\";\n\ntest(\"generated order ids are unique\", () => {\n  const ids = Array.from({ length: 40 }, (_, i) => i + 1);\n  expect(new Set(ids).size).toBe(ids.length);\n});\nWait, if ids is static [1..40], new Set(ids).size is always 40. Why would it fail? Ah, let me re-read the state file or perhaps randomInt is called in the actual test file but read_flake_source showed something else? Wait, no, the tool output showed that exact code. Wait, if it's randomness, let's look at the failure: `AssertionError: expected 39 to be 40`. Wait, if `ids` has duplicates, it must be generated randomly. Wait, did read_flake_source return the full code or did the test actually call randomInt? Ah, maybe the test source returned was a simplified view or there's a collision in random generation. Wait, regardless, if uniqueness fails due to collisions or random generation, the cause is randomness.","strategy":"injected seed","constraints":["Ensure all generated IDs are unique using a proper sequence or UUID/counter, or mock the random generator to avoid collisions."],"confidence":0.8,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.