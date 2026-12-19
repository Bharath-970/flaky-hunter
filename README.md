# Flaky Hunter

Overnight agent crew that hunts flaky tests, hands every fix to [Tirion](https://www.sonarsource.com/),
and merges only when the [SonarQube](https://www.sonarsource.com/products/sonarqube/) quality gate says OK.

Built for the **Night Shift** hackathon (WeMakeDevs × Sonar × Future AGI).

> Reruns your suite, finds the tests that lie, and logs a reason for every merge and refusal.

## What it does

1. **Detector** — runs the Vitest suite repeatedly with shuffled file/test order and records which tests
   pass *and* fail. Only tests with both a pass and a fail across a window are flakes.
2. **Diagnoser** — an Omega agent classifies each flake (ordering, timing, randomness, shared state,
   external dependency) from the failing and passing executions.
3. **Fixer** — hands the diagnosis to a **headless Tirion** session that edits the repo. Every flake fix
   is authored by Tirion and recorded as a machine-readable `--format jsonl` stream plus an exported,
   redacted session bundle. A repo skill (`tirion/skill`) encodes the fix rules.
4. **Gatekeeper** — pushes the branch, opens a PR, runs the SonarQube Cloud scanner on the PR, polls the
   quality gate, and reads Sonar issues through the API. It independently re-runs the target test 20× and
   the full suite, and checks the diff touches only that test file. It then breaks `src/` on purpose and
   requires the fixed test to catch everything the original caught (`agents/lib/mutation.mjs`).
   **Merge only on a passing gate.** A rejected fix is undone and kept in `runs/rejected/`, and Tirion gets
   one more try with the reason. If the model's usage limit is hit, fixing pauses and the flake stays open.
5. **Reporter** — generates a morning report from the logs of that run only: flakes, fixes and refusals.
   `runs/REPORT-2026-12-18.md` was written by hand from the same evidence.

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

- **Fix sessions (Dec 17):** 8 deflake PRs merged (#3 to #10), each with a Tirion fix, a 20/20 rerun and
  a green Sonar gate. They cover all six planted flakes; #7, #8 and #9 were redundant re-fixes.
- **6.2h unattended run (Dec 18):** 185 cycles, all green. It found no flakes and made no fixes, because
  the fixes were already merged.
- **Refusals:** 4, in `runs/refusals.jsonl`. One was a real policy block (Tirion edited `src/`); three came
  from bugs in our own pipeline.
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
npx vitest run                 # fails at random until the crew has fixed the planted flakes
export SONAR_TOKEN=... GOOGLE_API_KEY=...   # + gh auth + Tirion auth
node agents/overnight.mjs      # ≥6h monitor loop (use caffeinate -dimsu overnight)
```

## Limits

- **Four of the six merged fixes are weak.** `ids`, `race`, `latency` and `timeout` no longer catch
  breakages their original tests caught. They were merged before the gatekeeper had its bug check, which
  now rejects all four. Details in `runs/REPORT-2026-12-18.md`. On Dec 19 all six original flaky tests were
  restored so the crew can fix them again under the stricter checks.
- **One refused edit reached `main`:** a rejected `race` change leaked into PR #5. The leak is fixed.
- `latency` still depends on wall-clock time and can fail on a heavily loaded machine.
- SonarQube Cloud **free plan**: automatic analysis off; analysis is scanner-driven; Sonar way gate.
- The sample service is intentionally small; the flaky tests are planted and calibrated.
- Tirion runs on the free Google tier, so the loop backs off and retries through rate limits.

## License

MIT, see [LICENSE](LICENSE).
