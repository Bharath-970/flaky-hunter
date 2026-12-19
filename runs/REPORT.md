# Flaky Hunter: morning report

Window: 2026-12-19T12:58:39.395Z → 2026-12-19T12:58:52.253Z (0h)
Suite cycles: 2 (2 with failures). Restarts: 0. Longest gap between cycles: 0.1min.

## Flakes handled in this run
- generated order ids are unique: REFUSED at verify (attempt 1): verify failed: unexpected suite failures: tests/latency.test.mjs, tests/race.test.mjs
- generated order ids are unique: REFUSED at verify (attempt 2): verify failed: unexpected suite failures: tests/latency.test.mjs, tests/race.test.mjs, tests/session.test.mjs

## Before this run
Earlier merges: 7, earlier refusals: 4. These are not results of this run.

## Still flaky
- generated order ids are unique (/Users/bharath/flaky-hunter/tests/ids.test.mjs) — 1 pass / 1 fail
- remote client uploads on the first attempt (/Users/bharath/flaky-hunter/tests/retry.test.mjs) — 1 pass / 1 fail
- remote search finishes inside the deadline (/Users/bharath/flaky-hunter/tests/timeout.test.mjs) — 1 pass / 1 fail

## Reliability
- Ledger entries: 2. Workflow/process errors: 0. Main gate: OK.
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
