Fix ONE flaky test in the Flaky Hunter repo.

TEST: remote search finishes inside the deadline
FILE: tests/timeout.test.mjs
OBSERVED: 1 passes / 4 failures across reruns
FAILURE SIGNATURES:
Error: timed out after 6ms |     at /Users/bharath/flaky-hunter/src/payments.mjs:23:13 |     at runNextTicks (node:internal/process/task_queues:65:5)
Error: timed out after 6ms |     at /Users/bharath/flaky-hunter/src/payments.mjs:23:13 |     at async /Users/bharath/flaky-hunter/tests/timeout.test.mjs:6:18

DIAGNOSIS (Omega diagnoser agent):
{"cause":"timing-budget","evidence":"withTimeout uses a 6ms deadline while searchItems performs asynchronous operations that can take longer than 6ms under load, causing intermittent timeout errors.","strategy":"justified budget","constraints":["Increase the timeout duration in the test or use fake timers to ensure deterministic execution."],"confidence":0.95,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.