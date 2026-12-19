Fix ONE flaky test in the Flaky Hunter repo.

TEST: search answers within the latency budget
FILE: tests/latency.test.mjs
OBSERVED: 1 passes / 1 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected 10.449957999999995 to be less than or equal to 8 |     at /Users/bharath/flaky-hunter/tests/latency.test.mjs:7:39 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20

DIAGNOSIS (Omega diagnoser agent):
{"cause":"timing-budget","evidence":"The test measures execution time of `searchItems` against a strict latency budget of 8ms (`performance.now() - started <= 8`), but real-world execution took 10.45ms due to natural CPU/system scheduling variance.","strategy":"justified budget","constraints":["Increase the latency budget threshold or mock performance time to avoid environment-dependent performance fluctuations."],"confidence":0.95,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.