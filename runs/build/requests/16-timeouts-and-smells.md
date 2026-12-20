# Build task 16: slow-machine time limits and small Sonar issues

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/__tests__/attempts.test.mjs`, `agents/lib/__tests__/baseline.test.mjs`, `agents/lib/__tests__/mutation.test.mjs`, `agents/lib/tirion.mjs` and `agents/lib/mutation.mjs`.

1. Tests that start real processes timed out on a busy machine. Give the git tests in `attempts` and `baseline` a 30000 ms limit, and the fixture-repo test in `mutation` 180000 ms, as the last argument of that test. Change no assertion and no other test.
2. `tirion.mjs`, `parseRateLimit`: use `Number.parseFloat` and `Number.isNaN`. No behaviour change.
3. `mutation.mjs`, `parseSourceImports`: the import regex can backtrack badly on long input. Rewrite it so it cannot, for example with bounded, non-overlapping parts. These must still parse: multi-line clauses, `a as b`, single or double quotes, several imports in a file.

Finish by running `npx vitest run agents` and fix failures. Reply with the list of files changed.
