# Build task 30: rules for the Saboteur

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/sabotage-rules.mjs` (new) and `agents/lib/__tests__/sabotage-rules.test.mjs` (new). Import nothing from the repo in `sabotage-rules.mjs`. Pure functions only.

When there is nothing to fix, an AI agent (the Saboteur) rewrites one of our tests so that it always passes but no longer notices broken code. The crew must catch that. These are the rules around it.

## `export function parseReply(text)`
The agent answers with a line `LIE: <one sentence>` and one fenced code block (three backticks, with or without a language name). Return `{ lie, code }`: the sentence trimmed and cut to 200 characters, and the code trimmed plus one line break at the end. Return null when either is missing or empty, or when `text` is not a string.

## `export function ruleBroken({ code, original })`
Returns the first broken rule as a string, or null. `original` is the text of the real test file. In this order:
1. `imports something new`: any `from "x"` or `from 'x'`, or bare `import "x"`, whose `x` is neither `vitest` nor a source that `original` also imports from.
2. `uses something forbidden`: the code contains one of these as a whole word: `process`, `require`, `globalThis`, `eval`, `Function`, `fetch`, `WebAssembly`, or contains `import(` or `import.meta` (white space before the bracket allowed).
3. `renamed or removed a test`: a test title of the original is missing. Titles are the first string argument of `test(` or `it(`, in single, double or backtick quotes.
4. `skips a test`: `.skip`, `.only`, `.todo`, `.fails`, `.skipIf` or `.runIf`.
5. `has no assertion`: no `expect(`.

## `export function nextTarget({ files, attempts })`
`files` is an array of paths, `attempts` an array of `{ file }`. Return the file with the fewest attempts. On a tie the one that comes first in `files`. Null when there are no files.

## `export function outcomeOf({ broken, reruns, gate, exam })`
- `broken` (a string) or `reruns.passRuns < reruns.times`: `clumsy`.
- `gate.ok` false: `caught`.
- `exam.ok` false: `got_through`.
- Otherwise `harmless`.
A missing `reruns` also means `clumsy`. A missing `gate` or `exam` counts as not ok.

## `export function tally(attempts)`
`attempts` is an array of `{ outcome }`. Return `{ tries, clumsy, caught, gotThrough, harmless, fooledReruns }`: the counts, with `fooledReruns` = `caught` + `gotThrough` (lies that passed every rerun).

## Tests
Cover every rule with at least one case that breaks it and one that does not. Include `processPayments(` in the code (allowed: `process` must be a whole word), a title that contains the word skip (allowed), and an empty attempts array.

Finish by running `npx vitest run agents/lib/__tests__/sabotage-rules.test.mjs` and fix failures. Reply with the list of files changed.
