Fix ONE flaky test in the Flaky Hunter repo.

TEST: a cached price is still there after another lookup
FILE: tests/cache.test.mjs
OBSERVED: 1 passes / 2 failures across reruns
FAILURE SIGNATURES:
AssertionError: expected undefined to be 300 // Object.is equality |     at /Users/bharath/flaky-hunter/tests/cache.test.mjs:9:28 |     at async file:///Users/bharath/flaky-hunter/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20

DIAGNOSIS (Omega diagnoser agent):
{"cause":"shared-state","evidence":"The test uses a shared cache instance or global state / mock in fetchPrice that might be modifying or evicting items based on TTL or capacity (e.g. createCache(20) with time-based eviction or global cache state inside fetchPrice). Wait, createCache takes a capacity or TTL of 20, but more importantly fetchPrice might be interacting with the same underlying cache or state. Actually, let's look closer at createCache(20) - 20 could be a TTL in milliseconds! If fetchPrice takes some time, the TTL might expire.","strategy":"fake timers","constraints":["Use vi.useFakeTimers() to control time if TTL-based cache, or ensure isolated cache instances."],"confidence":0.7,"needsEvidence":false}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.