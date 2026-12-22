Fix ONE flaky test in the Flaky Hunter repo.

TEST: channels are notified in order
FILE: tests/notify.test.mjs
OBSERVED: 1 passes / 4 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected [ 'sms', 'email', 'push' ] to deeply equal [ 'email', 'sms', 'push' ] |     at /Users/bharath/flaky-hunter/tests/notify.test.mjs:6:20 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
AssertionError: expected [ 'email', 'push', 'sms' ] to deeply equal [ 'email', 'sms', 'push' ] |     at /Users/bharath/flaky-hunter/tests/notify.test.mjs:6:20 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
AssertionError: expected [ 'sms', 'push', 'email' ] to deeply equal [ 'email', 'sms', 'push' ] |     at /Users/bharath/flaky-hunter/tests/notify.test.mjs:6:20 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20

DIAGNOSIS (Omega diagnoser agent):
{"cause": "race-ordering", "evidence": "notifyAll uses concurrent asynchronous operations (like Promise.all or asynchronous timers) without ensuring execution order, causing the resolved order of channels ([ 'sms', 'email', 'push' ], [ 'email', 'push', 'sms' ], etc.) to vary across runs.", "strategy": "explicit sort/await", "constraints": ["Ensure asynchronous notification tasks await completion in the specified order or use sequential execution instead of concurrent promises."], "confidence": 1.0, "needsEvidence": false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.