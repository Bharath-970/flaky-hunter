# Flaky Hunter: morning report

Window: 2026-12-19T13:41:18.020Z → 2026-12-19T13:41:31.832Z (0h)
Suite cycles: 2 (2 with failures). Restarts: 0. Longest gap between cycles: 0.1min.

## Flakes handled in this run
- search answers within the latency budget: MERGED in PR #13 (reruns 20/20, gate OK, Tirion session sess_b7ea2c26e8b95aed)

## Before this run
Earlier merges: 7, earlier refusals: 6. These are not results of this run.

## Still flaky
- a new session starts empty (/Users/bharath/flaky-hunter/tests/session.test.mjs) — 1 pass / 1 fail
- remote search finishes inside the deadline (/Users/bharath/flaky-hunter/tests/timeout.test.mjs) — 1 pass / 1 fail

## Reliability
- Ledger entries: 1. Workflow/process errors: 0. Main gate: OK.
- Fixes paused by the model's usage limit: 0. Second tries: 0.

## Cost
- SonarQube Cloud: free plan ($0). Tirion: free Google tier. Omega orchestration: local.

## Evidence index
- runs/cycles.jsonl — timestamped suite cycles
- runs/pipeline.jsonl — detect/fix/verify/gate/merge events
- runs/tirion/ — Tirion JSONL streams + session exports (redacted)
- runs/gate/ — SonarQube gate + issues JSON per PR; runs/gate-main.json
- runs/proofs/ — Omega proof receipts; runs/ledger.json — promotion ledger; runs/merges.jsonl, runs/refusals.jsonl
- runs/crash-test.md — pull-the-plug proof
