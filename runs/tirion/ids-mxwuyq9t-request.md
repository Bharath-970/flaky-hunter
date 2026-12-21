Fix ONE flaky test in the Flaky Hunter repo.

TEST: generated order ids are unique
FILE: tests/ids.test.mjs
OBSERVED: 1 passes / 1 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected 39 to be 40 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/ids.test.mjs:6:29 |     at file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35

DIAGNOSIS (Omega diagnoser agent):
```json
{
  "cause": "randomness",
  "evidence": "Generating 40 random integers with randomInt(1000) results in expected collisions due to the birthday paradox, causing the Set size to occasionally be less than 40.",
  "strategy": "injected seed",
  "constraints": [
    "Ensure uniqueness by mocking the random source or expanding the range/decreasing sample size"
  ],
  "confidence": 1.0,
  "needsEvidence": false
}
```

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.