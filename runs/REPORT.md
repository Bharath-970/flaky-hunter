# Flaky Hunter — morning report

**Window:** 2026-12-18T07:49:32Z → 2026-12-18T14:03:08Z (**6.2h, unattended**)
**Suite cycles logged:** 185 (Vitest, shuffled file/test order) · **main quality gate: OK** (83.1% new coverage)

## Flakes found → what happened (6)

| Flake | File | Outcome |
|---|---|---|
| generated order ids are unique | `tests/ids.test.mjs` | **MERGED** PR #3 — Tirion `sess_1e8eac3b…`, 20/20, gate OK |
| search answers within the latency budget | `tests/latency.test.mjs` | **MERGED** PR #4 — 20/20, gate OK |
| remote client uploads on the first attempt | `tests/retry.test.mjs` | **MERGED** PR #5 — 20/20, gate OK |
| a new session starts empty | `tests/session.test.mjs` | **MERGED** PR #6 — 20/20, gate OK |
| remote search finishes inside the deadline | `tests/timeout.test.mjs` | **MERGED** PR #10 — Tirion `sess_4ee02167…`, 20/20, gate OK |
| payment queue keeps submission order | `tests/race.test.mjs` | fix carried in PR #5; earlier attempts **blocked** by the gate (see below) |

## How a fix merges (both tools, end to end)

Omega detector → Omega diagnoser → **Tirion headless fix** (`--format jsonl` + exported session)
→ gatekeeper: independent **20× rerun** + diff policy + **SonarQube PR scan and gate poll via API**
→ Omega **proof receipt** + **hash-chained promotion ledger** → **squash merge only on gate OK**.

## Fail-closed refusals (NOT merged) — the gate doing its job

- `ids` — verify failed: the diff parser mangled `git status --porcelain` paths (bug, fixed).
- `ids` PR #2 — merge refused: the predicate still read a removed suite field (bug, fixed).
- `race` — verify failed: Tirion's fix didn't survive 20× reruns; a later attempt edited `src/` (out of policy).

## Honest notes (what broke mid-build, and the fix)

- The detection window initially kept pre-fix cycles, so already-fixed flakes were re-fixed
  (redundant PR #7/#8). The window is now scoped to the run's own start.
- Cross-process resume initially no-op'd at the verify step; resume now continues from the persisted
  `tirion_done` state and skips finished steps (see `runs/crash-test.md`).

## Reliability & cost

- Ledger: 12 hash-chained entries (chain verifies); proof receipts in `runs/proofs/` (all validate).
- Crash test: `kill -9` mid-fix → restart skips finished steps, **same** Tirion session, PR #6 merged.
- Cost: SonarQube Cloud free plan ($0) · Tirion free Google tier · Omega local.

## Evidence index

- `runs/cycles.jsonl` — 185 timestamped suite cycles (6.2h)
- `runs/pipeline.jsonl` — detect → fix → verify → gate → merge events
- `runs/tirion/` — Tirion JSONL streams + redacted session exports per fix
- `runs/gate/` — SonarQube gate/issues per PR; `runs/gate-main.json` — main gate OK
- `runs/proofs/` — Omega proof receipts · `runs/ledger.json` — hash-chained ledger
- `runs/merges.jsonl`, `runs/refusals.jsonl` · `runs/crash-test.md` — pull-the-plug proof
