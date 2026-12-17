# Build task 01 — Flaky Hunter foundation library

You are building **Flaky Hunter**, an overnight agent crew on **Omega** (`@future-agi/omega-core`) that detects flaky tests, hands fixes to **Tirion** headlessly, and merges only when the **SonarQube** quality gate passes.

> **SCOPE OVERRIDE — read carefully.** The `flaky-hunter` skill's "only edit `tests/`, do not commit/push" rules apply **only when Tirion is fixing ONE planted test at runtime overnight**. Right now you are the **builder of the orchestrator application**. Create exactly the source files listed below under `agents/lib/`. Do **NOT** modify anything under `src/` or `tests/`, do **NOT** modify `package.json` or `package-lock.json`, do **NOT** run `git commit/push/branch`, and do **NOT** install packages (omega-core/sdk/memory and vitest are already installed). The supervisor handles git, dependencies and PRs.

- Repo root (cwd): `/Users/bharath/flaky-hunter`
- Branch: `build/omega-crew` (already checked out — do not switch)
- Runtime: Node 24, ESM (`"type":"module"`). No TypeScript, no new dependencies. Use only Node built-ins (`node:fs`, `node:path`, `node:os`, `node:child_process`, `node:url`) and the already-installed test runner via `npx vitest`.

Create exactly these three files and nothing else:

---

## 1) `agents/lib/env.mjs`

Central configuration. Loads secrets from the environment (and the local untracked creds file), never logs them.

Requirements:
- Derive `repoRoot` from this file's URL: `agents/lib/env.mjs` → two levels up.
- If `process.env.SONAR_TOKEN` is missing and `$HOME/.nightshift/creds.env` exists, parse it: read line by line, ignore blank lines and lines starting with `#`, strip an optional leading `export `, match `KEY=VALUE`, trim surrounding single/double quotes from the value, and set `process.env.KEY ??= VALUE` (do not override values already in the environment). Never print token/key values.
- Google/Omega key: use `process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY`; if still missing, try reading `$HOME/.omega/connect.json` and use `.credentials?.google?.secret`. Do not throw if absent (the agent runtime reports it later).
- Sonar config:
  - `host = process.env.SONAR_HOST || 'https://sonarcloud.io'`
  - `token = process.env.SONAR_TOKEN`
  - `org  = process.env.SONAR_ORG  || 'bharath-970'`
  - `projectKey = process.env.SONAR_PROJECT_KEY || 'Bharath-970_flaky-hunter'`
  - **Do NOT use `SONAR_TEST_PROJECT`** — that points at a retired scratch project (`Bharath-970_fixci`). The real project is `Bharath-970_flaky-hunter`.
- Paths (all under `repoRoot`): `runsDir = runs`; `cyclesFile = runs/cycles.jsonl`; `stateFile = runs/state.json`; `tirionDir = runs/tirion`; `gateDir = runs/gate`; `proofsDir = runs/proofs`; `buildDir = runs/build`; `stateDir = runs/state`; `ledgerFile = runs/ledger.json`; `reportFile = runs/REPORT.md`; `traceFile = runs/omega-trace.jsonl`; `journalFile = runs/state/journal.jsonl`; `checkpointFile = runs/state/checkpoint.json`.
- Tirion/run tuning: `{ providerProfile: 'google', baseModel: 'gemini-3.5-flash-lite', maxFixAttempts: 2, rerunTimes: 20, suiteRerunTimes: 5, maxFlakesPerNight: 5, runWindowHours: 6.25 }`.
- On load, `mkdirSync(..., {recursive:true})` the runs dir and the `tirion`, `gate`, `proofs`, `build`, `state` subdirectories.
- Export `const config = Object.freeze({ repoRoot, runsDir, sonar:{host,token,org,projectKey}, googleApiKey, paths:{...all the file paths...}, tirion:{...tuning...} })` and a small `mask(value)` helper that returns `'set'` if a non-empty secret is present else `'missing'` (never the raw value). Also export `repoRoot` and `runsDir` as named exports for convenience.

---

## 2) `agents/lib/logger.mjs`

Timestamped JSONL + human-readable console logging. Every overnight step must be legible in `runs/` and on screen.

- `appendJsonl(file, obj)`: `mkdirSync(dirname(file),{recursive:true})`, then `appendFileSync(file, JSON.stringify(obj) + '\n')`. Serialize `obj` exactly as given (do not inject a timestamp; callers include `ts`).
- `readJsonl(file)`: if the file does not exist return `[]`; otherwise read it, split lines, trim, drop empties, `JSON.parse` each in a `try/catch` (skip corrupt lines), return the array.
- `writeJson(file, obj)`: mkdir parent, `writeFileSync(file, JSON.stringify(obj, null, 2) + '\n')`.
- `readJson(file, fallback)`: parse JSON if present, else return `fallback`.
- `createLogger({ name, file, echo = true })`: returns `{ info, warn, error, event, debug }`. Each method builds a record `{ ts: new Date().toISOString(), level, name, msg, ...meta }`, appends it via `appendJsonl`, and when `echo` prints a readable line to stdout like `[<ts>] INFO <name>: <msg>` plus a compact JSON of `meta` when meta has keys. `event(msg, meta)` logs at level `event`.

---

## 3) `agents/lib/vitest.mjs`

Run Vitest, parse its JSON report, aggregate cycles into flaky/broken/stable, and provide independent rerun verification. Test failures are DATA, not crashes.

Import `config` from `./env.mjs` for the default `cwd` (`config.repoRoot`). Use `spawn` from `node:child_process`, `mkdtempSync/readFileSync/rmSync/existsSync` from `node:fs`, `tmpdir` from `node:os`, `join` from `node:path`.

