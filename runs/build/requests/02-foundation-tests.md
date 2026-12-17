# Build task 02 — Unit tests + coverage for the foundation lib

PR #1 added `agents/lib/env.mjs`, `agents/lib/logger.mjs`, `agents/lib/vitest.mjs`. The SonarQube PR quality gate is RED only on `new_coverage`: `0.0% < 80%`. All code-quality conditions are already OK and there are 0 issues. Your job is to add **deterministic, offline unit tests** that cover the foundation library so the new-code coverage goes green.

> **SCOPE OVERRIDE.** This is build-time test authoring, NOT a runtime flake fix.
> - **CREATE only NEW files** under `agents/lib/__tests__/` (e.g. `env.test.mjs`, `logger.test.mjs`, `vitest.test.mjs`).
> - Do **NOT** modify, rename, or delete any existing file under `tests/` (the planted flaky/stable suites: race, ids, latency, session, retry, timeout, stable) or `src/`. Do **NOT** modify `vitest.config.mjs`, `package.json`, or `package-lock.json` (the coverage engine is already installed). Do **NOT** run git or install packages.
> - The tests must be stable: no real network, no real `npx vitest` child process (mock `node:child_process`), no dependence on wall-clock timing beyond a short mocked timeout that only resolves. They must pass repeatedly.

Runtime: Node 24, ESM, Vitest 5 (`import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'`). The default Vitest include picks up `agents/lib/__tests__/*.test.mjs`.

---

## Test file 1: `agents/lib/__tests__/logger.test.mjs`

Cover `agents/lib/logger.mjs` using a unique temp file under `os.tmpdir()` (clean up in afterEach):
- `appendJsonl` + `readJsonl` round-trip objects; `readJsonl` returns `[]` for a missing file and skips a corrupt/blank line without throwing.
- `writeJson` + `readJson`: written object parses back; `readJson(file, fallback)` returns `fallback` when the file is missing or invalid JSON.
- `createLogger({ name, file, echo:false })`: call `info/warn/error/event/debug`; each appends one JSONL record with `ts`, `level`, `name`, `msg`, and merged `meta`. Assert levels and that `meta` keys land on the record. With `echo:true` it should not throw (you can spy on `console.log`).

## Test file 2: `agents/lib/__tests__/env.test.mjs`

