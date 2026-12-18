# Flaky Hunter

Overnight agent crew that hunts flaky tests, hands every fix to [Tirion](https://www.sonarsource.com/),
and merges only when the [SonarQube](https://www.sonarsource.com/products/sonarqube/) quality gate says OK.

Built for the **Night Shift** hackathon (WeMakeDevs × Sonar × Future AGI).

> Six flaky tests. One night. Nobody watching. Every merge earned.

## What it does

1. **Detector** — runs the Vitest suite repeatedly with shuffled file/test order and records which tests
   pass *and* fail. Only tests with both a pass and a fail across a window are flakes.
2. **Diagnoser** — an Omega agent classifies each flake (ordering, timing, randomness, shared state,
   external dependency) from the failing and passing executions.
3. **Fixer** — hands the diagnosis to a **headless Tirion** session that edits the repo. Every code change
   is authored by Tirion and recorded as a machine-readable `--format jsonl` stream plus an exported,
   redacted session bundle. A repo skill (`tirion/skill`) encodes the fix rules.
4. **Gatekeeper** — pushes the branch, opens a PR, runs the SonarQube Cloud scanner on the PR, polls the
   quality gate, and reads Sonar issues through the API. It independently re-runs the target test 20× and
   the full suite, and checks the diff touches only tests. **Merge only on a passing gate.**
5. **Reporter** — writes the morning report from evidence only: flakes, fixes, gate responses, costs,
   crash/resume events, and a replayable log.

All orchestration is an **Omega** agent workflow (`AgentWorkflowRunner`) with a durable tool journal and
atomic checkpoints, so a `kill -9` mid-run resumes where it stopped without repeating finished work.

## Why this uses both tools deeply

- **Tirion** — headless `--prompt --format jsonl` wire streams, `--prompt-permission-mode allow-and-record`
  audit, a repo skill, a routine automation definition, replayable `sessions export` bundles, and cost data.
- **Omega** — durable journaled workflow + checkpoints (crash-safe resume), proof receipts
  (`omega-evidence-proof/v0`), a hash-chained promotion ledger, and the overnight monitor loop.
- **Together (the point)** — Omega detects a flake, **hands the fix to Tirion**, then the Omega gatekeeper
  reads the **SonarQube gate and issues via the API** and merges **only when the gate is OK**. A refusal is a
  successful gate, not an incident; every decision is written to the ledger.

## Repo layout

```
src/            tiny order/payment utilities (the system under test)
tests/          6 flaky tests + stable controls
agents/         Omega pipeline, overnight loop, Sonar/Tirion/Git tooling
tirion/         Tirion skill + automation definitions
runs/           timestamped evidence: cycles, Tirion streams, gates, ledger, receipts, report
```

## Evidence

| What | Where |
|---|---|
| ≥6h unattended cycle log | `runs/cycles.jsonl` (ISO timestamps) |
| Tirion stream per fix | `runs/tirion/*-events.jsonl` (+ `*-session.json` exports) |
| SonarQube gate per PR / main | `runs/gate/*.json`, `runs/gate-main.json` |
| Proof receipts (Omega) | `runs/proofs/pr-*.json` |
| Hash-chained promotion ledger | `runs/ledger.json` |
| Merges / refusals | `runs/merges.jsonl`, `runs/refusals.jsonl` |
| Morning report | `runs/REPORT.md` |
| Crash-resume proof | `runs/crash-test.md` |

### Results so far

- Autonomous deflake PRs merged to `main` (each: Tirion fix → 20× rerun → Sonar gate OK → squash merge):
  `ids`, `latency`, `race`, `retry`, `session`, `timeout`.
- Fail-closed refusals recorded in `runs/refusals.jsonl` (e.g. a weak fix the 20× rerun caught).
- `main` quality gate: **OK** (`runs/gate-main.json`).

## Pull the plug

`runs/crash-test.md` documents the live test: `kill -9` mid-fix at the Tirion boundary, restart, and the run
resumes from the persisted checkpoint — finished steps (diagnose/prepare/Tirion) are **skipped**, only the
unfinished verify runs, and the same Tirion session completes the PR. Reproduce:

```sh
node agents/overnight.mjs --once &   # let Tirion finish (watch runs/state/<slug>.json)
kill -9 <pid>                        # pull the plug
node agents/overnight.mjs --once     # resumes; finished work is not repeated
```

## Reproduce

```sh
npm install
npx vitest run                 # passes sometimes and fails sometimes — by design
export SONAR_TOKEN=... GOOGLE_API_KEY=...   # + gh auth + Tirion auth
node agents/overnight.mjs      # ≥6h monitor loop (use caffeinate -dimsu overnight)
```

## Limits

- SonarQube Cloud **free plan**: automatic analysis off; analysis is scanner-driven; Sonar way gate.
- The sample service is intentionally small; the flaky tests are planted and calibrated.
- Tirion runs on the free Google tier, so the loop backs off and retries through rate limits.
