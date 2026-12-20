import { readFileSync, existsSync, unlinkSync } from 'node:fs';
import { runCommand, sleep } from './proc.mjs';

export async function stopLeftover({ pidFile, run = runCommand, kill = process.kill, wait = sleep }) {
  if (!pidFile || !existsSync(pidFile)) {
    return false;
  }

  let raw;
  try {
    raw = readFileSync(pidFile, 'utf8');
  } catch {
    try {
      unlinkSync(pidFile);
    } catch {}
    return false;
  }

  let pid;
  try {
    const data = JSON.parse(raw);
    pid = Number(data?.pid);
  } catch {
    try {
      unlinkSync(pidFile);
    } catch {}
    return false;
  }

  if (!Number.isInteger(pid) || pid <= 1) {
    try {
      unlinkSync(pidFile);
    } catch {}
    return false;
  }

  let signalled = false;
  try {
    const psRes = await run('ps', ['-p', String(pid), '-o', 'command='], {});
    const cmdOutput = psRes.stdout || '';
    if (cmdOutput.toLowerCase().includes('tirion')) {
      try {
        kill(pid, 'SIGTERM');
      } catch {}
      await wait(2000);
      try {
        kill(pid, 'SIGKILL');
      } catch {}
      signalled = true;
    }
  } catch {}

  try {
    unlinkSync(pidFile);
  } catch {}

  return signalled;
}
