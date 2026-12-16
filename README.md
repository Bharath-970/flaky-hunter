# Flaky Hunter

Overnight agent crew that hunts flaky tests, hands every fix to [Tirion](https://www.sonarsource.com/), and merges only when the [SonarQube](https://www.sonarsource.com/products/sonarqube/) quality gate says OK.

Built for the **Night Shift** hackathon (WeMakeDevs × Sonar × Future AGI).

> Status: scaffolding in place; overnight evidence lands in [`runs/`](runs/).

## What it does

1. **Detector** — runs the Vitest suite repeatedly with shuffled file/test order and records which tests pass *and* fail.
2. **Diagnoser** — classifies each flaky test (ordering, timing, randomness, shared state, external dependency) using the failing and passing executions.
3. **Fixer** — hands the diagnosis to a headless Tirion session that edits the repo. Every code change in this project is authored by Tirion and recorded as a machine-readable JSONL stream plus an exported session bundle.
4. **Gatekeeper** — pushes the branch, opens a PR, runs the SonarQube Cloud scanner on the PR, polls the quality gate, and reads Sonar issues through the API. Merge only on a passing gate.
5. **Reporter** — writes the morning report: what was flaky, what changed, gate evidence, and a replayable log.

All orchestration is an Omega agent workflow with a durable journal and checkpointed state, so a `kill -9` mid-run resumes where it stopped without double-fixing.

## Repo layout

```
src/            tiny order/payment utilities (the system under test)
tests/          6 flaky tests + 9 stable controls
agents/         Omega pipeline, overnight loop, Sonar/Tirion/Git tooling
tirion/         Tirion skill + automation definitions
runs/           timestamped evidence: rerun logs, Tirion streams, gates, ledger, report
```

## Reproduce

```sh
npm install
npx vitest run     # suite passes sometimes and fails sometimes — by design
npm run overnight  # requires SONAR_TOKEN, GOOGLE_API_KEY, gh auth, Tirion
```

## Evidence

- `runs/cycles.jsonl` — timestamped cycle log of the ≥6-hour overnight run
- `runs/gate/` — SonarQube quality-gate JSON for every PR and for `main`
- `runs/tirion/` — Tirion JSONL streams and session exports for every fix
- `runs/ledger.json` — hash-chained promotion ledger
- `runs/REPORT.md` — morning report
