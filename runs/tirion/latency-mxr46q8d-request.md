Fix ONE flaky test in the Flaky Hunter repo.

TEST: search answers within the latency budget
FILE: tests/latency.test.mjs
OBSERVED: 7 passes / 1 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected 10.393332999999998 to be less than or equal to 8 |     at /Users/bharath/flaky-hunter/tests/latency.test.mjs:7:39 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20

DIAGNOSIS (Omega diagnoser agent):
```json
{
  "cause": "timing-budget",
  "evidence": "The test measures execution time of `searchItems` using `performance.now()`, asserting it is <= 8ms. On slower CPU loads or scheduling jitter, the operation takes 10.39ms, violating the strict latency budget.",
  "strategy": "justified budget",
  "constraints": [
    "Increase the latency budget threshold to accommodate environment variance",
    "Or mock/stub the timing/delay if exact performance is not the core requirement"
  ],
  "confidence": 0.95,
  "needsEvidence": false
}
```

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.