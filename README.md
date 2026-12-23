# Flaky Hunter

Overnight agent crew that hunts flaky tests, hands every fix to [Tirion](https://www.sonarsource.com/),
and merges only when the [SonarQube](https://www.sonarsource.com/products/sonarqube/) quality gate says OK.

Built for the **Night Shift** hackathon (WeMakeDevs × Sonar × Future AGI).

**[Watch the night as moving ASCII art](https://bharath-970.github.io/flaky-hunter/)** · [Demo video, 2:42](https://youtu.be/OVIA-Iau_nY)

```
     .            *         _..._         .                *
  *         .              .::'  `.             .
        .           +      :::    :    .              +      .
                           `::.  .'
     _=_                    `''''                 .-.
    (o_o)      "psst. this test is fine.         (-_-)
    /|#|--(_)            trust me."              /|~|\
     | |                                          | |
================================================================
   the crew                                  the Saboteur
```

A flaky test is easy to "fix" by making it lie: it turns green and stops noticing when the code breaks. This crew
reruns your suite, has Tirion fix the flaky tests, and refuses the fixes that lie. When there is nothing to fix, one of its
own agents tries to sneak a lie past the others.

**Last night, 8 hours with nobody at the keyboard:** 4 flaky tests and 2 SonarQube issues in its own code fixed and merged,
3 bad fixes refused. The Saboteur attacked 40 times. **37 of its 40 tests passed 20 of 20 reruns**, so rerunning alone would
have trusted them. The crew caught 35, 3 turned out harmless, and 2 got through.

## The two-minute tour

| Scored on | What to look at |
|---|---|
| Tirion + SonarQube | Tirion writes every fix. Nothing merges until SonarQube has analysed that exact commit and passed it. If SonarQube objects, an agent reads the findings and Tirion repairs the fix (`agents/sonar-crew.mjs`). |
| Omega | Four agents (Diagnoser, Sonar triager, Saboteur, Reporter) in four Omega workflows, with a journal, checkpoints and a proof receipt per merge (`runs/proofs/`). |
| Working together | With no flaky test left, the crew takes open SonarQube issues from **its own code** and has Tirion fix them. |
| Would a team leave it on? | It refuses fixes that only look right: it breaks the code on purpose, and the fixed test must still notice. [A refused fix](runs/rejected/race-mxvhef1h.patch). |
| Pull the plug | `npm run demo`: kills the real crew mid-job and restarts it. Under two minutes, no accounts. The real crew, killed on camera: [video at 1:00](https://youtu.be/OVIA-Iau_nY?t=60). |
| Can you trust it? | One of our own agents, the Saboteur, spends the quiet hours writing tests that lie. The crew has to catch them (`agents/saboteur.mjs`, log in `runs/sabotage.jsonl`). |
| Morning report | **[Watch the night as moving ASCII art](https://bharath-970.github.io/flaky-hunter/)**. The crew draws that page, an ASCII email (`runs/morning-email.txt`) and `runs/dashboard.html` at the end of each run, from the same logs. |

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
   If the connection to the model drops, the crew goes on from the last finished step.
   If SonarQube objects to a fix, the **Sonar triager** agent turns its findings into instructions and Tirion gets
   one repair round. If the repair fails our checks, the first version stands or falls by its own gate.
5. **Sonar patrol** — when no test is flaky, the crew takes an open SonarQube issue from its own code. The fix may
   touch only that file, may not silence the rule, must pass the full suite 5 times, and the issue must be gone.
6. **Saboteur** — when there is nothing to fix, an Omega agent attacks the crew. It rewrites one of our tests so that
   it always passes but no longer notices broken code, and it learns from the lies that were caught. Each attack runs
   only in throwaway copies. The crew reruns it 20 times and then breaks the code on purpose. A second set of bugs,
   which the gatekeeper does not know, tells whether a lie got through, and the report says so. In trials the second
   attack did get through (a coupon test with `|| true`), so the gatekeeper got two more kinds of bugs
   (`runs/build/sabotage-trials.jsonl`). In the night of Dec 22 two raffle tests got through, and it got another.
7. **Reporter** — an Omega agent writes the opening note of the morning report. A note with a number that is not in the
   logs is not printed (`agents/lib/note-check.mjs`). The crew then draws the [animated page](https://bharath-970.github.io/flaky-hunter/),
   the dashboard and an ASCII email from the logs. The email goes only to the owner, and only if they set up a mail
   account (see `.env.example`).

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
tests/          planted flaky tests (listed in planted.json) + stable controls
agents/         Omega pipeline, overnight loop, Sonar/Tirion/Git tooling
tirion/         Tirion skill + automation definitions
scripts/        crash drill and demo, start script for the night
runs/           timestamped evidence: cycles, Tirion streams, gates, ledger, receipts, report
index.html      sends GitHub Pages visitors to runs/morning.html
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
| Attacks by the Saboteur | `runs/sabotage.jsonl` (each run adds to it), `runs/build/sabotage-trials.jsonl` (trials before the first run) |
| Morning report, latest run | [animated page](https://bharath-970.github.io/flaky-hunter/), `runs/dashboard.html`, `runs/morning-email.txt`, `runs/REPORT.md` |
| Morning report, Dec 20 | `runs/REPORT-2026-12-20.md` (the 6.2h run) |
| Crash test | `runs/crash-test.md`, `npm run crash-drill` |
| How Tirion built it | `runs/build/requests/*.md`, `runs/build/events/*.jsonl` |

### Results

**Dec 22 to 23: 8 hours unattended, 23:04 to 07:05** (`runs/REPORT.md`, log in `runs/console-20261222T173439Z.log`). Six
planted flaky tests were on `main` when it started.

- **Fixed:** 4 of the 6 flaky tests (PRs #28 to #31), each passing 20 of 20 reruns, the bug check and the Sonar gate. They
  ran about 200 more times each before morning, without a failure. Then 2 open SonarQube issues in the crew's own code (PRs #32 and #33).
- **Refused:** 3 bad fixes. Both tries at the `cache` test stopped noticing a slow price lookup. One Sonar fix changed a file
  that had nothing to do with it, and its second try was merged.
- **Attacked by its own agent 40 times:** 35 lies caught, 3 harmless, 2 got through. Both were raffle tests that no longer noticed
  a winner drawn twice. In the morning we added that bug to the gatekeeper, and it now catches both
  (`agents/lib/__tests__/mutation.test.mjs`).
- **Not fixed:** `cache`, and `stock`, where the connection to the model dropped and the crew gave up. It now goes on from the
  last finished step instead, and the crash drill tests that. The crew fixed `cache` on Dec 23, on camera (PR #35), so only
  `stock` is still flaky.
- **The report was wrong once.** The version mailed at 07:05 counted that dropped connection as a fourth refused fix. We
  corrected the counting and had the crew draw the report again from the same logs (`npm run redraw`). It says so itself, and
  [the first version](https://github.com/Bharath-970/flaky-hunter/blob/47fb3e0/runs/REPORT.md) is still in the history.
- **Cost:** $0.25 at list price for Tirion's fixes, $0 on the free tier.

**Dec 20: 6.2 hours unattended, 6 flaky tests fixed** (`runs/REPORT-2026-12-20.md`). The six planted flaky tests were on
`main` when it started. The crew found them, and Tirion fixed them in PRs #14 to #19. Each fix passed 20 of 20
reruns, caught every deliberate bug the original test caught, and passed the Sonar gate.

- **It refused a bad fix.** Tirion's first `race` fix sorted the results before checking their order. The test would
  have passed, and a real ordering bug would have been hidden. The gatekeeper refused it and said why, and
  Tirion's second try was merged.
- **When it worked:** all six merges came in the first 90 minutes. The rest of the 179 suite runs were monitoring.
- **The fixes held.** The six fixed tests ran more than 990 more times before that run ended, without a failure.
- **It also found one nobody planted.** At 13:31 one of the crew's own tests timed out while the Mac was busy, and the
  crew flagged it as flaky. It had used its six fixes for the run, so it could not repair it. Tirion fixed it
  afterwards in PR #20, from a spec Claude Code wrote.

Earlier runs: 8 fix PRs in short sessions on Dec 17, before the bug check existed; four of those fixes were weak, so
the original tests were put back on Dec 19, followed by one supervised fix (PR #13). A 6.2h run on Dec 18 found nothing to fix (`runs/REPORT-2026-12-18.md`).

## Pull the plug

The crew saves its progress so it can resume after an interruption. The crash drill kills it at 29 different moments: while
fixing a flaky test, while repairing a fix SonarQube sent back, while fixing a SonarQube issue, and after the connection to
the model dropped.

```sh
npm run demo                    # one kill and restart, told step by step
npm run crash-drill             # every kill point: 29 of them, takes a while
npm run crash-drill committed   # one point
```

The drill needs no accounts: the crew, git and Vitest are real, and Tirion, GitHub, Sonar, the model and the mail server are
local fakes. Before Dec 20 the crew recovered from 4 of the first 13 points; now it recovers from all 29. To try it on the
real crew:

```sh
node agents/overnight.mjs --once --no-report &   # wait for "setting up fix branch"
kill -9 <pid>                                    # pull the plug
node agents/overnight.mjs --once --no-report     # "resuming at <stage> stage; skipping finished steps"
```

On Dec 20 we did this to the real crew (`runs/crash-test.md`): killed right after Tirion finished, it came back at step 4
of 6, kept the same Tirion session and merged PR #21. On Dec 23 we did it again on camera: killed during the `cache` job, it
went on at the Tirion step and merged PR #35 ([video at 1:00](https://youtu.be/OVIA-Iau_nY?t=60)). The crew does not restart
itself; something has to start it again.

## Reproduce

```sh
npm install
npx vitest run                 # one planted test is still flaky, so it can fail; see Results
export SONAR_TOKEN=... GOOGLE_API_KEY=...   # see .env.example; also needs gh and Tirion signed in
node agents/overnight.mjs      # runs for 8 hours; on a Mac, start it with caffeinate -dimsu
```

## Limits

- **One refused edit reached `main` on Dec 17:** a rejected `race` change leaked into PR #5. The leak is fixed.
- SonarQube Cloud **free plan**, Sonar way gate. Scans run in GitHub Actions, and the crew also scans each fix itself.
- The sample service is intentionally small, and the flaky tests are planted (`tests/planted.json`). We looked for real
  ones: on Dec 22 the crew's own 105 tests ran 24 times in random order, half of them on an overloaded Mac, and none failed.
- The Saboteur uses the same small model as the crew. A stronger attacker might find lies that ours does not.
- Some of its attacks still notice every bug we have. We count those apart, because we cannot tell whether they lie.
- Tirion runs on the free Google tier, so the loop backs off and retries through rate limits.

## Tools used to build this

- **Tirion:** the foundation (config, logging, flake detection), the crash-recovery modules, the morning summary, the
  Sonar feedback and Sonar job rules, the Sonar triager's workflow, the dashboard's facts, the note check, the
  Saboteur's rules, the CI workflow, most of the report, rate-limit and gatekeeper code, and every flaky-test fix.
  Requests and streams are in `runs/build`, including the tries that failed.
- **CommandCode:** the first version of the orchestration: the crew, the main loop, and the Sonar and GitHub clients.
- **Claude Code:** the bug check, the retry logic, the already-flaky check, the final crash-resume wiring, the crash
  drill and demo, the wiring of the Sonar loop, the dashboard page and the Reporter's workflow, the
  Saboteur's workflow, its safety rule and second set of bugs, the morning email and the animated page, the planted
  tests, specs and reviews for Tirion's later builds, and docs.

## License

MIT, see [LICENSE](LICENSE).
