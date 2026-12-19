# Flaky Hunter: run report

Two separate pieces of evidence. The fixes and the 6-hour run happened on different days.

| | When (UTC) | What happened |
|---|---|---|
| **Fix sessions** | 2026-12-17, 04:14 → 07:27 | Several separate short runs. 8 fix PRs merged (#3 to #10), 4 refusals. |
| **6.2h unattended run** | 2026-12-18, 07:49:32 → 14:03:08 | 185 suite cycles, all green. **No flakes found, no fixes made, no merges.** |

`main` quality gate: **OK** (83.1% new coverage).

## Fix sessions (Dec 17)

Each PR: Tirion fix → target test rerun 20/20 → SonarQube PR gate OK → squash merge.

| Flake | PRs | What the fix did | Still catches what the original test caught? |
|---|---|---|---|
| a new session starts empty (`session`) | #6 | Resets shared state in `beforeEach` | Yes, 3/3 breakages |
| generated order ids are unique (`ids`) | #3, #7 | Replaced `randomInt` with fixed ids | **No**, 0/2. It no longer calls the code under test |
| search answers within the latency budget (`latency`) | #4, #8 | Budget 8ms → 25ms → 50ms | **No**, 1/2. Misses a slowdown |
| remote client uploads on the first attempt (`retry`) | #5, #9 | Mocks randomness, then retries until success | Yes, 2/2, but the retry loop can hang |
| remote search finishes inside the deadline (`timeout`) | #10 | Deadline 6ms → 100ms | **No**, 4/5. Misses a slowdown |
| payment queue keeps submission order (`race`) | in #5 | Sorts results before checking their order | **No**, 2/3. Misses a wrong order |

The last column comes from the bug check added to the gatekeeper on Dec 19, after these merges. It breaks
`src/` on purpose and requires the fixed test to catch everything the original caught. A 20/20 rerun and
a green gate prove a test is stable, not that it still tests anything. The gatekeeper would now reject
the four weak fixes.

PRs #7, #8 and #9 re-fixed flakes that were already fixed, because the detection window still held
older cycles. The window is now scoped to the start of the run.

## Refusals (4)

| Flake | Real cause |
|---|---|
| `ids` | Our bug: the diff parser mangled `git status` paths. The fix had passed 20/20. |
| `ids`, PR #2 | Our bug: the merge check read a field that no longer existed. The Sonar gate was OK. |
| `race` (first) | Our bug: after a crash, resume skipped verification, so the **20× rerun never ran**. The logged reason, "reruns not green", is misleading. |
| `race` (second) | **Policy worked:** Tirion edited `src/`, which is not allowed. |

**A refused fix reached `main`.** The first `race` edit was left in the working tree and was committed
with the next flake's PR (#5). Rejected edits are now discarded before any branch switch.

## Reliability and cost

- Crash test: `kill -9` after the Tirion step, restart, same Tirion session, PR #6 merged
  (`runs/crash-test.md`).
- Ledger: 12 hash-chained entries, chain verifies.
- Proof receipts validate for PRs #3 to #10. The receipt for PR #2 fails, as expected for a refused PR.
- PR #9 is in the ledger and on GitHub but missing from `runs/merges.jsonl`: the log has no entry after
  its gate scan, so that run stopped before writing the record.
- Cost: SonarQube Cloud free plan, Tirion on the free Google tier, Omega local.

## Evidence index

- `runs/cycles.jsonl`: every suite cycle. The 6.2h run is the last 185 rows.
- `runs/console-20261218T074932Z.log`: console log of the 6.2h run
- `runs/pipeline.jsonl`: detect, fix, verify, gate and merge events
- `runs/tirion/`: Tirion JSONL streams and redacted session exports
- `runs/gate/`, `runs/gate-main.json`: SonarQube gate and issues
- `runs/proofs/`, `runs/ledger.json`: Omega proof receipts and promotion ledger
- `runs/merges.jsonl`, `runs/refusals.jsonl`, `runs/crash-test.md`
- `runs/report.json`: raw generated output. It lists all merges to date next to the Dec 18 window, so
  read its `merges` by timestamp.

This file was written by hand from the evidence above.
