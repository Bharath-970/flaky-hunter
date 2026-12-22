# Build task 22: turn SonarQube findings into a new fix request

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/sonar-feedback.mjs` (new) and `agents/lib/__tests__/sonar-feedback.test.mjs` (new). Import nothing from the repo in `sonar-feedback.mjs`.

After Tirion's fix is pushed, SonarQube scans its PR. Today the crew only merges or stops. These helpers let it send the findings back to Tirion once.

`gate` is `{ status, conditions: [{ status, metricKey, actualValue, errorThreshold }] }`. `issues` is `{ total, issues: [{ severity, rule, component, line, message }] }`. Either can be null or have missing fields.

1. `export function needsSonarFix({ gate, issues, rounds = 0, maxRounds = 1 })`: true when `rounds < maxRounds` and either the gate status is exactly `'ERROR'` or there is at least one open issue. A gate that is `NONE` or `TIMEOUT` gave no verdict, so it returns false even if there are issues.
2. `export function sonarFindings({ gate, issues })`: an array of strings. First one per condition whose status is set and not `OK`: `<metricKey>: <actualValue>, the limit is <errorThreshold>`. Then one per issue, at most 10: `<file>:<line> <rule>: <message>`. `file` is the part of `component` after the first `:`. Leave out `:<line>` when there is no line. Cut each message to 200 characters and replace line breaks with spaces.
3. `export function sonarReason(findings)`: `SonarQube found: ` followed by the findings joined with `; `. With no findings: `SonarQube gate failed without details`.
4. `export function sonarRetryState(state, findings)`: a new object, never changing `state`. It copies `state`, then sets `sonarRounds` to one more than before (missing counts as 0), `sonarFindings` to the findings, `attempts` to one more than before (missing counts as 1), `phase` to `'sonar_retry'`, `verifyOk` to false, and `sessionId`, `requestFile`, `diffPolicy`, `reruns`, `suite`, `bugCheck` and `rejection` to null. It keeps `pr`, `branch`, `flake` and `diagnosis`.

## Tests
Cover: gate failed, gate OK with open issues, gate OK without issues, no rounds left, `NONE` and `TIMEOUT`, null input, more than 10 issues, a message with line breaks and over 200 characters, an issue without a line, and that `sonarRetryState` leaves its input unchanged.

Finish by running `npx vitest run agents/lib/__tests__/sonar-feedback.test.mjs` and fix failures. Reply with the list of files changed.
