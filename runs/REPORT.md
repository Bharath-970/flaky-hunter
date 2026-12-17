# Flaky Hunter — overnight report

Window: 2026-12-17T03:07:24.498Z → 2026-12-17T06:08:13.417Z
Suite cycles logged: 7; tests observed per full run.
Flakes detected (unique): 0; merged fixes: 4; blocked/refused: 3.

## Merged (Tirion fix → Sonar gate OK → squash merge)
- generated order ids are unique — PR #3, gate OK, Tirion session sess_1e8eac3b1f89724d, reruns 20/20 @ 2026-12-17T05:05:40.449Z
- search answers within the latency budget — PR #4, gate OK, Tirion session sess_19057e08bbd532b3, reruns 20/20 @ 2026-12-17T05:25:17.268Z
- remote client uploads on the first attempt — PR #5, gate OK, Tirion session sess_9d0848c3a422e3be, reruns 20/20 @ 2026-12-17T05:38:50.835Z
- a new session starts empty — PR #6, gate OK, Tirion session sess_85eac498167aeafd, reruns 20/20 @ 2026-12-17T06:22:57.964Z

## Refusals / blocked (fail-closed — NOT merged)
- generated order ids are unique @ 2026-12-17T04:15:38.672Z: verify failed: non-test change: uns/cycles.jsonl,uns/overnight.log,ests/ids.test.mjs
- generated order ids are unique PR #2 @ 2026-12-17T04:34:10.507Z: gate refused: OK
- payment queue keeps submission order @ 2026-12-17T05:37:17.726Z: verify failed: reruns not green

## Reliability / what broke (honest)
- Provider retries/timeouts/errors logged: 10. Free-tier Gemini throttling caused long Tirion runs; backoff + journal resume used.
- Ledger entries: 7 (hash-chained); merged=4, blocked=3.
- Crash resume: journal /Users/bharath/flaky-hunter/runs/state/journal.jsonl + checkpoints under runs/state/; completed Tirion/verify steps are not re-run after restart.

## Evidence index
- runs/cycles.jsonl — timestamped suite cycles
- runs/pipeline.jsonl — detect/fix/verify/gate/merge events
- runs/tirion/ — Tirion JSONL streams + session exports (redacted)
- runs/gate/ — SonarQube gate + issues JSON per PR
- runs/proofs/ — Omega proof receipts; runs/ledger.json — promotion ledger; runs/merges.jsonl, runs/refusals.jsonl
