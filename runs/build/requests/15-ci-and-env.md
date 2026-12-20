# Build task 15: scan every push, and an example env file

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `.github/workflows/sonar.yml` (new), `.env.example` (new) and `.gitignore`.

1. `.gitignore`: add `!.env.example` on the line after `.env.*`.
2. `.env.example`: `SONAR_TOKEN=` and `GOOGLE_API_KEY=` with one comment line above each saying where to get it (SonarQube Cloud > My Account > Security; Google AI Studio). No values.
3. Workflow `SonarQube`: on push to `main` and on pull_request. `permissions: contents: read`. One `ubuntu-latest` job, `timeout-minutes: 10`: checkout with `fetch-depth: 0`, setup-node 24 with npm cache, `npm ci --ignore-scripts`, then `npx vitest run agents tests/payments-smoke.test.mjs tests/stable.test.mjs --coverage --coverage.reporter=lcov`, then the scan action with `SONAR_TOKEN` from secrets, then the quality gate action. A comment must say the planted flaky tests are left out on purpose. Use exactly these pinned actions: `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`, `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0`, `SonarSource/sonarqube-scan-action@df8fcbf68e4d0aa897a60b23717c13dec6bfe079 # v9.0.0`, `SonarSource/sonarqube-quality-gate-action@7a5fffe8e523c40e0c740b6bc2712ab503e52efa # v1.2.1` (keep the version comment).

Reply with the list of files changed.
