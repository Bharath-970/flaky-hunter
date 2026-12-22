# Build task 25: the facts behind the crew's dashboard

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/run-facts.mjs` (new) and `agents/lib/__tests__/run-facts.test.mjs` (new). Import nothing from the repo in `run-facts.mjs`.

The crew ends each run by drawing a dashboard. This module turns its logs into plain data for it. Never invent a value: when a source is missing, use null, 0 or an empty array.

## `export function tirionCost(jsonlText)`
Each line is a JSON event. Take the last event with `type === 'session_usage'` and return `{ usd, inputTokens, outputTokens }` from `data.cost`: `estimated_usd_micros / 1e6`, `input_tokens`, `output_tokens`. Skip lines that are not JSON. Return null when there is no such event.

## `export function collectFacts({ startedAt, cycles, merges, refusals, events, flakeStates, costs, now })`
Keep only entries whose `ts` is at or after `startedAt`. `flakeStates` and `costs` are objects keyed by slug. Return:
- `start`: `startedAt`. `end`: the latest `ts` among the kept cycles and events, or `now`. `hours`: one decimal.
- `cycles`: `[{ ts, failed }]` with `failed` = `numFailed` or 0. `greenAtEnd`: how many cycles in a row at the end have `failed === 0`.
- `fixes`: one per merge, in order: `{ flake, file, pr, session, gate, reruns, passes, failures, cause, evidence, bugsCaught, bugsTotal, bugNames, patch, foundAt, mergedAt, minutes, attempts, usd }`. From the merge: `flake`, `pr`, `sessionId`, `gate`, `reruns`, `ts` (`mergedAt`). From `flakeStates[merge.slug]`: `flake.file`, `flake.passes`, `flake.failures`, `startedAt` (`foundAt`), `attempts`, `patch`, `bugCheck.required` (`bugNames`, its length is `bugsTotal`, minus the length of `bugCheck.missed` is `bugsCaught`), and `diagnosis`, a JSON string with `cause` and `evidence` (null when it does not parse). `minutes`: from `foundAt` to `mergedAt`, one decimal. `usd` from `costs[slug]`.
- `refused`: one per refusal: `{ flake, reason, attempt, patch, mergedLater }`. Drop a leading `verify failed: ` from the reason. `patch` is `flakeStates[slug].rejection.patch` or null. `mergedLater` is true when a kept merge has the same flake and a later `ts`.
- `restarts`: for each kept `overnight_start` event after the first: `{ stoppedAt, startedAt, flake, step, steps }`. `stoppedAt` is the `ts` of the event just before it. The last three come from the first `resumed` event before the next `overnight_start`, else null.
- `pauses`: the number of `fix_deferred` events. `errors`: the number of `workflow_error` and `process_error` events. `usd`: the sum of all known costs, or null when none is known.
Use one small function per item. No function longer than about 30 lines.

## Tests
Build small inputs by hand. Cover: entries before `startedAt` ignored, a fix with all fields, a fix with no saved state, a refusal merged later and one that was not, a restart with and without `resumed`, the green streak, broken diagnosis JSON, and `tirionCost` with two usage events, bad lines and none.

Finish by running `npx vitest run agents/lib/__tests__/run-facts.test.mjs` and fix failures. Reply with the list of files changed.
