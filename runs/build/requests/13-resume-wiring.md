# Build task 13: continue from the right step after a crash

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/overnight.mjs` and `agents/crew.mjs`. Also read `agents/lib/recovery.mjs`, `agents/lib/gitgh.mjs` and `agents/lib/attempts.mjs`.

## `agents/crew.mjs`
Move the body of `runTirionFixTool`'s `execute` into `export async function runTirionStep(stateFile)` and call it from the tool. No behaviour change.

In `runOrResumeFix`, the Omega runner does not throw when a step fails: it returns `{ status: 'failed', output: { error } }`. Keep the result of `runner.run` and `runner.resume`; when `status === 'failed'` throw `new Error(result.output?.error || 'workflow failed')`, otherwise return it. The caller already turns a thrown rate limit into a pause.

## `agents/overnight.mjs`
1. In `main()`, before the loop: read the flake's state file when `state.currentSlug` is set, and compute `resumeStage(state, fstate)`. For `'redetect'`: log it, `discardProductChanges()`, clear `currentFlake`, `currentSlug`, `branch`, set phase `idle`, save, and go back to main. For `'none'`: go back to main, as today. For every other stage do NOT switch branch there.
2. `processFlake(..., { resuming: true })`: compute the stage again and log `resuming at <stage> stage; skipping finished steps` with slug, stage, sessionId and step (`stepOf(stage)`), and emit `ev('resumed', { slug, flake: flake.id, stage, step: stepOf(stage), steps: STEPS.length })`. First call `findPr(branch)`. If that PR is already `MERGED`, skip straight to recording the merge. Otherwise `ensureOnBranch(branch)`, and if `needsCleanTree(stage)` call `setAsideEdits` with the name `<attemptName>-interrupted`.
3. First pass of the attempt loop when resuming: `verify` runs `runVerify`; `tirion` runs `runTirionStep` then `runVerify`; `ship` and `decide` run nothing; `diagnose` deletes the checkpoint file and runs the whole workflow with the run id `fix-<name>-r<timestamp>`. Later passes work as today. Remove `alreadyFixed`.
4. Shipping must be safe to repeat: use `commitStaged` instead of `commitMessage` for the fix, and `findPr(branch)` before `createPr`. Do not append to `merges.jsonl` when it already has that PR number.
5. Keep the log line text `resuming interrupted flake`.

Finish by running `node --check agents/overnight.mjs && node --check agents/crew.mjs && npx vitest run agents` and fix failures. Reply with the list of files changed.
