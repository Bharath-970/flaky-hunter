# Flaky Hunter: morning report

Good morning. Here is what happened while you were away (11:22 to 11:22, 0h).

- 1 flaky test fixed and merged: generated order ids are unique (#23).
- SonarQube quality gate: passed on the merged PR.
- Test suite checked 2 times.
- Needs you: nothing.

## Details

Window: 2026-12-21T05:52:17.061Z → 2026-12-21T05:52:33.664Z (0h)
Suite cycles: 2 (1 with failures). Restarts: 0. Longest gap between cycles: 0.2min.

## Flakes handled in this run
- generated order ids are unique: MERGED in PR #23 (reruns 20/20, gate OK, Tirion session sess_eb3fc54600abdc29)

## Before this run
Earlier merges: 15, earlier refusals: 7. These are not results of this run.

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
