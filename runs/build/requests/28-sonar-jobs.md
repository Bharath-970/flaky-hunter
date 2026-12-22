# Build task 28: pick a SonarQube issue and judge its fix

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/sonar-jobs.mjs` (new) and `agents/lib/__tests__/sonar-jobs.test.mjs` (new). Import nothing from the repo in `sonar-jobs.mjs`. Pure functions only: no file access, no network, no processes.

When no test is flaky, the crew takes an open SonarQube issue from its own code and has Tirion fix it.

A SonarQube issue looks like this: `{"key":"AaKO","severity":"MAJOR","type":"CODE_SMELL","rule":"javascript:S8786","component":"Bharath-970_flaky-hunter:agents/lib/mutation.mjs","line":37,"message":"Simplify this regular expression."}`

## `export function pickIssue({ issues, known })`
- `issues` is the array of issues, `known` an array of job ids that were already handled.
- An issue qualifies when its `type` is `CODE_SMELL` or `BUG`, and its file (the part of `component` after the first `:`) ends in `.mjs`, starts with `agents/` or `src/`, and does not contain `__tests__`.
- Order: `BLOCKER`, `CRITICAL`, `MAJOR`, `MINOR`, `INFO`, then by `key`.
- Return the first qualifying issue whose job id is not in `known`, as a job, or null: `{ kind: 'issue', id, key, rule, line, message, file, signatures: [message], passes: 0, failures: 0 }`, where `id` is `` `${rule} in ${file}` ``.

## `export function issueDiffPolicy({ changedFiles, file, diff })`
`changedFiles` is an array of paths, `diff` the unified diff text. Return `{ ok, onlyTests: false, weakened, deletedTest: false, changedFiles, detail }`.
- No changed files: not ok, detail `no change was made`.
- Any changed file other than `file`: not ok, detail `unrelated change: ` and those files joined with `,`.
- An added line (starts with `+`, but not `+++`) containing `NOSONAR`, `eslint-disable` or `@ts-ignore`, in any letter case: not ok, `weakened` true, detail `silenced the check instead of fixing it`.
- Otherwise ok, detail `` `only ${file} changed, no check silenced` ``.

## `export function issueStillOpen({ issues, job })`
True when any issue in the array has the same `rule` and the same file as the job.

## Tests
Cover every rule above, including the order, `known`, a file in `__tests__`, a file outside `agents/` and `src/`, a removed line with `NOSONAR` (allowed), the `+++` header, and lower-case `nosonar`.

Finish by running `npx vitest run agents/lib/__tests__/sonar-jobs.test.mjs` and fix failures. Reply with the list of files changed.
