# Build task 05: bug check module

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`.

Touch ONLY these files: `agents/lib/mutation.mjs` (new), `agents/lib/__tests__/mutation.test.mjs` (new).

Keep your context small: read only the files named here, and do not print whole files again after writing them.

A flaky-test fix can pass 20/20 and still be worthless, for example by sorting results before checking their order. Rule: **every deliberate breakage the original test reliably caught must still be caught by the fixed test.**

## Read this twice: what the inputs are
`originalTest` and `fixedTest` are the text of two versions of the same **TEST FILE** (`tests/x.test.mjs`). They are never product code. Product code comes only from copying `<repoRoot>/src` into the sandbox, and it is only ever changed by a mutant. Never write `originalTest` or `fixedTest` to any path except the test file's path.

`export async function checkStillCatchesBugs({ repoRoot, file, originalTest, fixedTest, calmSeedsWanted = 3, maxSeeds = 40, runTimeoutMs = 20000, concurrency = 3 })`
returns `{ ok, reason, calmSeeds, checked, required, missed }`. `calmSeeds` is number[], `checked` is a count, `required` and `missed` are arrays of mutant ids such as `processPayments:reverse`. Never throws: an unexpected error gives `ok: false` with `reason: 'bug check error: <message>'`.

Suggested structure: one helper `runOnce({ testText, seed, mutant })` returns true if the test passed. It builds a fresh sandbox directory (mutant may be null for unchanged source), runs Vitest once, and deletes the directory. Everything else is loops over `runOnce`.

Steps:
1. `parseSourceImports(originalTest, file)` (exported, pure): find named imports (including multi-line and `as` renames; return the exported name) from relative paths that resolve outside the test file's own directory. Returns `[{ modulePath, names }]`, with `modulePath` relative to the repo root. None found: `ok: false`, reason `cannot check: test imports no source module`.
2. Create a sandbox with `mkdtempSync` in `os.tmpdir()`; always delete it in `finally`. Never write inside `repoRoot`. Give EVERY test run its own sandbox subdirectory, because runs are concurrent. It holds: a copy of the repo's `src/`, the test file at its same relative path, a `package.json` with `{"type":"module"}`, a symlink `node_modules` to `<repoRoot>/node_modules`, a setup file and a vitest config.
3. Setup file: replaces `Math.random` with a seeded mulberry32 generator, so a seed reproduces a run exactly.
4. Vitest config: `setupFiles`, `sequence: { shuffle: { tests: true }, seed: <seed> }`, `testTimeout: 3000`, `pool: 'threads'`.
5. Each run: spawn `process.execPath` with `<repoRoot>/node_modules/vitest/vitest.mjs run --root <dir> <file>` and `detached: true`. On timeout kill the whole process group with `process.kill(-child.pid, 'SIGKILL')`, because a bad fix can contain an infinite loop. Passed means exit code 0. Timeout means failed.
6. Calm seeds: run the ORIGINAL test on UNCHANGED source with seeds 1, 2, 3... until `calmSeedsWanted` seeds pass, or `maxSeeds` is reached. Fewer than `calmSeedsWanted`: `ok: false`, reason `cannot check: original test never ran calmly`.
7. The FIXED test must pass on unchanged source for every calm seed; otherwise `ok: false`, reason `fixed test fails on working code`.
8. Mutants: for every imported name, one mutant per applicable operator. A mutant renames the sandbox module `X.mjs` to `X.real.mjs` and writes a new `X.mjs` that does `export * from './X.real.mjs'`, imports the real module as a namespace, and explicitly exports a wrapped version of the one mutated name (an explicit export overrides `export *`). Find each export's type by importing the sandbox copy of the module.
   - Operators for a function. The wrapper calls the real function with the same arguments, then changes the result. If the result is a promise, change the resolved value; leave rejections as they are.
     - `throw`: async functions return a rejected promise, sync ones throw, `Error('mutant')`
     - `reverse`: arrays with more than 1 item come back reversed (copy); other values unchanged
     - `drop`: arrays with at least 1 item come back without the last item; other values unchanged
     - `constant`: numbers become 7; other values unchanged
     - `flip`: for plain objects, boolean properties are inverted (copy); other values unchanged
     - `slow`: promise results resolve 25ms later, using the global `setTimeout` looked up at call time; non-promise results unchanged
   - Operators for a plain object whose values are functions, such as `store`. For each method: `<method>.noop` (does nothing, returns undefined) and `<method>.constant` (numeric results become 7; other values unchanged). Wrap with a copy of the object that overrides the one method. Ids look like `store:add.noop`.
9. A mutant is **required** if the ORIGINAL test fails on it for ALL calm seeds. A required mutant is **missed** if the FIXED test passes on it for ANY calm seed.
10. No required mutants: `ok: false`, reason `cannot check: original test caught no deliberate breakage`. Any missed: `ok: false`, reason `fix no longer catches: <ids joined by ", ">`. Otherwise `ok: true`, reason `caught N/N deliberate breakages`.

Run at most `concurrency` processes at once.


Example of a generated mutant module `src/payments.mjs` for `processPayments:reverse` (the real one is renamed to `src/payments.real.mjs`):
```js
import * as real from './payments.real.mjs';
export * from './payments.real.mjs';
const change = (v) => (Array.isArray(v) && v.length > 1 ? [...v].reverse() : v);
export const processPayments = (...args) => {
  const r = real.processPayments(...args);
  return r && typeof r.then === 'function' ? r.then(change) : change(r);
};
```

## Tests
Cover `parseSourceImports` (including `bar as baz` returning `bar`). Then run `checkStillCatchesBugs` for real against a fixture repo made in a temp dir: `src/queue.mjs` exports `async function inOrder(xs) { return xs.map((x) => x * 2); }`, and `node_modules` is a symlink to this repo's. The original test asserts `await inOrder([3,1,2])` equals `[6,2,4]`. Cases: the same test is accepted; a test that sorts the result before comparing with `[2,4,6]` is rejected with `inOrder:reverse` in `missed`; a test that compares two literal arrays without calling `inOrder` is rejected; a test with no source import is rejected. Use `calmSeedsWanted: 1` and 60000ms test timeouts. Use `import`, never `require`.

Finish by running `npx vitest run agents/lib/__tests__/mutation.test.mjs` and fix failures. Reply with the list of files changed.
