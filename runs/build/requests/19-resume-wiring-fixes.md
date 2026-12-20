# Build task 19: correct the crash-resume wiring

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/overnight.mjs` and `agents/crew.mjs`. Also read `agents/lib/recovery.mjs`, `agents/lib/leftover.mjs` and `agents/lib/gitgh.mjs`.

A review of build 13 found these faults. Fix every one.

1. **Missing imports.** `agents/overnight.mjs` calls `ensureOnBranch` and `runTirionStep` without importing them. Import `ensureOnBranch` from `./lib/gitgh.mjs`, `runTirionStep` from `./crew.mjs` and `stopLeftover` from `./lib/leftover.mjs`. Remove `commitMessage` from the imports only if nothing uses it (`commitRunsEvidence` does).
2. **Push is skipped after a crash between commit and push.** Call `commitStaged` and then ALWAYS `pushBranch(branch, ...)`. Pushing twice is harmless.
3. **A merged PR is not recorded.** Add one function and use it in both places:
```js
async function finishMerge({ state, pr, slug, flake, fstate, gateStatus }) {
  const reruns = fstate.reruns;
  const record = { ts: new Date().toISOString(), pr, slug, flake: flake.id, sessionId: fstate.sessionId, gate: gateStatus, reruns: `${reruns?.passRuns}/${reruns?.times}` };
  if (!readJsonl(mergesLog).some((m) => m.pr === pr)) {
    appendJsonl(mergesLog, record);
    ev('merged', record);
  }
  state.merged = [...new Set([...(state.merged || []), flake.id])];
  log.info('MERGED', record);
}
```
   In the normal merge path it replaces the code from `const mergeRec` to `log.info('MERGED', mergeRec)`. In the resume path, when the PR is already `MERGED`: `checkoutMainAndPull`, read the gate status from `join(config.paths.gateDir, \`pr-${pr}.json\`)` (`?.status || 'UNKNOWN'`), call `finishMerge`, then update `processed`, clear the current flake, save, `commitRunsEvidence` with the same message format as the normal path, and return.
4. **`redetect` is never reached.** In `main()` test `if (state.currentFlake)`, not `currentSlug`. Read `fstate` with a default of `null`, not `{}`, and only when `currentSlug` is set. For `redetect` the clearing must also happen when only `currentFlake` is set.
5. **The leftover-Tirion check is never called.** In `crew.mjs` export `const tirionPidFile = join(config.paths.stateDir, 'tirion-pid.tmp')` and pass it as `pidFile` in `runTirionStep`. In `main()`, right after `loadState()` and before anything touches git: `if (await stopLeftover({ pidFile: tirionPidFile })) log.warn('stopped a Tirion left behind by a killed run');`.
6. **The resumed flake has no details.** In `processFlake`, when resuming, use the saved flake for `file`, `passes` and `failures`: `flake = { ...flake, ...fstate.flake }`.
7. **Dead code and notes.** Remove the block with `alreadyRecorded`, and the comments that talk about requirements or ask questions.
8. Log text must be exactly `resuming at ${stage} stage; skipping finished steps`, without angle brackets, once per resume. Remove the other `resuming at ... stage` lines.

Finish by running `node --check agents/overnight.mjs && node --check agents/crew.mjs && npx vitest run agents` and fix failures. Then read your diff again and check all eight points. Reply with the list of files changed.
