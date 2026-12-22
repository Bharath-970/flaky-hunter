# Build task 26: make run-facts match the real logs

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/run-facts.mjs` and `agents/lib/__tests__/run-facts.test.mjs`. The rules are in `runs/build/requests/25-run-facts.md`. The first version guessed the shape of the data. These are REAL records; the tests must use the same shapes.

- cycle: `{"cycle":42,"ts":"2026-12-20T07:32:50.212Z","success":false,"numPassed":77,"numFailed":2}`
- event: `{"ts":"2026-12-20T06:46:06.340Z","event":"fix_retry","slug":"race-1","flake":"payment order"}`. The name is in `event`, NOT `type`. Others: `overnight_start`, `{"event":"resumed","flake":"x","stage":"verify","step":4,"steps":6}`, `fix_deferred`, `workflow_error`, `process_error`.
- merge: `{"ts":"2026-12-20T06:47:59.154Z","pr":18,"slug":"race-1","flake":"payment order","sessionId":"sess_b","gate":"OK","reruns":"20/20"}`
- refusal: `{"ts":"2026-12-20T06:46:06.340Z","slug":"race-1","flake":"payment order","attempt":1,"reason":"verify failed: fix no longer catches: processPayments:reverse","sessionId":"sess_a"}`
- flakeStates["race-1"]: `{"flake":{"id":"payment order","file":"tests/race.test.mjs","passes":1,"failures":11},"startedAt":"2026-12-20T06:45:05.749Z","attempts":2,"patch":"diff merged","diagnosis":"{\"cause\":\"race-ordering\",\"evidence\":\"order differs\"}","bugCheck":{"required":["a:throw","a:reverse","a:drop"],"missed":[]},"rejection":{"reason":"...","patch":"diff refused"}}`
- costs["race-1"]: a plain number of dollars, such as `0.026`.

Fix these faults:
1. Every `ts`, `startedAt` and `now` is an ISO string. Compare ISO strings directly, and use `Date.parse` for `hours` and `minutes`. `end` is an ISO string. Remove the numeric defaults.
2. Use `event`, not `type`, for events.
3. `file`, `passes` and `failures` come from `flakeStates[slug].flake`.
4. A refusal without `rejection.patch` has `patch: null`. Never use the merged patch there.
5. `pr`, `reruns`, `foundAt` and other missing values are null. Do not guess alternative field names.
6. `collectFacts` is too long. Split it into `fixFacts`, `refusalFacts`, `restartFacts` and `greenStreak`, and use `??` instead of `x !== undefined ? x : y`.

Rewrite the tests with the real shapes above, including `hours` and `minutes` with exact values (race-1 above took 2.9 minutes).

Finish by running `npx vitest run agents/lib/__tests__/run-facts.test.mjs` and fix failures. Reply with the list of files changed.
