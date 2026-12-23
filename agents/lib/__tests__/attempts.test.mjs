import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { attemptName, nextAttemptState, setAsideEdits, shouldRetry, stoppedBeforeChecks } from '../attempts.mjs';

const rejected = { attempts: 1, verifyOk: false, diffPolicy: { ok: true }, rateLimit: null };

describe('attempts', () => {
  it('names attempts', () => {
    expect([undefined, 1, 2].map((n) => attemptName('race-x', n))).toEqual(['race-x', 'race-x', 'race-x-a2']);
  });

  it('retries only verified rejections with tries left', () => {
    expect(shouldRetry(rejected, 2)).toBe(true);
    expect(shouldRetry({ ...rejected, attempts: 2 }, 2)).toBe(false);
    expect(shouldRetry({ ...rejected, verifyOk: true }, 2)).toBe(false);
    expect(shouldRetry({ ...rejected, diffPolicy: null }, 2)).toBe(false);
    expect(shouldRetry({ ...rejected, rateLimit: { daily: true } }, 2)).toBe(false);
  });

  it('knows an error before the checks from a refused fix', () => {
    const runError = 'Model provider x stream ended';
    expect(stoppedBeforeChecks({ after: { verifyOk: false }, runError })).toBe(true);
    expect(stoppedBeforeChecks({ after: rejected, runError })).toBe(false);
    expect(stoppedBeforeChecks({ after: { verifyOk: true }, runError })).toBe(false);
    expect(stoppedBeforeChecks({ after: { verifyOk: false }, runError: null })).toBe(false);
  });

  it('builds a clean next attempt without changing the old state', () => {
    const before = { ...rejected, sessionId: 's1', bugCheck: { ok: false } };
    const next = nextAttemptState(before, 'why', 'x'.repeat(5000));
    expect(next).toMatchObject({ attempts: 2, phase: 'started', sessionId: null, diffPolicy: null, bugCheck: null });
    expect(next.rejection.reason).toBe('why');
    expect(next.rejection.patch).toHaveLength(4000);
    expect(before.attempts).toBe(1);
  });

  it('sets edits aside in the given repo and loses nothing', async () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'fh-attempts-'));
    // -C pins every command to the temp repo, whatever the working directory is.
    const git = (...args) => execFileSync('git', ['-C', repoRoot, ...args], { encoding: 'utf8' });
    for (const dir of ['tests', 'src']) mkdirSync(join(repoRoot, dir));
    writeFileSync(join(repoRoot, 'tests/a.txt'), 'old\n');
    writeFileSync(join(repoRoot, 'src/b.txt'), 'old\n');
    writeFileSync(join(repoRoot, 'README.md'), 'old\n');
    git('init', '-q');
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'init');
    writeFileSync(join(repoRoot, 'tests/a.txt'), 'new\n');
    writeFileSync(join(repoRoot, 'README.md'), 'mine\n');
    writeFileSync(join(repoRoot, 'tests/extra file.txt'), 'extra\n');

    const outDir = mkdtempSync(join(tmpdir(), 'fh-rejected-'));
    const patch = await setAsideEdits({ repoRoot, outDir, name: 'x' });

    expect(patch).toContain('+new');
    expect(readFileSync(join(outDir, 'x.patch'), 'utf8')).toBe(patch);
    expect(readFileSync(join(repoRoot, 'tests/a.txt'), 'utf8')).toBe('old\n');
    expect(existsSync(join(repoRoot, 'tests/extra file.txt'))).toBe(false);
    expect(readFileSync(join(outDir, 'x/tests/extra file.txt'), 'utf8')).toBe('extra\n');
    expect(readFileSync(join(repoRoot, 'README.md'), 'utf8')).toBe('mine\n');
  }, 30000);

  it('refuses to run without a repo', async () => {
    await expect(setAsideEdits({ outDir: tmpdir(), name: 'x' })).rejects.toThrow(/repoRoot/);
  });
});
