# Build task 18: tidy the morning summary

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/morning.mjs` and `agents/lib/__tests__/morning.test.mjs`.

`morningSummary` works, but it is one long function and some lines read badly. Keep its signature and the order of the lines.

1. Remove the unused `classifyCycles` import.
2. Split it into small functions that are not exported, each returning an array of lines: `mergeLines`, `refusalLines`, `restartLines`, `limitLines`, `gateLines`, `needsYouLines`. `morningSummary` only sets up values and joins their results. No function longer than about 25 lines, no nested loops: for a restart, take `events.slice(idx + 1)`, cut it at the next `overnight_start` with `findIndex`, then use `find`.
3. Add `const plural = (n, one, many) => ...` returning `"1 bad fix"` or `"3 bad fixes"`, and use it everywhere instead of `(es)` and `(s)`:
   - `- 1 bad fix refused before merging:` / `- 2 bad fixes refused before merging:`
   - `- The model's usage limit paused fixing 1 time.` / `2 times`
   - `- Test suite checked 1 time.` / `180 times`
   - `- Needs you: 1 test still flaky: <ids>.` / `2 tests still flaky`
   - `- SonarQube quality gate: passed on the merged PR.` for one merge / `passed on all 6 merged PRs.`
4. Each refusal line is `  - <flake>: <reason>.` and drops a leading `verify failed: ` from the reason. Add ` A later try was merged.` only when that flake was merged.
5. Without a PR number leave out the brackets.

Update the tests to the new wording and add singular and plural cases.

Finish by running `npx vitest run agents/lib/__tests__/morning.test.mjs agents/lib/__tests__/report.test.mjs` and fix failures. Reply with the list of files changed.
