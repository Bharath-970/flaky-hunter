# Flaky Hunter

Overnight agent crew that hunts flaky tests, hands every fix to [Tirion](https://www.sonarsource.com/),
and merges only when the [SonarQube](https://www.sonarsource.com/products/sonarqube/) quality gate says OK.

Built for the **Night Shift** hackathon (WeMakeDevs × Sonar × Future AGI).

[Watch the demo video](https://youtu.be/HfR3CAhMb6E)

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
   It opens with a short summary: what was fixed, what was refused, when it crashed and where it picked up.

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
| Morning report | `runs/REPORT-2026-12-20.md` (the 6.2h run), `runs/REPORT.md` (the latest run) |
| Crash test | `runs/crash-test.md`, `npm run crash-drill` |
| How Tirion built it | `runs/build/requests/*.md`, `runs/build/events/*.jsonl` |

### Results

**Dec 20: 6.2 hours unattended, 6 flaky tests fixed** (`runs/REPORT-2026-12-20.md`). The six planted flaky tests were on
`main` when it started. The crew found them, and Tirion fixed them in PRs #14 to #19. Each fix passed 20 of 20
reruns, caught every deliberate bug the original test caught, and passed the Sonar gate.

- **It refused a bad fix.** Tirion's first `race` fix sorted the results before checking their order. The test would
  have passed, and a real ordering bug would have been hidden. The gatekeeper refused it and said why, and
  Tirion's second try was merged.
- **When it worked:** all six merges came in the first 90 minutes. The rest of the 179 suite runs were monitoring.
- **It also found one nobody planted.** At 13:31 one of the crew's own tests timed out while the Mac was busy, and the
  crew flagged it as flaky. It had used its six fixes for the run, so it could not repair it. Tirion fixed it
  afterwards in PR #20, from a spec Claude Code wrote.

Earlier runs: 8 fix PRs in short sessions on Dec 17, before the bug check existed; four of those fixes were weak, so
the original tests were put back on Dec 19, followed by one supervised fix (PR #13). A 6.2h run on Dec 18 found nothing to fix (`runs/REPORT-2026-12-18.md`).

## Morning dashboard

A read-only dashboard presents the saved December 20 run, its six PRs, the rejected fix,
and separate crash-recovery evidence. It was generated **after** the shift from the preserved
JSONL logs; it is not a new run or a live status display.

To regenerate it, run `node scripts/generate-morning-dashboard.mjs` and open `docs/index.html`
in a browser. The generator checks the saved run counts before rendering and leaves the original
logs and agent-generated report untouched.

## Pull the plug

The crew saves its progress so it can resume after an interruption. The crash drill tests recovery at 13 specific points.

```sh
npm run crash-drill             # kills the crew at 13 points, restarts it, checks the result
npm run crash-drill committed   # one point
```

The drill needs no accounts: the crew, git and Vitest are real, and Tirion, GitHub, Sonar and the model are local
fakes. Before Dec 20 the crew recovered from 4 of the 13 points; now it recovers from all of them. To try it on the
real crew:

```sh
node agents/overnight.mjs --once &   # wait for "setting up fix branch"
kill -9 <pid>                        # pull the plug
node agents/overnight.mjs --once     # "resuming at <stage> stage; skipping finished steps"
```

On Dec 20 we did this to the real crew (`runs/crash-test.md`): killed right after Tirion finished, it came back at step 4
of 6, kept the same Tirion session and merged PR #21. The crew does not restart itself; something has to start it again.

## Reproduce

```sh
npm install
npx vitest run                 # green; commit 8262271 has the original flaky tests
export SONAR_TOKEN=... GOOGLE_API_KEY=...   # see .env.example; also needs gh and Tirion signed in
node agents/overnight.mjs      # ≥6h monitor loop (use caffeinate -dimsu overnight)
```

## Limits

- **One refused edit reached `main` on Dec 17:** a rejected `race` change leaked into PR #5. The leak is fixed.
- SonarQube Cloud **free plan**, Sonar way gate. Scans run in GitHub Actions, and the crew also scans each fix itself.
- The sample service is intentionally small; the flaky tests are planted and calibrated.
- Tirion runs on the free Google tier, so the loop backs off and retries through rate limits.

## Tools used to build this

- **Tirion:** the foundation (config, logging, flake detection), the crash-recovery modules, the morning summary, the
  CI workflow, most of the report, rate-limit and gatekeeper code, and every flaky-test fix. Requests and streams are
  in `runs/build`, including the tries that failed.
- **CommandCode:** the first version of the orchestration: the crew, the main loop, and the Sonar and GitHub clients.
- **Codex:** the post-run morning dashboard and its generator, added after submission.
- **Claude Code:** the bug check, the retry logic, the already-flaky check, the final crash-resume wiring, the crash
  drill, specs and reviews for Tirion's later builds, and docs.

## License

MIT, see [LICENSE](LICENSE).
