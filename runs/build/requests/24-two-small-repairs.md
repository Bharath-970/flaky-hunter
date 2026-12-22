# Build task 24: two small repairs

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/sonar-crew.mjs`, `agents/lib/report.mjs` and `agents/lib/__tests__/report.test.mjs`.

1. `agents/sonar-crew.mjs`: `defineWorkflow(...)` returns an object whose `workflow` property is the workflow, as in `agents/crew.mjs`, where the call ends with `}).workflow;`. Make the call in `buildSonarCrew` end the same way. Change nothing else there.
2. `agents/lib/report.mjs`, `buildReport`: the end of the window is the time of the last cycle. When a crashed run is resumed, work continues without new cycles, so the report ends too early. Make `endIso` the later of the last cycle in the window and the last event in the window, or `now` when there are neither. `inWindowEvents` must be computed before `endIso`. Change no other line. Add one test: the last event is 10 minutes after the last cycle, and the window ends at the event.

Finish by running `npx vitest run agents/lib/__tests__/sonar-crew.test.mjs agents/lib/__tests__/report.test.mjs` and fix failures. Reply with the list of files changed.
