import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { failingWithoutFix } from '../baseline.mjs';

function makeRepo() {
  const repoRoot = mkdtempSync(join(tmpdir(), 'fh-baseline-'));
  const git = (...args) => execFileSync('git', ['-C', repoRoot, ...args]);
  mkdirSync(join(repoRoot, 'tests'));
  mkdirSync(join(repoRoot, 'node_modules'));
  writeFileSync(join(repoRoot, 'tests/a.test.mjs'), 'original');
  git('init', '-q');
  git('add', 'tests');
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'init');
  writeFileSync(join(repoRoot, 'tests/a.test.mjs'), 'edited');
  return repoRoot;
}

describe('failingWithoutFix', () => {
  it('reports only files that fail at HEAD and leaves the repo alone', async () => {
    const repoRoot = makeRepo();
    const calls = { 'flaky.mjs': 0, 'stable.mjs': 0, 'crash.mjs': 0 };
    let sandbox;
    const run = async ({ file, cwd }) => {
      sandbox = cwd;
      expect(readFileSync(join(cwd, 'tests/a.test.mjs'), 'utf8')).toBe('original');
      calls[file] += 1;
      if (file === 'crash.mjs') return { numFailed: 0, success: false, fatal: 'no report' };
      return { numFailed: file === 'flaky.mjs' && calls[file] === 3 ? 1 : 0 };
    };
    const failing = await failingWithoutFix({ repoRoot, files: Object.keys(calls), times: 5, run });
    expect(failing).toEqual(['flaky.mjs']);
    expect(calls).toEqual({ 'flaky.mjs': 3, 'stable.mjs': 5, 'crash.mjs': 5 });
    expect(existsSync(sandbox)).toBe(false);
    expect(readFileSync(join(repoRoot, 'tests/a.test.mjs'), 'utf8')).toBe('edited');
  }, 30000);

  it('does nothing without files', async () => {
    expect(await failingWithoutFix({ repoRoot: '/nowhere', files: [] })).toEqual([]);
  });
});
