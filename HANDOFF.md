# Flaky Hunter — Handoff

> **Working notes from Dec 19, kept as history.** The [README](README.md) is current. Since then the crew got the Sonar
> repair loop and patrol, the Saboteur, a bigger crash drill, and the animated morning report.

**Project:** Flaky Hunter — an Omega agent crew that hunts flaky tests overnight, hands every fix to
Tirion, and merges only when the SonarQube quality gate says OK.
**Hackathon:** Night Shift (WeMakeDevs × Sonar × Future AGI). **Deadline:** Wed Dec 23, 11:59 PM IST.
**Repo:** https://github.com/Bharath-970/flaky-hunter (public, `main`) · **SonarQube:** `Bharath-970_flaky-hunter` (public, gate **OK**).
**Last updated:** 2026-12-19 (IST). Claims checked against the logs; corrections are in §6.

---

## 1. What it does (one line per role)

1. **Detector** — runs the Vitest suite repeatedly (shuffled order), logs every cycle, flags tests that
   both pass and fail. (`agents/lib/vitest.mjs`, `agents/overnight.mjs`)
2. **Diagnoser** — an Omega agent classifies each flake (ordering / timing / randomness / shared state /
   external). (`agents/crew.mjs`)
3. **Fixer** — hands the request to **Tirion headless** (`--format jsonl`, permission recording, repo
   skill); captures the JSONL stream + exported session. (`agents/lib/tirion.mjs`)
4. **Gatekeeper** — independent 20× rerun + diff policy + **SonarQube PR scan + gate poll via API**;
   merge only on gate OK; refusals logged. (`agents/lib/sonar.mjs`, `agents/lib/gitgh.mjs`)
5. **Reporter** — generates `runs/REPORT.md` + `runs/report.json`. The current `REPORT.md` is hand-written.

Orchestration is an **Omega** `AgentWorkflowRunner` with a durable tool journal + checkpoints
(crash-safe resume). Proof receipts (`omega-evidence-proof/v0`) + a hash-chained promotion ledger
record every merge/block.

## 2. How it maps to the scorecard

| Criterion | Where |
|---|---|
| Tirion/Sonar (25) | Headless JSONL streams, `sessions export`, repo skill (`tirion/skill`), automation def, gate/issues API |
| Omega (25) | Journaled workflow + checkpoints, proof receipts, hash-chained ledger, overnight loop, redaction |
| Together (20, BEST) | Omega detects → **Tirion fixes** → Omega reads **Sonar gate/issues via API** → merge only on OK |
| Realism (20) | Real repo/PRs/merges, real Sonar gate, 6.2h timestamped run, cost, crash drill |
| Video (10) | TODO — shot list in `~/.nightshift/VIDEO.md` |
| Morning report (prize) | `runs/REPORT.md` |
| Social post (prize) | copy in `~/.nightshift/SOCIALS.md` |

## 3. File map

### Code (`~/flaky-hunter`)
- `agents/overnight.mjs` — outer ≥6h loop; detect/classify; per-flake branch→fix→verify→PR→gate→
  receipt/ledger→fail-closed merge; crash resume; morning report; `--once`, `--detect-only`.
- `agents/crew.mjs` — Omega app: tools (`read_flake_source`, `prepare_fix_request`, `run_tirion_fix`,
  `verify_fix`), diagnoser agent, journaled workflow, `runVerify`, `checkpointSaver`, `buildCrew`.
- `agents/lib/env.mjs` — config/creds (`config.paths`, `config.sonar`, `googleApiKey`).
- `agents/lib/logger.mjs` — JSON logger + fs/json helpers.
- `agents/lib/vitest.mjs` — `runSuite`, `classifyCycles`, `rerunFileTimes`, `runFullSuiteTimes`.
- `agents/lib/proc.mjs` — `runCommand`.
- `agents/lib/sonar.mjs` — `runPrScan`, `pollGate`, `searchIssues`, `gateDecision`, `formatIssues`.
- `agents/lib/gitgh.mjs` — `checkoutMainAndPull`, `checkoutNewBranch`, `addPaths`, `commitMessage`,
  `pushBranch`, `createPr`, `mergeSquashDelete`.
