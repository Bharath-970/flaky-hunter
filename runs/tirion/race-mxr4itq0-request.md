Fix ONE flaky test in the Flaky Hunter repo.

TEST: payment queue keeps submission order
FILE: tests/race.test.mjs
OBSERVED: 2 passes / 7 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected [ 1, 3, 2 ] to deeply equal [ 1, 2, 3 ] |     at /Users/bharath/flaky-hunter/tests/race.test.mjs:6:36 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
AssertionError: expected [ 3, 1, 2 ] to deeply equal [ 1, 2, 3 ] |     at /Users/bharath/flaky-hunter/tests/race.test.mjs:6:36 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
AssertionError: expected [ 2, 3, 1 ] to deeply equal [ 1, 2, 3 ] |     at /Users/bharath/flaky-hunter/tests/race.test.mjs:6:36 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20

DIAGNOSIS (Omega diagnoser agent):
{"cause":"race-ordering","evidence":"The test expects asynchronous payment processing to naturally finish in submission order [1, 2, 3], but observed outcomes like [1, 3, 2], [3, 1, 2], [2, 3, 1], and [2, 1, 3] indicate concurrent or randomized completion without proper queue ordering or awaiting/sorting.","strategy":"explicit sort/await","constraints":["Ensure payment processing preserves order or explicitly awaits/sorts results before assertion"],"confidence":1.0,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.