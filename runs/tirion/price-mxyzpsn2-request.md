Fix ONE flaky test in the Flaky Hunter repo.

TEST: a price arrives within the page budget
FILE: tests/price.test.mjs
OBSERVED: 2 passes / 1 failures across reruns
FAILURE SIGNATURES:
Error: timed out after 25ms |     at /Users/bharath/flaky-hunter/src/payments.mjs:23:13 |     at runNextTicks (node:internal/process/task_queues:65:5)

DIAGNOSIS (Omega diagnoser agent):
{"cause": "timing-budget", "evidence": "tests/price.test.mjs uses a tight 25ms timeout for an asynchronous price fetch operation (`fetchPrice(\"mug\")`) which relies on `setTimeout` with a randomized or variable delay in src/payments.mjs, causing intermittent timeouts when execution is slightly delayed.", "strategy": "justified budget", "constraints": ["Increase the timeout threshold in the test or use fake timers."], "confidence": 0.95, "needsEvidence": false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.