- `agents/lib/tirion.mjs` — `runTirionFix`, `exportTirionSession` (stream parsing + secret redaction).
- `agents/lib/mutation.mjs` — `checkStillCatchesBugs`: breaks `src/` in a sandbox, compares original and fixed test.
- `agents/lib/report.mjs` — `buildReport` (this run only), `verifyFailureReason`, `initialOrResumedState`.
- `agents/lib/attempts.mjs` — second try after a rejection; sets rejected edits aside in `runs/rejected/`.
- `agents/lib/tirion.mjs` waits out per-minute model limits and resumes; a daily limit pauses fixing (`fix_deferred`).
- `agents/lib/proof.mjs` — `createMergeReceipt`, `openLedger`, `recordDecision`, `listLedger`.
- `agents/lib/__tests__/*.test.mjs` — unit tests (`npx vitest run`).
- `src/payments.mjs`, `tests/payments-smoke.test.mjs` — system under test + coverage.
- `tests/{race,latency,session,ids,retry,timeout,stable}.test.mjs` — 6 planted flakes + controls.
- `sonar-project.properties` — Sonar config (tests vs sources, lcov, coverage-only exclusions).
- `tirion/skill/SKILL.md`, `tirion/automations/flaky-fix.toml` — Tirion skill + automation definition.
- `scripts/run-overnight.sh`, `scripts/com.flakyhunter.overnight.plist` — launchd launcher (see §5).
- `vitest.config.mjs`, `package.json`, `README.md`, `HANDOFF.md`.

### Evidence (`~/flaky-hunter/runs/`)
- `cycles.jsonl` — 185 timestamped cycles of the ≥6h run (plus earlier cycles).
- `console-*.log` — run console (latest: `console-20261218T074932Z.log`).
- `pipeline.jsonl` — detect/fix/verify/gate/merge events.
- `state.json` + `state/*.json` + `state/*.checkpoint.json` — run + per-flake state, checkpoints.
- `state/journal.jsonl` — Omega durable tool journal.
- `tirion/*-events.jsonl`, `tirion/*-session.json` — Tirion streams + session exports (redacted).
- `gate/*.json`, `gate-main.json` — Sonar gate/issues per PR + main.
- `proofs/pr-*.json` — Omega proof receipts (validate: `omega proof validate <f> --require-passed`).
- `ledger.json` — hash-chained promotion ledger (12 entries; `verifyPromotionChain` ok).
- `merges.jsonl`, `refusals.jsonl` — merge + refusal records.
- `REPORT.md`, `report.json` — morning report.
- `crash-test.md` — pull-the-plug proof.
- `checkpoints.jsonl` — checkpoint history.

### Outside the repo (secrets/config — never commit)
- `~/.nightshift/creds.env` — `SONAR_TOKEN`, `SONAR_ORG=bharath-970`, `SONAR_HOST`, `SONAR_TEST_PROJECT` (chmod 600).
- `~/.omega/connect.json` — Google API key (Omega + Tirion auth).
- `~/.tirion/user/skills/flaky-hunter/SKILL.md` — installed Tirion skill.
- `~/Library/LaunchAgents/com.flakyhunter.overnight.plist` — launchd agent (copy in `scripts/`).
- `~/.nightshift/` — planning archive: `PLAN.md`, `VIDEO.md`, `SOCIALS.md`, `SUBMISSION-CHECKLIST.md`,
  `README-draft.md`, `prompts/`, `drafts/`, `derisk/` (validated notes + smoke scripts).

## 4. Key commands

```sh
# Run the overnight loop (manual; for ≥6h use the launchd agent)
cd ~/flaky-hunter
node agents/overnight.mjs            # full window (config.tirion.runWindowHours)
node agents/overnight.mjs --once     # detect + fix one flake, then exit (rehearsal)
node agents/overnight.mjs --detect-only

# launchd (survives session idle; caffeinate prevents sleep)
launchctl load -w ~/Library/LaunchAgents/com.flakyhunter.overnight.plist
launchctl start com.flakyhunter.overnight
launchctl unload ~/Library/LaunchAgents/com.flakyhunter.overnight.plist

# Tests
npx vitest run

# Sonar main scan + gate
set -a; . ~/.nightshift/creds.env; set +a
SONAR_TOKEN=$SONAR_TOKEN npx --yes @sonar/scan -Dsonar.host.url=$SONAR_HOST \
  -Dsonar.organization=$SONAR_ORG -Dsonar.projectKey=Bharath-970_flaky-hunter
curl -sS -u "$SONAR_TOKEN:" "$SONAR_HOST/api/qualitygates/project_status?projectKey=Bharath-970_flaky-hunter"

# Tirion headless fix (as the crew runs it)
tirion --prompt @runs/tirion/<slug>-request.md --format jsonl \
  --prompt-permission-mode allow-and-record --mode build --access auto \
  --build-provider-profile google --build-base-model gemini-3.5-flash-lite -C .
tirion sessions export <session_id> --json --incident-analysis -C . --output runs/tirion/<slug>-session.json
```

## 5. Why launchd (important ops note)

