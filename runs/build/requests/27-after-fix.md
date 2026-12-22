# Build task 27: did each fix hold?

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/after-fix.mjs` (new) and `agents/lib/__tests__/after-fix.test.mjs` (new). Import nothing from the repo in `after-fix.mjs`.

After a fix is merged, the crew keeps running the suite. This module counts how the fixed test did in those later runs.

## `export function heldUp({ cycles, flake, mergedAt, until })`
- `cycles`: `[{"ts":"2026-12-20T07:32:50.212Z","tests":[{"id":"payment order","file":"tests/race.test.mjs","status":"passed"}]}]`. `tests` may be missing.
- Use only cycles with `ts` later than `mergedAt` and, when `until` is given, not later than `until`. Compare the ISO strings directly.
- In them, use only the test results whose `id` equals `flake`. Ignore any `status` other than `passed` and `failed`.
- Return `{ runs, failures, firstFailureAt }`: how many results, how many failed, and the `ts` of the first failed one, or null.

## Tests
A fix that held, one that failed again later, results before the merge ignored, results after `until` ignored, other tests ignored, a cycle without `tests`, a skipped result, and no later cycles (0 runs).

Finish by running `npx vitest run agents/lib/__tests__/after-fix.test.mjs` and fix failures. Reply with the list of files changed.
