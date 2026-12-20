# Build task 21: see what the crew is doing at a glance

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`.

Touch ONLY `agents/lib/status.mjs` (new) and `agents/lib/__tests__/status.test.mjs` (new). Import nothing from the repo in `status.mjs`.

## `export function statusLine(state, nowIso)`
`state` is the saved run state, or null. Return one line:
- no state: `No run yet.`
- `phase` is `done`: `Finished. <merged> fixed, <blocked> given up, <cycles> suite runs.`
- `currentFlake` is set: `Fixing "<currentFlake>" (<phase>).`
- `pausedUntil` is later than `nowIso`: `Paused by the model limit until <pausedUntil>.`
- otherwise: `Watching. <merged> fixed so far, <cycles> suite runs.`

`merged` and `blocked` are array lengths and `cycles` is a number. Missing values count as 0.

## Tests
One test per line above, and one with missing values.

Finish by running `npx vitest run agents/lib/__tests__/status.test.mjs` and fix failures. Reply with the list of files changed.
