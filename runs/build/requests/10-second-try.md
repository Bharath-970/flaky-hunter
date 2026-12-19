# Build task 10: second try after a rejection, and pause on model limits

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state in this repo. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove imports, `export` keywords or closing braces that are still needed.

Touch ONLY: `agents/lib/attempts.mjs` (new), `agents/lib/__tests__/attempts.test.mjs` (new), `agents/crew.mjs`, `agents/overnight.mjs`, `agents/lib/report.mjs`, `agents/lib/__tests__/report.test.mjs`.

`agents/lib/tirion.mjs` already exports `parseRateLimit(text)` (null or `{ daily, waitMs }`), and `runTirionFix` already returns `rateLimit` (null or `{ daily, waitMs }`).

## 1. `agents/lib/attempts.mjs`
- `attemptName(slug, attempt)`: `slug` for attempt 1 or missing, otherwise `<slug>-a<attempt>`.
- `shouldRetry(flakeState, maxAttempts)`: true only if `flakeState.verifyOk` is false, `flakeState.diffPolicy` is set (verification really ran), `flakeState.rateLimit` is not set, and `(flakeState.attempts || 1) < maxAttempts`.
- `nextAttemptState(flakeState, reason, patch)`: a new object copied from `flakeState` with `attempts` + 1, `phase: 'started'`, `sessionId: null`, `verifyOk: false`, `diffPolicy`, `reruns`, `suite`, `bugCheck`, `rateLimit` set to null, `unexpectedFailures: []`, and `rejection: { reason, patch: patch.slice(0, 4000) }`. Does not mutate its input.
- `async setAsideEdits({ repoRoot, outDir, name })`: using `runCommand` from `./proc.mjs`, saves `git diff -- tests src` to `<outDir>/<name>.patch` if not empty; moves untracked files (`git ls-files --others --exclude-standard -- tests src`) to `<outDir>/<name>/<same relative path>`; then runs `git checkout -- tests src`. Returns the patch text. It moves untracked files and never deletes them.

## 2. `agents/crew.mjs`
- `prepareFixRequest`: name the request file `${attemptName(slug, state.attempts)}-request.md`. When `state.rejection` is set, add before the final "Reply with one JSON object" line:
  ```
  YOUR PREVIOUS FIX WAS REJECTED: <reason>
  It was undone. Do not repeat it. This was the rejected diff:
  <patch>
  ```
- `runTirionFixTool`: use `attemptName(slug, state.attempts)` for the events, err and session file names. Save `state.rateLimit = result.rateLimit || null`. When it is set, also set `state.phase = 'rate_limited'` and `state.sessionId = null`.
- `runVerify`: directly after reading the state, if `state.rateLimit` is set, return `{ ok: false, rateLimited: true }` without running or writing anything.

## 3. `agents/overnight.mjs`, `processFlake`
- The fresh state starts with `attempts: 1`.
- Put the part from `const fstate = readJson(...)` through the `try/catch` that runs the workflow into a loop, one pass per attempt. In each pass use `const name = attemptName(slug, fstate.attempts)`: `runId` is `fix-${name}` and the checkpoint file is `${name}.checkpoint.json`. `resuming && alreadyFixed` may only apply to the first pass.
- After each pass, read the flake state again as `after`, then:
  1. `const limit = after.rateLimit || parseRateLimit(runError)`. If `limit` is set: call `setAsideEdits`, set `state.pausedUntil` to the ISO time `now + limit.waitMs + 60000`, append the pipeline event `fix_deferred` with `{ slug, flake: flake.id, daily: limit.daily, until: state.pausedUntil }`, clear `currentFlake`, `currentSlug`, `branch`, set phase `idle`, save the state, check out main, and return `{ outcome: 'deferred' }`. It is NOT a refusal: do not write to the refusals log or the ledger, and do not add the flake to `processed` or `blocked`.
  2. If `shouldRetry(after, config.tirion.maxFixAttempts)`: compute the reason with `verifyFailureReason(after)`, call `setAsideEdits`, record the rejection in the ledger and the refusals log exactly as the existing blocked path does plus `attempt: after.attempts`, append the pipeline event `fix_retry` with `{ slug, reason }`, write `nextAttemptState(after, reason, patch)` to the flake state file, and continue the loop.
  3. Otherwise leave the loop and go on with the existing code.
- `setAsideEdits` uses `outDir: join(runs, 'rejected')` and the attempt name. Use it in the existing blocked path too, in place of `discardProductChanges()` there.
- The existing final refusal record also gets `attempt: after.attempts`.
- Wherever `${slug}-events.jsonl` is used for the commit message and the receipt, use `${attemptName(slug, after.attempts)}-events.jsonl`.

## 4. `agents/overnight.mjs`, main loop
Only start a new fix when `!state.pausedUntil || Date.now() >= Date.parse(state.pausedUntil)`. While paused, keep running suite cycles and sleeping as usual.

## 5. `agents/lib/report.mjs`
- Refusal bullets: after the stage, add ` (attempt N)` when the record has `attempt`.
- "Reliability": add the line `- Fixes paused by the model's usage limit: N. Second tries: M.` from in-window `fix_deferred` and `fix_retry` events, and add `deferred` and `retries` counts to the JSON.
- The line `- None. This run found nothing to fix.` is only true when there are also no `fix_deferred` events. If there are, print `- None finished. Fixes were paused by the model's usage limit.`

## Tests
`attempts.test.mjs`: every function. Test `setAsideEdits` against a real temporary git repo (run `git init` there with a local user name and email): a tracked edit ends up in the patch and is undone, and an untracked test file is moved, not lost. Extend `report.test.mjs` for the three report changes.

Finish by running `node --check agents/crew.mjs`, `node --check agents/overnight.mjs` and `npx vitest run agents/lib/__tests__/attempts.test.mjs agents/lib/__tests__/report.test.mjs`, and fix failures. Reply with the list of files changed.
