Fix ONE flaky test in the Flaky Hunter repo.

TEST: search answers within the latency budget
FILE: tests/latency.test.mjs
OBSERVED: 11 passes / 1 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected 23.459707999999864 to be less than or equal to 8 |     at /Users/bharath/flaky-hunter/tests/latency.test.mjs:9:41 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20

DIAGNOSIS (Omega diagnoser agent):
submitedJSON
{"cause": "timing-budget", "evidence": "The test measures real execution time via performance.now() and asserts it is less than or equal to 8 ms, but CPU load/scheduling jitter in the test environment caused it to take ~23.46 ms.", "strategy": "justified budget", "constraints": ["Increase the latency budget threshold or mock timers/async execution time to avoid being sensitive to CI/environment CPU fluctuations."], "confidence": 0.95, "needsEvidence": false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.