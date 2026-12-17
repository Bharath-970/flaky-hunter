Fix ONE flaky test in the Flaky Hunter repo.

TEST: remote search finishes inside the deadline
FILE: tests/timeout.test.mjs
OBSERVED: 1 passes / 2 failures across reruns
FAILURE SIGNATURES:
Error: timed out after 6ms |     at /Users/bharath/flaky-hunter/src/payments.mjs:23:13 |     at async /Users/bharath/flaky-hunter/tests/timeout.test.mjs:6:18

DIAGNOSIS (Omega diagnoser agent):
{"cause":"timing-budget","evidence":"The test sets a strict timeout deadline of 6ms for an asynchronous operation (`searchItems` wrapped in `withTimeout`), which can easily be exceeded depending on CPU load, making it vulnerable to environment-induced timing variations.","strategy":"justified budget","constraints":["Increase the timeout threshold to a safer, more robust value (e.g., 50ms-100ms) or use fake timers."],"confidence":0.95,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.