The agent harness **reaps long background tasks when the session goes idle**, so `nohup … &` and even
harness monitors died at ~50 minutes. The ≥6h run is therefore launched by a **launchd agent**
(`scripts/run-overnight.sh` + `scripts/com.flakyhunter.overnight.plist`) with `caffeinate -dimsu`.
launchd gives a minimal PATH, so the script sets `PATH=/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin`
explicitly (otherwise `npx vitest` doesn't resolve). The job is `RunAtLoad` + `KeepAlive=false` (runs once).

## 6. Results (evidence-backed)

- **≥6h run:** 185 cycles, window **6.2h** (2026-12-18T07:49:32Z → 14:03:08Z), exit 0.
  All 185 cycles were green: no flakes found, no fixes, no merges. The fixes below are from Dec 17.
- **Merged to `main` on Dec 17** (Tirion fix → 20/20 → gate OK): `ids` #3, `latency` #4, `retry` #5,
  `session` #6, `timeout` #10. #7, #8 and #9 are redundant re-fixes from a since-fixed detector-window bug.
- **Refused edit on `main`:** the first `race` fix was refused, then leaked into PR #5.
- **Refusals:** 4 (`runs/refusals.jsonl`). Only the second `race` one (edited `src/`) was a real policy
  block. The first `race` one was a resume bug: the 20× rerun never ran.
- **Fix quality:** `ids`, `race`, `latency` and `timeout` no longer catch breakages their original tests
  caught. `session` and `retry` do. The gatekeeper now checks this (`agents/lib/mutation.mjs`) and
  rejects those four fixes.
- **Pull-the-plug:** kill -9 at the Tirion boundary → restart resumed from `tirion_done`, skipped finished
  steps, same session, PR #6 merged (`runs/crash-test.md`).
- **Ledger:** 12 hash-chained entries, chain verifies; receipts validate for PRs #3 to #10
  (PR #2's fails, as expected for a refused PR).
- **`main` gate:** OK (83.1% new coverage). Test Sonar project `Bharath-970_fixci` deleted.
- **Starred** `future-agi/omega` (HomeView draw).

## 7. Bugs found & fixed during the build (honest list)

1. Sonar coverage gate RED on real `agents/` code → added unit tests + lcov + `sonar.tests`.
2. `env.test.mjs` worker-reuse/HOME pollution → test pure `parseSonarCreds`.
3. `crew.mjs` ESM issues (`require`, type-only import) and bad `toolStep` args.
4. Secret leak in a Tirion JSONL. The first redaction missed 37 of the 53 characters of a Google key in
   `runs/build/events/02-foundation-tests.jsonl`, which was public on `main` and is still in git history.
   The key was replaced on Dec 19. The redactor now covers `AQ.` keys, including truncated ones.
5. Diff parser mangled `git status --porcelain` paths + counted `runs/` noise → fixed; ignore orchestration paths.
6. Merge predicate read a removed `suite.allPassed` → gate on `verify.ok`; receipt suite check updated.
7. Cross-process Omega resume no-op'd at verify → verify-stage resume from persisted `tirion_done`.
8. Blocked fix's uncommitted edits leaked into the next PR → discard `tests`/`src` before branch switches.
9. Detector window kept pre-fix cycles → re-fixed flakes; window scoped to the run's `startedAt`.
10. Long runs reaped ~50 min in → launchd launcher.

## 8. What's LEFT (with paths)

0. **Before anything else:** restore the planted flakes (commit 8262271) and do a 6h+ run that
   really fixes them.
1. **Demo video ≤3:00** — shot list ready: `~/.nightshift/VIDEO.md`. Record (QuickTime), upload
   unlisted YouTube, put the link in `README.md` and the submission form. B-roll is all in `runs/`.
2. **Feedback forms** — Tirion + Omega feedback (link on the Night Shift page).
3. **Submission form** — repo URL, Sonar project link, the 6h run log (`runs/cycles.jsonl`,
   `runs/console-20261218T074932Z.log`), `runs/REPORT.md`, video link, team info.
4. **X + LinkedIn posts (before submitting: the form asks for the links)** — copy in `~/.nightshift/SOCIALS.md`; must mention **Night Shift** and tag
   `@SonarSource @FutureAGI_ @WeMakeDevs` (Keychron category). Repo:
   https://github.com/Bharath-970/flaky-hunter
5. **Optional:** Discord post; disable the launchd agent if you don't want it to run again at
   next login: `launchctl disable gui/$(id -u)/com.flakyhunter.overnight`.

## 9. Accounts / environment

- GitHub: `Bharath-970` (gh authed; repo + workflow scopes).
- SonarQube Cloud: org `bharath-970`, project `Bharath-970_flaky-hunter`, token in `~/.nightshift/creds.env`.
- Tirion 0.4.0.980 (`~/.tirion`), Omega 1.4.0 (`~/.omega`, `@future-agi/omega-core` 1.4.0).
- Node 24.14, npm 11.9, git 2.54; macOS.
