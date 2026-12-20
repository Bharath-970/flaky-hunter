# Pull-the-plug (crash resume) test

## Dec 20, on the current code

The flaky `a new session starts empty` test was put back on `main`, then a script ran the real crew
(`node agents/overnight.mjs --once`) and killed it.

| Time (UTC) | What happened |
|---|---|
| 12:26:29 | The crew starts. It finds the flaky test on its second suite run and hands it to Tirion. |
| 12:28:04 | `SIGKILL` as soon as Tirion's result was saved (`phase=tirion_done`, session `sess_7945158d35cdbafc`). |
| 12:28:19 | Same command again: `resuming at verify stage; skipping finished steps {step: 4}` |
| 12:29:08 | `MERGED` PR #21: same Tirion session, 20/20 reruns, Sonar gate OK. |

Logs: `runs/console-20261220T122628Z-crash-1-killed.log` and `runs/console-20261220T122628Z-crash-2-resumed.log`.

`npm run crash-drill` repeats this at 13 different moments with local fakes for Tirion, GitHub, Sonar and the model.
The code before PR #20 recovered from 4 of the 13; since then it recovers from all 13.

# The first test, Dec 17

Date: 2026-12-17 · Repo: https://github.com/Bharath-970/flaky-hunter

## What we did
1. Started an unattended one-flake run: `node agents/overnight.mjs --once`.
   It detected the flake **"a new session starts empty"** (`tests/session.test.mjs`),
   created branch `flaky-fix/session-mxr5rgq2`, and ran the Omega fix workflow.
2. Tirion finished headlessly (session `sess_85eac498167aeafd`); persisted flake state
   reached `phase=tirion_done` at `2026-12-17T06:08:42Z`.
3. `kill -9 <pid>` — hard SIGKILL mid-job. No commit, no PR; branch left checked out.
4. Restarted the exact same command. It detected the interrupted flake and resumed.

## Proof of resume (finished work was not repeated)
From `runs/overnight.log`:
- `resuming interrupted flake {flake: "a new session starts empty", slug: session-mxr5rgq2}`
- `resuming at verify stage; tirion already complete, skipping finished steps {sessionId: sess_85eac498167aeafd}`
- `verify green; committing fix and opening PR {sessionId: sess_85eac498167aeafd}` — **same session**,
  so diagnose/prepare/Tirion were not re-run; only the unfinished verify ran.

Checkpoint at kill (`runs/checkpoints.jsonl`): `phase=after_superstep, superstep=3, next=[verify]`,
`completedNodeIds=[input, diagnose, prepare, tirion]`.

Omega durable tool journal: `runs/state/journal.jsonl` (each tool call recorded once).

Outcome: PR #6 opened, SonarQube quality gate **OK**, squash-merged at `2026-12-17T06:22:57Z`.
https://github.com/Bharath-970/flaky-hunter/pull/6

## How it works
- The crew workflow runs under Omega `AgentWorkflowRunner` with a durable tool journal
  (`runs/state/journal.jsonl`) and an atomic checkpoint saver (`runs/state/<slug>.checkpoint.json`).
- Each stage persists progress to `runs/state/<slug>.json`
  (`started → request_ready → tirion_done → verified`). On restart, `overnight.mjs` reads that
  state; if Tirion already finished, it skips the finished steps and runs only the remaining
  verify → PR → Sonar gate → merge.
- Rejected fixes are discarded (`git checkout -- tests src`) before any branch switch or new
  flake, so a crash can never leak a half-applied change into the next PR.

## Reproduce
```sh
node agents/overnight.mjs --once &   # let Tirion finish (watch runs/state/<slug>.json)
kill -9 <pid>                        # pull the plug
node agents/overnight.mjs --once     # resumes; finished steps are skipped
```

## History (honest)
The first attempt (flake `race-mxr4itq0`) exposed a real bug: cross-process Omega resume
returned instantly at the verify superstep, so the run could not continue, and the blocked
fix's uncommitted edit leaked into the next flake's PR (#5). Fixed by (a) verify-stage resume
driven from persisted state and (b) discarding rejected product edits before branch switches.
The re-run above is the passing proof.
