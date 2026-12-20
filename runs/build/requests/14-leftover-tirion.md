# Build task 14: stop a Tirion left behind by a killed crew

You are the **builder** of the Flaky Hunter orchestrator, so the `flaky-hunter` skill's "only edit tests/" rule does not apply. ESM, Node 24, no new dependencies, Vitest for tests. Do NOT run any git command that changes state. Never run `node agents/overnight.mjs`. Make small targeted edits: never remove existing imports, `export` keywords or closing braces that are still needed. Read only the files named here.

Touch ONLY `agents/lib/proc.mjs`, `agents/lib/tirion.mjs`, `agents/lib/leftover.mjs` (new) and `agents/lib/__tests__/leftover.test.mjs` (new).

`kill -9` on the crew does not stop the Tirion process it started, which could keep editing files while the restarted crew works.

1. `runCommand` accepts an optional `onSpawn(pid)` callback, called once right after `spawn` when `child.pid` is set.
2. `runTirionFix` accepts an optional `pidFile`. When set, pass an `onSpawn` that writes `{"pid":<pid>}` there, and delete the file when the command returns.
3. `leftover.mjs`: `export async function stopLeftover({ pidFile, run = runCommand, kill = process.kill, wait = sleep })`. No file: return false. Read the pid; it must be an integer above 1. Ask `ps -p <pid> -o command=`. Only if the output contains the word `tirion`: SIGTERM, wait 2000 ms, then SIGKILL, ignoring errors from both. Always delete the pid file. Return true only when a process was signalled. Never signal a pid whose command is not Tirion, because pids are reused.

## Tests
Fake `run`, `kill` and `wait`; NEVER signal a real process. Cover: no file, Tirion still running, pid reused by another program (no signal), process already gone, broken JSON.

Finish by running `npx vitest run agents` and fix failures. Reply with the list of files changed.
