import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config } from './env.mjs';

export function runSuite({ file, cwd = config.repoRoot, timeoutMs = 120000 } = {}) {
  return new Promise((resolve) => {
    const tmpDir = mkdtempSync(join(tmpdir(), 'flaky-vitest-'));
    const tmpOut = join(tmpDir, 'report.json');

    const isWin = process.platform === 'win32';
    const bin = isWin ? 'npx.cmd' : 'npx';
    const args = ['vitest', 'run', '--reporter=json', `--outputFile=${tmpOut}`];
    if (file) {
      args.push(file);
    }

    const startTime = Date.now();
    let stdout = '';
    let stderr = '';
    let settled = false;

    const child = spawn(bin, args, {
      cwd,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        CI: 'true',
        FORCE_COLOR: '0'
      }
    });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGKILL');
      } catch {}
      cleanup();
      resolve({
        ts: new Date().toISOString(),
        file: file || null,
        success: false,
        exitCode: null,
        signal: 'SIGKILL',
        durationMs: Date.now() - startTime,
        numTotal: 0,
        numPassed: 0,
        numFailed: 0,
        tests: [],
        stdoutTail: stdout.slice(-400),
        stderrTail: stderr.slice(-400),
        fatal: `Timeout after ${timeoutMs}ms`
      });
    }, timeoutMs);

    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });

    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve({
        ts: new Date().toISOString(),
        file: file || null,
        success: false,
        exitCode: null,
        signal: null,
        durationMs: Date.now() - startTime,
        numTotal: 0,
        numPassed: 0,
        numFailed: 0,
        tests: [],
        stdoutTail: stdout.slice(-400),
        stderrTail: stderr.slice(-400),
        fatal: `Spawn error: ${err.message}`
      });
    });

    child.on('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      const durationMs = Date.now() - startTime;
      let report = null;

      try {
        if (existsSync(tmpOut)) {
          const content = readFileSync(tmpOut, 'utf8');
          report = JSON.parse(content);
        }
      } catch (parseErr) {
        cleanup();
        return resolve({
          ts: new Date().toISOString(),
          file: file || null,
          success: false,
          exitCode: code,
          signal,
          durationMs,
          numTotal: 0,
          numPassed: 0,
          numFailed: 0,
          tests: [],
          stdoutTail: stdout.slice(-400),
          stderrTail: stderr.slice(-400),
          fatal: `Failed to parse JSON report: ${parseErr.message}`
        });
      }

      cleanup();

      if (!report) {
        return resolve({
          ts: new Date().toISOString(),
          file: file || null,
          success: false,
          exitCode: code,
          signal,
          durationMs,
          numTotal: 0,
          numPassed: 0,
          numFailed: 0,
          tests: [],
          stdoutTail: stdout.slice(-400),
          stderrTail: stderr.slice(-400),
          fatal: 'Vitest JSON report not found or empty'
        });
      }

      const tests = [];
      const testResults = Array.isArray(report.testResults) ? report.testResults : [];
      for (const tr of testResults) {
        const trFile = tr.name || file || '';
        const assertionResults = Array.isArray(tr.assertionResults) ? tr.assertionResults : [];
        for (const a of assertionResults) {
          const failureMessages = Array.isArray(a.failureMessages)
            ? a.failureMessages.slice(0, 3).map((x) => String(x).slice(0, 500))
            : [];
          tests.push({
            id: a.fullName || a.title || '',
            file: trFile,
            status: a.status,
            durationMs: a.duration ?? null,
            failureMessages
          });
        }
      }

      resolve({
        ts: new Date().toISOString(),
        file: file || null,
        success: report.success === true,
        exitCode: code,
        signal,
        durationMs,
        numTotal: report.numTotalTests ?? tests.length,
        numPassed: report.numPassedTests ?? 0,
        numFailed: report.numFailedTests ?? 0,
        tests,
        stdoutTail: stdout.slice(-400),
        stderrTail: stderr.slice(-400)
      });
    });

    function cleanup() {
      try {
        rmSync(tmpDir, { recursive: true, force: true });
      } catch {}
    }
  });
}

export function classifyCycles(cycles) {
  const map = new Map();
  const numCycles = cycles.length;

  for (const cycle of cycles) {
    const cycleTs = cycle.ts;
    const tests = Array.isArray(cycle.tests) ? cycle.tests : [];
    for (const t of tests) {
      if (!t || !t.id) continue;
      const id = t.id;
      let entry = map.get(id);
      if (!entry) {
        entry = {
          id,
          file: t.file || '',
          passes: 0,
          failures: 0,
          signatures: [],
          firstSeen: cycleTs,
          lastSeen: cycleTs,
          statuses: []
        };
        map.set(id, entry);
      }

      entry.lastSeen = cycleTs;
      if (t.status === 'passed') {
        entry.passes++;
        entry.statuses.push('passed');
      } else if (t.status === 'failed') {
        entry.failures++;
        entry.statuses.push('failed');
        const failMsg = t.failureMessages && t.failureMessages[0];
        if (failMsg) {
          const lines = String(failMsg).split('\n');
          const sig = lines.slice(0, 3).join(' | ').slice(0, 300);
          if (sig && !entry.signatures.includes(sig) && entry.signatures.length < 5) {
            entry.signatures.push(sig);
          }
        }
      }
    }
  }

  let totalTests = map.size;
  const flaky = [];
  const broken = [];
  let stableCount = 0;

  for (const entry of map.values()) {
    if (entry.passes > 0 && entry.failures > 0) {
      flaky.push({
        id: entry.id,
        file: entry.file,
        passes: entry.passes,
        failures: entry.failures,
        signatures: entry.signatures,
        firstSeen: entry.firstSeen,
        lastSeen: entry.lastSeen
      });
    } else if (entry.passes === 0 && entry.failures > 0) {
      if (numCycles >= 3) {
        broken.push({
          id: entry.id,
          file: entry.file,
          passes: entry.passes,
          failures: entry.failures,
          signatures: entry.signatures,
          firstSeen: entry.firstSeen,
          lastSeen: entry.lastSeen
        });
      }
    } else if (entry.passes > 0 && entry.failures === 0) {
      stableCount++;
    }
  }

  const insufficient = numCycles < 3;

  return {
    cycles: numCycles,
    totalTests,
    flaky,
    broken,
    stableCount,
    insufficient
  };
}

export async function rerunFileTimes({ file, times = config.tirion.rerunTimes, cwd, onCycle } = {}) {
  let passRuns = 0;
  let failRuns = 0;

  for (let i = 1; i <= times; i++) {
    const res = await runSuite({ file, cwd });
    if (res.success) {
      passRuns++;
    } else {
      failRuns++;
    }
    if (onCycle) {
      await onCycle(i, res);
    }
  }

  return {
    file,
    times,
    passRuns,
    failRuns,
    allPassed: failRuns === 0
  };
}

export async function runFullSuiteTimes({ times = config.tirion.suiteRerunTimes, cwd } = {}) {
  let passRuns = 0;
  let failRuns = 0;

  for (let i = 1; i <= times; i++) {
    const res = await runSuite({ cwd });
    if (res.success) {
      passRuns++;
    } else {
      failRuns++;
    }
  }

  return {
    times,
    passRuns,
    failRuns,
    allPassed: failRuns === 0
  };
}
