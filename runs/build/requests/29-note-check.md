# Build task 29: never print a number the logs do not have

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/note-check.mjs` (new) and `agents/lib/__tests__/note-check.test.mjs` (new). Import nothing from the repo in `note-check.mjs`.

An AI agent writes a short note for the morning report from a brief made out of the logs. This module decides whether the note may be printed.

## `export function numbersIn(text)`
Returns a `Set` of numbers (as JavaScript numbers) found in the text:
- digits such as `20`, `6.2` and `1,204` (which is 1204). `11:36` gives 11 and 36. `20/20` gives 20.
- the English words `two` to `twelve`, in any letter case, as whole words only (`often` is not ten).

## `export function checkNote({ note, brief })`
Returns `{ ok, note, reason }`.
- Clean the note first: trim it, remove `*`, `#`, `` ` `` and `_`, and turn every run of white space into one space.
- An empty note: `ok: false`, reason `the note is empty`.
- More than 700 characters: `ok: false`, reason `the note is too long`.
- A link (`http://`, `https://` or `www.`) in the note: `ok: false`, reason `the note contains a link`.
- Any number in the note that is not in `numbersIn(brief)`: `ok: false`, reason `` `not in the logs: ${numbers joined with ", "}` ``.
- Otherwise `ok: true` and `reason: null`. `note` is the cleaned text when ok, else null.

## Tests
Cover every rule, including: `1,204` against a brief with `1204`, a time, `six` against a brief with `6`, `seven` against a brief without 7, `often`, and a missing note (`undefined`).

Finish by running `npx vitest run agents/lib/__tests__/note-check.test.mjs` and fix failures. Reply with the list of files changed.
