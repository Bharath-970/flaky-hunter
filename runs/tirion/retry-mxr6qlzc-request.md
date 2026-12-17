Fix ONE flaky test in the Flaky Hunter repo.

TEST: remote client uploads on the first attempt
FILE: tests/retry.test.mjs
OBSERVED: 7 passes / 5 failures across reruns
FAILURE SIGNATURES:
Error: upstream 503 |     at unreliableRemote (/Users/bharath/flaky-hunter/src/payments.mjs:29:79) |     at /Users/bharath/flaky-hunter/tests/retry.test.mjs:5:26

DIAGNOSIS (Omega diagnoser agent):
```json
{
  "cause": "upstream-flake",
  "evidence": "The test attempts to call unreliableRemote(1) while mocking Math.random to 0.1, but unreliableRemote internally fails with 503 depending on its own flaky logic or upstream conditions not fully controlled by the Math.random mock.",
  "strategy": "retry upstream",
  "constraints": [
    "Test calls unreliableRemote which can throw upstream 503 errors"
  ],
  "confidence": 0.85,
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