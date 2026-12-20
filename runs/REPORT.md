# Flaky Hunter: morning report

Window: 2026-12-20T06:06:05.473Z → 2026-12-20T12:20:32.619Z (6.2h)
Suite cycles: 179 (21 with failures). Restarts: 0. Longest gap between cycles: 3.6min.

## Flakes handled in this run
- generated order ids are unique: MERGED in PR #14 (reruns 20/20, gate OK, Tirion session sess_96dd9909ad56f57e)
- remote client uploads on the first attempt: MERGED in PR #15 (reruns 20/20, gate OK, Tirion session sess_6e9c5835c5f8905d)
- a new session starts empty: MERGED in PR #16 (reruns 20/20, gate OK, Tirion session sess_eb60dfac255a91d7)
- remote search finishes inside the deadline: MERGED in PR #17 (reruns 20/20, gate OK, Tirion session sess_cbddf3b9bab337fd)
- payment queue keeps submission order: MERGED in PR #18 (reruns 20/20, gate OK, Tirion session sess_bfb1af453498297f)
- search answers within the latency budget: MERGED in PR #19 (reruns 20/20, gate OK, Tirion session sess_b729c8b75e7aaf79)
- payment queue keeps submission order: REFUSED at verify (attempt 1): verify failed: fix no longer catches: processPayments:reverse

## Before this run
Earlier merges: 8, earlier refusals: 6. These are not results of this run.

## Reliability
- Ledger entries: 7. Workflow/process errors: 0. Main gate: OK.
- Fixes paused by the model's usage limit: 0. Second tries: 1.

## Cost
- SonarQube Cloud: free plan ($0). Tirion: free Google tier. Omega orchestration: local.

## Evidence index
- runs/cycles.jsonl — timestamped suite cycles
- runs/pipeline.jsonl — detect/fix/verify/gate/merge events
- runs/tirion/ — Tirion JSONL streams + session exports (redacted)
- runs/gate/ — SonarQube gate + issues JSON per PR; runs/gate-main.json
- runs/proofs/ — Omega proof receipts; runs/ledger.json — promotion ledger; runs/merges.jsonl, runs/refusals.jsonl
- runs/crash-test.md — pull-the-plug proof
