# Build task 08: use the new report module in the overnight loop

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`.

Touch ONLY these files: `agents/overnight.mjs`.

Keep your context small: read only the files named here, and do not print whole files again after writing them.

`agents/lib/report.mjs` already exports `buildReport`, `verifyFailureReason` and `initialOrResumedState`. Read it first.

## 3. `agents/overnight.mjs`
- `generateReport` keeps its name, signature and output files, but only gathers data and calls `buildReport`. Remove the old formatting code and unused imports.
- `loadState`: when the saved state has `phase === 'done'`, return a fresh initial state, so a new run never inherits the old window, cycle count or processed flakes. A state in any other phase is still resumed. Use `initialOrResumedState(saved, nowIso)` from `./lib/report.mjs`.
- Blocked fixes: `reason` = `runError || \`verify failed: ${verifyFailureReason(after)}\``.
- Pass `bugCheck: after.bugCheck` to `createMergeReceipt`.
- PR body: after the "Independent verification" line add `- Bug check: caught <caught>/<required> deliberate breakages the original test caught` from `after.bugCheck.required.length` and `after.bugCheck.missed.length`.


Finish by running `node --check agents/overnight.mjs`. Reply with the list of files changed.
