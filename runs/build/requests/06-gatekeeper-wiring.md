# Build task 06: use the bug check in the gatekeeper

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`.

Touch ONLY these files: `agents/crew.mjs`.

Keep your context small: read only the files named here, and do not print whole files again after writing them.

`checkStillCatchesBugs({ repoRoot, file, originalTest, fixedTest })` already exists in `agents/lib/mutation.mjs`. It returns `{ ok, reason, calmSeeds, checked, required, missed }` and never throws.

## `agents/crew.mjs`, in `runVerify`
- One test file per fix: if `productChanges` holds any path other than `f.file`, the diff policy fails with detail `unrelated change: <paths>` (keep the existing `non-test change: ...` detail for non-test paths, which takes precedence).
- Untracked files (`??`) that are not noise also count as product changes. Today they are skipped, but `git add tests` would commit them.
- When the diff policy is ok, the reruns all passed and there are no unexpected failures, run `checkStillCatchesBugs` with `originalTest` from `git show HEAD:<file>` and `fixedTest` read from disk. Store the result as `state.bugCheck`, require `bugCheck.ok` for `verifyOk`, and add `bugCheck` to the returned object and the `verified` pipeline event. When it was not run, `state.bugCheck` is null and `verifyOk` is false.
- Add this rule to the Tirion request in `prepareFixRequest`: `- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).`
- Fix the `verify_fix` tool description to describe what it really does.


Finish by running `node --check agents/crew.mjs`. Reply with the list of files changed.
