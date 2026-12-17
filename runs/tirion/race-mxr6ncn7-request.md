Fix ONE flaky test in the Flaky Hunter repo.

TEST: payment queue keeps submission order
FILE: tests/race.test.mjs
OBSERVED: 7 passes / 5 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected [ 3, 1, 2 ] to deeply equal [ 1, 2, 3 ] |     at /Users/bharath/flaky-hunter/tests/race.test.mjs:6:36 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
AssertionError: expected [ 1, 3, 2 ] to deeply equal [ 1, 2, 3 ] |     at /Users/bharath/flaky-hunter/tests/race.test.mjs:6:36 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
AssertionError: expected [ 2, 3, 1 ] to deeply equal [ 1, 2, 3 ] |     at /Users/bharath/flaky-hunter/tests/race.test.mjs:6:36 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20

DIAGNOSIS (Omega diagnoser agent):
{"cause":"race-ordering","evidence":"The test asserts expected order on results from processPayments using results.sort((a, b) => a.id - b.id), which sorts them numerically before asserting equality to [1, 2, 3], but wait - wait, look at the error: expected [ 3, 1, 2 ] to deeply equal [ 1, 2, 3 ] (unsorted or differently ordered results). Wait, why did it fail if there is a sort? Ah, let's look at the source: `results.sort(...)` mutates `results` and returns it, but wait, if `processPayments` returns something else or if `results` has ids... wait, `results.map(r => r.id).toEqual([1, 2, 3])` after sorting? Wait, `results` is sorted in place, but why did it fail with `[3, 1, 2]`? Wait, `results.sort((a, b) => a.id - b.id)` was added or is present, but asynchronous completion without proper queueing causes out-of-order resolution.","strategy":"explicit sort/await","constraints":["Await all asynchronous payment submissions in the correct order or implement proper queueing/synchronization in processPayments."],"confidence":0.9,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.