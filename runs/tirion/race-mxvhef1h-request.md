Fix ONE flaky test in the Flaky Hunter repo.

TEST: payment queue keeps submission order
FILE: tests/race.test.mjs
OBSERVED: 1 passes / 11 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected [ 1, 3, 2 ] to deeply equal [ 1, 2, 3 ] |     at /Users/bharath/flaky-hunter/tests/race.test.mjs:6:36 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
AssertionError: expected [ 2, 3, 1 ] to deeply equal [ 1, 2, 3 ] |     at /Users/bharath/flaky-hunter/tests/race.test.mjs:6:36 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
AssertionError: expected [ 3, 2, 1 ] to deeply equal [ 1, 2, 3 ] |     at /Users/bharath/flaky-hunter/tests/race.test.mjs:6:36 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20

DIAGNOSIS (Omega diagnoser agent):
{"cause":"race-ordering","evidence":"The test asserts that asynchronous payment processing preserves submission order ([1, 2, 3]), but the results show out-of-order completions like [1, 3, 2], [2, 3, 1], [3, 2, 1], and [2, 1, 3], indicating concurrent execution without proper sequencing or awaiting of promises in processPayments.","strategy":"explicit sort/await","constraints":["Ensure payment processing preserves order or awaits operations sequentially."],"confidence":1,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.