import { spawn } from 'node:child_process';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function runCommand(command, args, { cwd, timeoutMs = 180000, env, onSpawn } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env: env ? { ...process.env, ...env } : process.env
    });
    if (typeof onSpawn === 'function' && child.pid) {
      onSpawn(child.pid);
    }
    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (payload) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(payload);
    };

    const timer = timeoutMs
      ? setTimeout(() => {
          try {
            child.kill('SIGTERM');
          } catch {}
          setTimeout(() => {
            try {
              child.kill('SIGKILL');
            } catch {}
          }, 2000);
        }, timeoutMs)
      : null;

    child.stdout?.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr?.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', (err) =>
      finish({ code: null, signal: null, stdout, stderr, error: err.message, timedOut: false })
    );
    child.on('close', (code, signal) =>
      finish({
        code,
        signal,
        stdout,
        stderr,
        error: null,
        timedOut: signal === 'SIGTERM' || signal === 'SIGKILL'
      })
    );
  });
}
