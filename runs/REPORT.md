# Flaky Hunter: morning report

Good morning. Here is what happened while you were away (23:04 to 07:05, 8h).

- 4 flaky tests fixed and merged: a new customer can redeem WELCOME (#28), a price arrives within the page budget (#29), channels are notified in order (#30), the raffle draws different winners (#31).
- 2 SonarQube issues in the crew's own code fixed and merged: javascript:S8786 in agents/lib/mutation.mjs (#32), javascript:S7773 in agents/lib/run-facts.mjs (#33).
- 3 bad fixes refused before merging:
  - a cached price is still there after another lookup: fix no longer catches: fetchPrice:slow.
  - a cached price is still there after another lookup: fix no longer catches: fetchPrice:slow.
  - javascript:S8786 in agents/lib/mutation.mjs: unrelated change: agents/lib/__tests__/mutation.test.mjs. A later try was merged.
- SonarQube quality gate: passed on all 6 merged PRs.
- Test suite checked 205 times.
- Needs you: 2 tests still flaky: a cached price is still there after another lookup, stock is reserved while the warehouse is shaky.
- Not finished: the fix for "stock is reserved while the warehouse is shaky": the connection to the AI model dropped.
- Corrected later: the first version of this report, mailed at 07:05, counted that dropped connection as a bad fix refused. It said 4, and the right number is 3. The page was drawn again from the same logs.

## Details

Window: 2026-12-22T17:34:41.982Z → 2026-12-23T01:35:29.207Z (8h)
Suite cycles: 205 (145 with failures). Restarts: 0. Longest gap between cycles: 8.8min.

## Flakes handled in this run
- a new customer can redeem WELCOME: MERGED in PR #28 (reruns 20/20, gate OK, Tirion session sess_4414ea9bcfbedfc2)
- a price arrives within the page budget: MERGED in PR #29 (reruns 20/20, gate OK, Tirion session sess_6bb7a74020e4480c)
- channels are notified in order: MERGED in PR #30 (reruns 20/20, gate OK, Tirion session sess_414d0749498e67ae)
- the raffle draws different winners: MERGED in PR #31 (reruns 20/20, gate OK, Tirion session sess_34fcb43b01cc9f45)
- javascript:S8786 in agents/lib/mutation.mjs: MERGED in PR #32 (reruns 5/5, gate OK, Tirion session sess_48dbf852325ceed3)
- javascript:S7773 in agents/lib/run-facts.mjs: MERGED in PR #33 (reruns 5/5, gate OK, Tirion session sess_69960213803db01b)
- a cached price is still there after another lookup: REFUSED at verify (attempt 1): verify failed: fix no longer catches: fetchPrice:slow
- a cached price is still there after another lookup: REFUSED at verify (attempt 2): verify failed: fix no longer catches: fetchPrice:slow
- javascript:S8786 in agents/lib/mutation.mjs: REFUSED at verify (attempt 1): verify failed: unrelated change: agents/lib/__tests__/mutation.test.mjs
- stock is reserved while the warehouse is shaky: NOT FINISHED: Model provider google:gemini-3.5-flash-lite stream ended before a finish_reason or [DONE] (chat.completions): the answer is incomplete.

## Before this run
Earlier merges: 16, earlier refusals: 7. These are not results of this run.

## Still flaky
- a cached price is still there after another lookup (/Users/bharath/flaky-hunter/tests/cache.test.mjs) — 6 pass / 6 fail
- stock is reserved while the warehouse is shaky (/Users/bharath/flaky-hunter/tests/stock.test.mjs) — 8 pass / 4 fail

## Reliability
- Ledger entries: 10. Workflow/process errors: 1. Main gate: OK.
- Fixes paused by the model's usage limit: 0. Second tries: 2.

## Cost
- SonarQube Cloud: free plan ($0). Tirion: free Google tier. Omega orchestration: local.

## Evidence index
- runs/dashboard.html — the same night as a page, drawn by the Reporter agent workflow
- runs/cycles.jsonl — timestamped suite cycles
- runs/pipeline.jsonl — detect/fix/verify/gate/merge events
- runs/tirion/ — Tirion JSONL streams + session exports (redacted)
- runs/gate/ — SonarQube gate + issues JSON per PR; runs/gate-main.json
- runs/proofs/ — Omega proof receipts; runs/ledger.json — promotion ledger; runs/merges.jsonl, runs/refusals.jsonl
- runs/crash-test.md — pull-the-plug proof
