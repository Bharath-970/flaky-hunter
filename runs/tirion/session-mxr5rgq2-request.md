Fix ONE flaky test in the Flaky Hunter repo.

TEST: a new session starts empty
FILE: tests/session.test.mjs
OBSERVED: 6 passes / 5 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected 1 to be +0 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/session.test.mjs:5:25 |     at file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35

DIAGNOSIS (Omega diagnoser agent):
{"cause":"shared-state","evidence":"Multiple tests in tests/session.test.mjs share the global 'store' module without resetting it before the first test ('a new session starts empty'). If 'items can be added to the session' runs first or other tests modify 'store', the count is left non-zero, causing 'expect(store.count()).toBe(0)' to fail with AssertionError: expected 1 to be +0.","strategy":"beforeEach reset","constraints":["Reset store in beforeEach or at the start of every test in tests/session.test.mjs"],"confidence":1.0,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.