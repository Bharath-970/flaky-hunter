# Build task 20: repair agents/overnight.mjs

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/overnight.mjs` and `agents/lib/morning.mjs` (point 7). The unit tests do not cover `overnight.mjs`, so passing tests prove nothing here. Work through the points one at a time and re-read the file after each.

1. `const runs = config.paths.runsDir;` was deleted but `runs` is still used. Put it back above `const tirionPidFile`... and then delete the local `const tirionPidFile` line: import `tirionPidFile` from `./crew.mjs` instead.
2. `commitRunsEvidence` uses `commitMessage`, which is no longer imported. Import it again from `./lib/gitgh.mjs`.
3. `finishMerge` is called twice but defined nowhere. Define it above `processFlake`, exactly as given in `runs/build/requests/19-resume-wiring-fixes.md`, point 3.
4. In the attempt loop the `verify`, `tirion` and `diagnose` branches only log and do no work. Replace the whole `if / else if` chain inside that `try` with:
```js
      if (stage === 'verify') {
        await runVerify(flakeStateFile);
      } else if (stage === 'tirion') {
        await runTirionStep(flakeStateFile);
        await runVerify(flakeStateFile);
      } else if (stage !== 'ship' && stage !== 'decide') {
        // A killed diagnosis starts again: its checkpoint and journal entries are half-written.
        if (stage === 'diagnose') rmSync(checkpointFile, { force: true });
        const runId = stage === 'diagnose' ? `fix-${name}-r${Date.now()}` : `fix-${name}`;
        const crew = buildCrew({ journalPath, runId, onEvent: checkpointSaver(checkpointFile) });
        await runOrResumeFix({ crew, stateFile: flakeStateFile, flatInput, checkpointFile });
      }
```
   Delete the earlier `const crew = buildCrew(...)` line in that loop. Import `rmSync` instead of `unlinkSync` from `node:fs`.
5. Delete the block that starts with `const existingMerges = readJsonl(mergesLog);` and `alreadyRecorded` outside `finishMerge`.
6. In `main()` the state file path must not fall back to `state.currentFlake`. Use `const fstate = state.currentSlug ? readJson(join(stateDir, \`${state.currentSlug}.json\`), null) : null;` and pass `fstate` itself, not `{}`, to `resumeStage`. Put back the log line `verify green; committing fix and opening PR` with slug and sessionId, just before `addPaths(['tests'], ...)`.
7. `morning.mjs`, `refusalLines`: put a full stop after the reason, before ` A later try was merged.`, unless the reason already ends with one. Update `agents/lib/__tests__/morning.test.mjs` for that.

Finish by running `node -e "import('./agents/overnight.mjs').then(() => console.log('loads'))"` and `npx vitest run agents`, and fix failures. Then open `agents/overnight.mjs` and confirm that every function it calls is imported or defined. Reply with the list of files changed.
