# Build task 17: a morning summary a tired person can read

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/report.mjs`, `agents/lib/morning.mjs` (new) and `agents/lib/__tests__/morning.test.mjs` (new). Also read `agents/lib/__tests__/report.test.mjs`.

## `morning.mjs`: `export function morningSummary({ startedAt, endIso, hours, cycles, merges, refusals, deferred, stillFlaky, events, timeZone })`
All inputs are already limited to this run. Returns an array of Markdown lines. Every line must come from the inputs: never state something that is not in them. Times are `HH:MM` in `timeZone` (default: the machine's), made with `Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone })`.

In this order, leaving out lines that do not apply:
1. `Good morning. Here is what happened while you were away (<start> to <end>, <hours>h).` Do not say overnight or asleep: runs can be in the daytime.
2. An empty line, then bullets:
   - `- <n> flaky test(s) fixed and merged: <flake> (#<pr>), ...` Use `test` for 1 and `tests` otherwise. With no merges: `- No flaky tests fixed.`
   - `- <n> bad fix(es) refused before merging.` then one indented bullet per refusal: `  - <flake>: <reason>` and, if the same flake is also in `merges`, add ` A later try was merged.`
   - For each event `overnight_start` after the first one: the stop time is the `ts` of the event just before it. `- <stop>: the process stopped. <start>: started again.` If a `resumed` event follows before the next `overnight_start` and has `step` and `steps`, end with ` and picked up <flake> from step <step> of <steps>.` instead of the final full stop.
   - `- The model's usage limit paused fixing <n> time(s).` when `deferred` is above 0.
   - `- SonarQube quality gate: passed on all <n> merged PRs.` only when there are merges and every one has `gate === 'OK'`.
   - `- Test suite checked <n> times.` from `cycles`.
   - `- Needs you: <k> test(s) still flaky: <ids>.` or, when there are none, `- Needs you: nothing.`
Keep each function short: split it into small helpers.

## `report.mjs`
In `buildReport`, right after the `# Flaky Hunter: morning report` line and its empty line, add the summary lines, an empty line, and `## Details`, then the rest exactly as it is now. Remove no existing line. Do not change the JSON.

## Tests
With `timeZone: 'UTC'`: merges and one refusal later merged, a restart with a `resumed` event, a restart without one, no merges at all, a merge whose gate is not `OK` (no gate line), still flaky tests, and one call of `buildReport` showing the summary comes before `## Details`.

Finish by running `npx vitest run agents/lib/__tests__/morning.test.mjs agents/lib/__tests__/report.test.mjs` and fix failures. Reply with the list of files changed.
