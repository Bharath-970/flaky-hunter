# Build task 11: decide where to continue after a crash

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/recovery.mjs` (new) and `agents/lib/__tests__/recovery.test.mjs` (new). Do not import anything from the repo in either module except the test importing `../recovery.mjs`.

The crew saves two JSON objects. `state` is the run (`currentFlake`, `currentSlug`, `branch`). `fstate` is one flake, or null when its file does not exist (`phase`, `sessionId`, `requestFile`, `verifyOk`). A `kill -9` can land between any two saves.

## `export function resumeStage(state, fstate)`
Return the first that matches:
1. `'none'`: `state.currentFlake` is empty.
2. `'redetect'`: `currentSlug` or `branch` is empty, or `fstate` is null. Nothing was started, so the flake must be found again.
3. `'ship'`: `fstate.phase === 'verified'` and `verifyOk` is true. Only commit, PR, gate and merge are left.
4. `'decide'`: `fstate.phase === 'verified'` and `verifyOk` is not true. The fix was judged; only retry or refuse is left.
5. `'verify'`: `fstate.sessionId` is set. Tirion finished, the checks did not.
6. `'tirion'`: `fstate.phase === 'request_ready'` and `requestFile` is set. The diagnosis is done, Tirion is not.
7. `'diagnose'`: anything else.

## `export const needsCleanTree = (stage) => ...`
True only for `'redetect'`, `'diagnose'` and `'tirion'`: a half-written edit from the killed process must be undone first. In the other stages the edit IS the fix and must be kept.

## `export const STEPS` and `export function stepOf(stage)`
`STEPS` is `['diagnose', 'prepare', 'tirion', 'verify', 'gate', 'merge']`. `stepOf` returns the 1-based step a stage continues from: `diagnose` 1, `tirion` 3, `verify` 4, `decide` 4, `ship` 5, otherwise null.

## Tests
One test per stage, a test that `needsCleanTree` is right for all seven stages, `stepOf` for all seven, and one where `fstate` has a `sessionId` AND phase `verified` (must not be `'verify'`).

Finish by running `npx vitest run agents/lib/__tests__/recovery.test.mjs` and fix failures. Reply with the list of files changed.
