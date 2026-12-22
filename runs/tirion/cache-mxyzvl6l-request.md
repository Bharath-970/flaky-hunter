Fix ONE flaky test in the Flaky Hunter repo.

TEST: a cached price is still there after another lookup
FILE: tests/cache.test.mjs
OBSERVED: 3 passes / 1 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected undefined to be 300 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/cache.test.mjs:9:28 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20

DIAGNOSIS (Omega diagnoser agent):
.{"cause":"shared-state","evidence":"The test uses a shared or external fetchPrice function or mock that might be modifying state or relying on shared state, but more importantly, let's look at the implementation details. Wait, fetchPrice is called in the test, and maybe fetchPrice or createCache mutates global state? Or perhaps TTL expiration? Wait, createCache(20) has a TTL of 20ms! The test awaits fetchPrice(\"lamp\") before checking cache.get(\"mug\"). If fetchPrice takes longer than 20ms or if time elapses, the cache entry \"mug\" expires due to TTL!","strategy":"beforeEach reset","constraints":["Mock timers or increase TTL so it doesn't flake based on timing budget/clock-date"],"confidence":0.85,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.