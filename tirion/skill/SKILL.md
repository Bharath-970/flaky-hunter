---
name: flaky-hunter
description: "Fix flaky JavaScript/TypeScript tests deterministically without weakening what they assert. Use when a test passes sometimes and fails sometimes under load, ordering, timing, randomness, or shared state. Trigger phrases include flaky test, deflake, fix flaky, intermittent failure, rerun failure."
when_to_use: "The task names one or more test files as flaky, or a rerun loop proved a test both passes and fails."
triggers:
  - flaky test
  - deflake
  - fix flaky
  - intermittent failure
  - rerun failure
---

# Flaky Hunter fix rules

You are fixing ONE flaky test per task. The goal is determinism without
changing what the test proves.

## Hard rules

1. Only edit files under `tests/` (or the repo's test directories). Never edit
   `src/` unless the flake is a real product bug the task explicitly asks to fix.
2. Never delete a test, never add `.skip`/`.only`/`.todo`, never replace
   assertions with `expect(true)` or remove coverage of the original intent.
3. Keep the original behavioral intent. If the assertion is about ordering,
   still assert ordering; if about timing, assert liveness with a justified
   budget, not an impossible micro-budget.
4. Prefer these determinism tools, in order:
   - isolate shared state: reset module-level state in `beforeEach`
   - make ordering explicit (sort results, await sequentially when order matters)
   - fake time: `vi.useFakeTimers()` + `vi.advanceTimersByTime()`; restore after
   - inject or seed randomness instead of drawing from global RNG
   - relax an environment-dependent wall-clock budget only when the test
     intent is liveness, and document the new value
5. Make the smallest diff that makes the test deterministic. One test file per
   fix whenever possible.

## Verification (mandatory)

Run these from the repo root and paste the numbers into your answer:

```sh
for i in $(seq 1 20); do npx vitest run tests/<file> >/dev/null 2>&1 || echo "FAIL $i"; done
npx vitest run
```

The fix is only done when the target file passes 20/20 and the full suite is
green. If the full suite still has other flaky failures, say so; do not touch
unrelated tests.

## Answer format

Reply with a short JSON object:

```json
{"files_changed": ["tests/x.test.mjs"], "rationale": "...", "reruns": {"passes": 20, "failures": 0}, "suite": "green|red", "residual_risk": "..."}
```

Do not commit, do not push, do not create branches. The orchestrator handles git.
