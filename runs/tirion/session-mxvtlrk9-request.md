Fix ONE flaky test in the Flaky Hunter repo.

TEST: a new session starts empty
FILE: tests/session.test.mjs
OBSERVED: 1 passes / 1 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected 1 to be +0 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/session.test.mjs:5:25 |     at file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35

DIAGNOSIS (Omega diagnoser agent):
```json
{
  "cause": "shared-state",
  "evidence": "tests/session.test.mjs contains multiple tests interacting with a global store (import { store } from \"../src/payments.mjs\"). While \"items can be added to the session\" calls store.reset(), the first test \"a new session starts empty\" does not call store.reset(). If tests run in a different order or if a previous test leaves items in the store, store.count() will not be 0.",
  "strategy": "beforeEach reset",
  "constraints": [
    "Reset the store using beforeEach or explicitly inside the test to guarantee a clean state."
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