### `runSuite({ file, cwd = config.repoRoot, timeoutMs = 120000 })`
Run one Vitest invocation. Write the JSON report to a temp file under `os.tmpdir()` (NOT inside the repo) via `--outputFile=`.

- Command: `npx vitest run` plus, when `file` is given, that file path; plus `--reporter=json` and `--outputFile=<tempOut.json>`. On Windows use `npx.cmd`; elsewhere `npx`.
- Child env: `{ ...process.env, NODE_ENV: 'test', CI: 'true', FORCE_COLOR: '0' }`.
- Capture stdout/stderr. Enforce `timeoutMs` with a timer that sends `SIGKILL` (clear the timer on close).
- **Exit code 1 with a valid report is a normal "tests failed" result** — resolve, do not reject. Reject/resolve-fatal only on spawn error, timeout kill, missing/unparseable report, or other infrastructure failure. Always resolve an object (never throw), so the overnight loop can log and continue.
- Parse `report.testResults[]`: for each `tr`, the file is `tr.name`; for each `a` of `tr.assertionResults[]` collect `{ id: a.fullName || a.title, file: tr.name || file || '', status: a.status, durationMs: a.duration ?? null, failureMessages: Array.isArray(a.failureMessages) ? a.failureMessages.slice(0,3).map(x => String(x).slice(0,500)) : [] }`.
- Return:
  `{ ts, file: file||null, success: report.success === true, exitCode: code, signal, durationMs, numTotal: report.numTotalTests ?? tests.length, numPassed: report.numPassedTests ?? 0, numFailed: report.numFailedTests ?? 0, tests, stdoutTail: stdout.slice(-400), stderrTail: stderr.slice(-400) }`.
  On fatal error return the same shape with `success:false`, `tests:[]`, and a `fatal` string (include the spawn/parse message and the last ~500 chars of stderr). Best-effort remove the temp dir in a `finally`.

### `classifyCycles(cycles)`
`cycles` is an array of `runSuite` results, each with `ts` and `tests[]`. Aggregate by test `id` into a `Map`.

For every test result: passed → `passes++`; failed (`status === 'failed'`) → `failures++`, and record the first distinct failure signature (first `failureMessages[0]`, first 3 lines joined by ` | `, truncated to 300 chars; keep up to 5 distinct signatures). Track `file`, `firstSeen` (first cycle ts), `lastSeen`, and `statuses`. Ignore `skipped`/`pending` statuses (neither pass nor fail).

Return:
`{ cycles: cycles.length, totalTests, flaky, broken, stableCount, insufficient: cycles.length < 3 }`
- `flaky`: tests with `passes > 0 && failures > 0` — items `{ id, file, passes, failures, signatures, firstSeen, lastSeen }`.
- `broken`: `passes === 0 && failures > 0` AND `cycles.length >= 3` (consistently failing = broken, not flaky). When `cycles.length < 3` and everything fails, do NOT label broken yet (`insufficient: true`).
- `stableCount`: tests with `passes > 0 && failures === 0`.

### `rerunFileTimes({ file, times = config.tirion.rerunTimes, cwd, onCycle })`
Run a single test file `times` times via `runSuite({ file, cwd })`. Tally `passRuns` (runs where `success === true`) and `failRuns`. `allPassed = failRuns === 0`. If `onCycle` is provided, `await onCycle(i, result)` after each run (for progress logging). Return `{ file, times, passRuns, failRuns, allPassed }`.

### `runFullSuiteTimes({ times = config.tirion.suiteRerunTimes, cwd })`
Same as above but with no `file` (the whole suite, shuffled by `vitest.config.mjs`). `allPassed` only if every run succeeded. Return `{ times, passRuns, failRuns, allPassed }`.

Export `{ runSuite, classifyCycles, rerunFileTimes, runFullSuiteTimes }`.

---

## Self-check (run all three; fix until green)

1. Syntax: `node --check agents/lib/env.mjs && node --check agents/lib/logger.mjs && node --check agents/lib/vitest.mjs`
2. Vitest parser end-to-end (read-only; the stable suite passes):
   ```
   node -e "import('./agents/lib/vitest.mjs').then(async m=>{const r=await m.runSuite({file:'tests/stable.test.mjs'}); console.log('VITEST_PARSE', r.success, r.numPassed+'/'+r.numTotal, 'tests='+r.tests.length, 'fatal='+(r.fatal||'none')); if(!r.success||r.numPassed!==9) process.exit(2);}).catch(e=>{console.error(e);process.exit(1)})"
   ```
   Must print `VITEST_PARSE true 9/9 tests=9 fatal=none`.
3. Logger smoke:
   ```
   node -e "import('./agents/lib/logger.mjs').then(m=>{const l=m.createLogger({name:'build-smoke',file:'runs/build/smoke.jsonl'});l.info('tirion build smoke ok'); console.log('LOGGER_OK')})"
   ```

If a check fails, read the error, edit the file, and re-run. Do not touch `tests/`, `src/`, `package.json`, or git.

## Reply

After files exist and all checks pass, reply with exactly one JSON code fence and nothing else:

```json
{
  "files_created": ["agents/lib/env.mjs", "agents/lib/logger.mjs", "agents/lib/vitest.mjs"],
  "checks": { "node_check": "pass", "vitest_parse": "VITEST_PARSE true 9/9", "logger": "LOGGER_OK" },
  "summary": "one or two sentences on what you built",
  "notes": "any assumptions or residual risks"
}
```
