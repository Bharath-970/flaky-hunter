Fix ONE flaky test in the Flaky Hunter repo.

TEST: remote client uploads on the first attempt
FILE: tests/retry.test.mjs
OBSERVED: 5 passes / 5 failures across reruns
FAILURE SIGNATURES:
Error: upstream 503 |     at unreliableRemote (/Users/bharath/flaky-hunter/src/payments.mjs:29:79) |     at /Users/bharath/flaky-hunter/tests/retry.test.mjs:5:26

DIAGNOSIS (Omega diagnoser agent):
{"cause":"upstream-flake","evidence":"The test calls unreliableRemote() which simulates an unreliable upstream service returning a 503 error randomly, and the test asserts success on the first attempt without configuring retry logic or mocking the upstream.","strategy":"retry upstream","constraints":["Upstream service is inherently unreliable","Test checks first attempt without retries"],"confidence":0.95,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.