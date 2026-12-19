# Build task 09: wait out the model's rate limits

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Keep your context small: read only the files named here.

Touch ONLY `agents/lib/tirion.mjs` and `agents/lib/__tests__/limits.test.mjs` (new).

Google's free tier makes Tirion exit 1 with one of these on stderr:
- `... Generate content input tokens per minute limit exceeded on Free Tier. ... Please retry in 59.375974778s.; ...`
- `... Generate content requests per day limit exceeded on Free Tier. ... Please retry in 20h13m36.26008169s. ...`

## 1. `export function parseRateLimit(text)`
Returns null when the text has no sign of a rate limit. Signs, case-insensitive: `limit exceeded`, `RESOURCE_EXHAUSTED`, `exceeded your current quota`, `rate limit`, or `429` as a whole word. Otherwise returns `{ daily, waitMs }`:
- `daily`: true if it says `per day`.
- `waitMs`: from the LAST `retry in <duration>`, where a duration has optional `h`, `m` and decimal `s` parts, rounded up to whole ms. Without one: 60000, or 3600000 when daily.

## 2. `buildTirionArgs`
Accept an optional `resumeSessionId`. When set, the args start with `--resume <id> --prompt "Continue the task from where you stopped. Finish every requirement, verify it, then reply."` instead of `--prompt @<requestFile>`. All other args stay the same.

## 3. `runTirionFix`
New optional parameters: `maxResumes = 8`, `wait = sleep` (import `sleep` from `./proc.mjs`).
- Run Tirion. If it exits non-zero, was not timed out, `parseRateLimit(stderr)` is non-null and not daily, a session id is known, and fewer than `maxResumes` resumes were used: `await wait(waitMs + 10000)`, then run again with `resumeSessionId`. Repeat.
- Concatenate stdout and stderr of all runs before redacting, writing the files and parsing. Keep the first session id if a later run reports none.
- The result gains `resumes` (number used) and `rateLimit`: the `parseRateLimit` result of the last run when it still failed on a limit, otherwise null. Exit code, timedOut and signal come from the last run.

## Tests
Use `vi.mock('../proc.mjs', ...)` with a fake `runCommand` and pass a fake `wait`. Cover: both real messages above, plain text returning null, resume args, one minute limit then success (waited once, used `--resume`, `rateLimit` null), a daily limit (no wait, no resume, `rateLimit.daily` true), and giving up after `maxResumes`.

Finish by running `npx vitest run agents/lib/__tests__/limits.test.mjs agents/lib/__tests__/clients.test.mjs` and fix failures. Reply with the list of files changed.
