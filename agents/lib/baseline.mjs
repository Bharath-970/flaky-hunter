import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCommand } from './proc.mjs';
import { runSuite } from './vitest.mjs';

/**
 * Which of these test files also fail at HEAD, without the fix? Those are separate flakes, not
 * regressions. Runs in a throwaway copy and stops at the first failure of each file.
 */
export async function failingWithoutFix({ repoRoot, files, times = 20, run = runSuite }) {
  if (!files.length) return [];
  const dir = mkdtempSync(join(tmpdir(), 'flaky-baseline-'));
  try {
    const tar = join(dir, 'head.tar');
    const archived = await runCommand('git', ['-C', repoRoot, 'archive', '-o', tar, 'HEAD'], { cwd: repoRoot });
    const unpacked = await runCommand('tar', ['-xf', tar, '-C', dir, '--exclude', 'runs'], { cwd: dir });
    if (archived.code !== 0 || unpacked.code !== 0) return [];
    symlinkSync(join(repoRoot, 'node_modules'), join(dir, 'node_modules'));
    const failing = [];
    for (const file of files) {
      for (let i = 0; i < times; i++) {
        const result = await run({ file, cwd: dir });
        // Only real test failures count: a crashed or empty run proves nothing.
        if (result.numFailed > 0) {
          failing.push(file);
          break;
        }
      }
    }
    return failing;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
