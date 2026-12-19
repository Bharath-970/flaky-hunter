# Build task 07: honest run report and Tirion replies

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`.

Touch ONLY these files: `agents/lib/tirion.mjs` (parseStream only), `agents/lib/report.mjs` (new), `agents/lib/__tests__/clients.test.mjs` (parseStream cases only), `agents/lib/__tests__/report.test.mjs` (new).

Keep your context small: read only the files named here, and do not print whole files again after writing them.

## 1. `parseStream` in `agents/lib/tirion.mjs`
Tirion emits `{"type":"text_delta","data":"KEY_OK"}`: `data` is a plain string. The code only handles an object, so replies are lost. Accept both a string and the existing object forms. Add a test with string deltas split over two events.

## 2. New `agents/lib/report.mjs` (pure functions: no file IO, no config import)

`export function verifyFailureReason(state)` returns a string. `state` is the persisted flake state (`diffPolicy`, `reruns`, `suite`, `unexpectedFailures`, `bugCheck`). First match wins:
1. `diffPolicy` missing: `verification did not run`
2. `diffPolicy.ok` false: `diffPolicy.detail`
3. `reruns?.allPassed` not true: `reruns not green (P/T)` using `reruns.passRuns` and `reruns.times` (0 when missing)
4. non-empty `unexpectedFailures`: `unexpected suite failures: a, b`
5. `bugCheck` missing: `bug check did not run`
6. `bugCheck.ok` false: `bugCheck.reason`
7. otherwise `verify failed for an unknown reason`

`export function buildReport({ state, cycles, merges, refusals, events, ledgerEntries, mainGate, now })` returns `{ markdown, json }`. `now` is an ISO string.
- The window starts at `state.startedAt` (fall back to the first cycle ts, then `now`). Compare times with `Date.parse`, never as strings: `startedAt` can have microseconds.
- Keep only cycles, merges, refusals, events and ledger entries whose timestamp (`ts`, or `recordedAt` for ledger entries) is >= window start. The window ends at the last in-window cycle ts, or `now` if there are none.
- `restarts` = number of in-window events with `event === 'overnight_start'`, minus 1, minimum 0.
- `longestGapMinutes` = longest gap between consecutive in-window cycles, one decimal (0 if fewer than 2).
- `cyclesWithFailures` = in-window cycles with `numFailed > 0`.
- Markdown, in this order:
  - `# Flaky Hunter: morning report`
  - `Window: <start> → <end> (<hours>h)`
  - `Suite cycles: N (M with failures). Restarts: R. Longest gap between cycles: Gmin.`
  - `## Flakes handled in this run`: one bullet per merge `- <flake>: MERGED in PR #<pr> (reruns <reruns>, gate <gate>, Tirion session <sessionId>)`, then one bullet per refusal `- <flake>: REFUSED at <stage>: <reason>`. If there are neither, exactly `- None. This run found nothing to fix.`
  - `## Before this run`: counts of earlier merges and refusals with the sentence `These are not results of this run.` Omit the section if both are zero.
  - `## Still flaky`: tests in the last 12 in-window cycles that both passed and failed and were not merged in this run; omit if empty. Use `classifyCycles` from `./vitest.mjs`.
  - `## Reliability`: in-window ledger entry count, count of in-window events whose `event` is `workflow_error` or `process_error`, and main quality gate.
  - `## Cost`: keep the existing cost line from `generateReport` in `agents/overnight.mjs`.
  - `## Evidence index`: keep the existing bullets from `generateReport`.
- `json`: `{ generatedAt, window: { first, last, hours }, cycles, cyclesWithFailures, restarts, longestGapMinutes, flakesHandled, merges, refusals, earlier: { merges, refusals }, ledgerEntries, mainGate }`. `merges` and `refusals` hold in-window records only; `earlier` holds counts; `hours` is a number with one decimal; `flakesHandled` is the number of distinct flake names in in-window merges and refusals.


Also export from `agents/lib/report.mjs`: `initialOrResumedState(saved, nowIso)`. When `saved` is missing or `saved.phase === 'done'` it returns `{ startedAt: nowIso, phase: 'init', currentFlake: null, currentSlug: null, branch: null, runId: null, processed: [], merged: [], blocked: [], cycles: 0, lastCycleAt: null }`; otherwise it returns `saved`.

## Tests
`agents/lib/__tests__/report.test.mjs` must cover: every `verifyFailureReason` branch; merges from before the window are excluded from results and counted as earlier; a run with no fixes prints the "None" line; restarts, gap and cyclesWithFailures; a `startedAt` with microseconds; `initialOrResumedState` for done, in-progress and missing state.

Finish by running `npx vitest run agents/lib/__tests__/report.test.mjs agents/lib/__tests__/clients.test.mjs` and fix failures. Reply with the list of files changed.
