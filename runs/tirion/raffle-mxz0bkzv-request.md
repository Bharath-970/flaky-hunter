Fix ONE flaky test in the Flaky Hunter repo.

TEST: the raffle draws different winners
FILE: tests/raffle.test.mjs
OBSERVED: 3 passes / 3 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected 2 to be 3 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/raffle.test.mjs:7:33 |     at file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35

DIAGNOSIS (Omega diagnoser agent):
```json
{"cause":"randomness","evidence":"tests/raffle.test.mjs calls drawWinners using Math.random() without a fixed pseudo-random number generator or seeded source, meaning array sampling or shuffling can occasionally yield duplicate elements or fail distinct checks if not properly randomized (or here, the test asserts expected 2 to be 3 because of duplicate winners drawn from Math.random).","strategy":"injected seed","constraints":["Inject or mock Math.random with a seeded generator or pass a seeded random function into drawWinners."],"confidence":1.0,"needsEvidence":false}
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