Cover `agents/lib/env.mjs`. Vitest isolates each test file in its own module registry, so dynamic import + `vi.resetModules` + `vi.stubEnv`/`vi.unstubAllEnvs` are safe here.
- Default/real import: `config.sonar.projectKey === 'Bharath-970_flaky-hunter'`, `config.sonar.org === 'bharath-970'`, host is the SonarCloud URL, `config.paths.cyclesFile` ends with `runs/cycles.jsonl`, `config.tirion.rerunTimes === 20`, and `mask('x') === 'set'`, `mask('') === 'missing'`.
- Creds-file parse branch: `vi.resetModules()`, `vi.stubEnv('SONAR_TOKEN','')`, set `HOME` (stub via `vi.stubEnv('HOME', tmpHome)`) to a temp dir containing `.nightshift/creds.env` with lines:
  ```
  # comment
  export SONAR_TOKEN=fromfiletoken
  SONAR_ORG=test-org
  SONAR_HOST=https://sonarcloud.io
  ```
  then dynamically `await import('../env.mjs')`. Assert the loaded `config.sonar.token === 'fromfiletoken'` and `config.sonar.org === 'test-org'`. (The module's `mkdirSync` of the real `runs/` dirs is harmless.) Restore stubs and reset modules afterwards.
- If straightforward, also cover the `~/.omega/connect.json` Google-key fallback by stubbing `HOME` with `.omega/connect.json` = `{"credentials":{"google":{"secret":"g-secret"}}}` and no `GOOGLE_API_KEY`/`GEMINI_API_KEY`; assert `config.googleApiKey === 'g-secret'`. If this branch proves fiddly, the creds-file test above is the priority.

## Test file 3: `agents/lib/__tests__/vitest.test.mjs`

Cover `agents/lib/vitest.mjs` (`runSuite`, `classifyCycles`, `rerunFileTimes`, `runFullSuiteTimes`). **Mock `node:child_process`** so no real vitest/npx runs.

Mock shape:
```js
vi.mock('node:child_process', () => ({ spawn: vi.fn() }));
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// A fake child: stdout/stderr are EventEmitters, kill is a spy.
function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = vi.fn(() => true);
  return child;
}
// The mock spawn inspects the --outputFile=<path> arg, optionally writes a fake
// Vitest JSON report there, then emits close(code, signal) on the next tick.
function mockSpawn({ code = 0, signal = null, report = null, writeReport = true, emit = 'close', delayMs = 0 } = {}) {
  spawn.mockImplementation((bin, args) => {
    const child = fakeChild();
    const outArg = (args || []).find((a) => String(a).startsWith('--outputFile='));
    const outPath = outArg ? String(outArg).slice('--outputFile='.length) : null;
    queueMicrotask(() => {
      if (emit === 'error') { child.emit('error', Object.assign(new Error('spawn npx ENOENT'), { code: 'ENOENT' })); return; }
      if (writeReport && outPath && report) { try { mkdirSync(dirname(outPath), { recursive: true }); writeFileSync(outPath, JSON.stringify(report)); } catch {} }
      const fire = () => child.emit('close', code, signal);
      if (delayMs > 0) setTimeout(fire, delayMs); else fire();
    });
    return child;
  });
}
```
(You may adapt this, but keep it deterministic and ensure the temp report path comes from the actual `--outputFile` arg so `runSuite` reads it.)

Cases:
- **happy exit 0**: report `{ success:true, numTotalTests:9, numPassedTests:9, numFailedTests:0, testResults:[{ name:'/repo/tests/stable.test.mjs', assertionResults:[{ fullName:'adds numbers', title:'adds numbers', status:'passed', duration:1 }] }] }`, code 0. `runSuite({ file:'tests/stable.test.mjs' })` resolves `success:true`, `numPassed===9`, `tests.length===1`, `tests[0].id==='adds numbers'`, no `fatal`.
- **test failure exit 1 is data, not fatal**: report `{ success:false, numTotalTests:2, numPassedTests:1, numFailedTests:1, testResults:[{ name:'/repo/tests/x.test.mjs', assertionResults:[{ fullName:'flaky one', status:'failed', failureMessages:['AssertionError: expected 1 to be 2\n  at x.test.mjs:9'] }] }] }`, code 1. Resolves `success:false`, `exitCode:1`, `numFailed===1`, `tests[0].failureMessages[0]` contains `AssertionError`, and `fatal` is absent.
- **spawn error**: `emit:'error'` → resolves `fatal` starting with `Spawn error`, `success:false`, `tests:[]`.
- **timeout**: `runSuite({ timeoutMs: 30 })` with a mock that never emits close and `kill` a no-op spy → resolves `fatal` containing `Timeout`, `signal:'SIGKILL'`, `success:false`. (Use the real 30ms timer; do not leave open handles — the mocked child emits nothing and there is no real process.)
- **missing report**: close code 0 but `writeReport:false` → `fatal` contains `not found or empty`.
- **bad JSON**: writeReport true but `report` is the string `'{ not json'` (have the mock write that raw string instead of JSON) → `fatal` contains `Failed to parse JSON report`.
- `classifyCycles`: build synthetic cycle arrays and assert:
  - a test passing in some cycles and failing in others → `flaky` with correct `passes`/`failures`/`signatures`/`file`;
  - a test passing every cycle → counted in `stableCount`, not flaky/broken;
  - a test failing every cycle with `cycles.length >= 3` → `broken`;
  - all-fail with `cycles.length < 3` → not broken and `insufficient === true`;
  - `skipped`/`pending` statuses are ignored; failure signatures are truncated/deduped (≤5).
- `rerunFileTimes`: with spawn mocked to all-pass (`code:0`, success report), `times:5` → `{ passRuns:5, failRuns:0, allPassed:true }`; with all-fail (`code:1`, failing report), `times:3` → `failRuns:3, allPassed:false`. `onCycle` is awaited each run (use a vi.fn and assert call count).
- `runFullSuiteTimes`: all-pass mock, `times:3` → `allPassed:true, passRuns:3`.

Use `beforeEach(() => { vi.clearAllMocks(); })` and reset `spawn.mockImplementation` per test. Keep temp files in `os.tmpdir()` and clean them.

---

## Self-check (run from repo root; fix until green)

Run only the new crew tests with coverage (this avoids the intentionally-flaky planted suite and gives deterministic coverage of `agents/lib`):

```
npx vitest run agents/lib/__tests__ \
  --coverage \
  --coverage.include='agents/lib/**' \
  --coverage.exclude='agents/lib/__tests__/**' \
  --coverage.reporter=text \
  --coverage.reporter=lcov \
  --coverage.reportsDirectory=coverage
```

Requirements:
- All new test files pass. Run the same command **3 times** to confirm stability (no flakiness).
- The text coverage table for `agents/lib` (`env.mjs`, `logger.mjs`, `vitest.mjs`) shows **Lines ≥ 80%** (aim higher; cover the error/timeout branches).
- `coverage/lcov.info` exists.
- Do NOT commit `coverage/` (it is a build artifact); just leave it on disk for the Sonar scan.

If coverage is below 80%, inspect the uncovered lines in the text report and add tests for those branches, then re-run. Do not lower thresholds, do not add broad coverage exclusions, and do not touch product code or the planted tests — if you believe a product file genuinely needs a tiny testability fix, note it in your reply instead of editing it.

## Reply

Exactly one JSON code fence:

```json
{
  "files_created": ["agents/lib/__tests__/logger.test.mjs", "agents/lib/__tests__/env.test.mjs", "agents/lib/__tests__/vitest.test.mjs"],
  "tests": { "passed": 0, "runs": "3x stable" },
  "coverage": { "lines_pct": 0, "lcov": "coverage/lcov.info" },
  "summary": "what you covered",
  "notes": "uncovered branches or assumptions"
}
```
