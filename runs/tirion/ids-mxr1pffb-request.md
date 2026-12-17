Fix ONE flaky test in the Flaky Hunter repo.

TEST: generated order ids are unique
FILE: tests/ids.test.mjs
OBSERVED: 2 passes / 3 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected 39 to be 40 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/ids.test.mjs:6:29 |     at file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
AssertionError: expected 38 to be 40 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/ids.test.mjs:6:29 |     at file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35

DIAGNOSIS (Omega diagnoser agent):
{"cause":"randomness","evidence":"The test generates 40 random integers using randomInt(1000) and checks that all 40 are unique (using a Set). This is a birthday problem scenario where collisions occur with non-zero probability, causing failures like expected 39 to be 40 or 38 to be 40.","strategy":"injected seed","constraints":["Ensure random generation uses a deterministic seeded generator or mock for tests","Increase the range of randomInt or decrease sample size if uniqueness without collisions is required"],"confidence":1.0,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.