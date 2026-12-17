# Flaky Hunter — overnight report

Window: 2026-12-17T03:07:24.498Z → 2026-12-17T05:04:26.458Z
Suite cycles logged: 3; tests observed per full run.
Flakes detected (unique): 0; merged fixes: 1; blocked/refused: 2.

## Merged (Tirion fix → Sonar gate OK → squash merge)
- generated order ids are unique — PR #3, gate OK, Tirion session sess_1e8eac3b1f89724d, reruns 20/20 @ 2026-12-17T05:05:40.449Z

## Refusals / blocked (fail-closed — NOT merged)
- generated order ids are unique @ 2026-12-17T04:15:38.672Z: verify failed: non-test change: uns/cycles.jsonl,uns/overnight.log,ests/ids.test.mjs
- generated order ids are unique PR #2 @ 2026-12-17T04:34:10.507Z: gate refused: OK

## Reliability / what broke (honest)
- Provider retries/timeouts/errors logged: 4. Free-tier Gemini throttling caused long Tirion runs; backoff + journal resume used.
- Ledger entries: 3 (hash-chained); merged=1, blocked=2.
- Crash resume: journal /Users/bharath/flaky-hunter/runs/state/journal.jsonl + checkpoints under runs/state/; completed Tirion/verify steps are not re-run after restart.

## Evidence index
- runs/cycles.jsonl — timestamped suite cycles
- runs/pipeline.jsonl — detect/fix/verify/gate/merge events
- runs/tirion/ — Tirion JSONL streams + session exports (redacted)
- runs/gate/ — SonarQube gate + issues JSON per PR
- runs/proofs/ — Omega proof receipts; runs/ledger.json — promotion ledger; runs/merges.jsonl, runs/refusals.jsonl
