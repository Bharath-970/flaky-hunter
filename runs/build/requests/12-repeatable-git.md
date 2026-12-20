# Build task 12: git and PR steps that are safe to repeat

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/gitgh.mjs` and `agents/lib/__tests__/gitgh.test.mjs` (new). Reuse the existing `git` and `gh` helpers. Do not change existing exports.

1. `export async function commitStaged(message, dir)`: run `git diff --cached --name-only`. If it prints nothing, return false. Otherwise commit with `commitMessage` and return true.
2. `export async function findPr(head, dir)`: run `gh pr list --head <head> --state all --limit 1 --json number,state`, parse the JSON, return `{ number, state }` or null when the list is empty.
3. `export async function ensureOnBranch(name, dir)`: if `currentBranch(dir)` is already `name` do nothing, otherwise `git checkout <name>`.

## Tests
Use `vi.mock('../proc.mjs', ...)` with a fake `runCommand` that records its arguments. NEVER run real git or gh. Cover: nothing staged (no commit call), something staged (one commit call), PR found, no PR, already on the branch (no checkout call), other branch (one checkout call), and a failing command throwing.

Finish by running `npx vitest run agents/lib/__tests__/gitgh.test.mjs agents/lib/__tests__/clients.test.mjs` and fix failures. Reply with the list of files changed.
