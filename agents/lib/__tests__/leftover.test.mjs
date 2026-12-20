import { describe, it, expect, vi } from 'vitest';
import { stopLeftover } from '../leftover.mjs';
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('stopLeftover', () => {
  it('returns false when pidFile is missing', async () => {
    const res = await stopLeftover({ pidFile: undefined });
    expect(res).toBe(false);
  });

  it('returns false when file does not exist', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'leftover-'));
    const pidFile = join(dir, 'pid.json');
    const res = await stopLeftover({ pidFile });
    expect(res).toBe(false);
    rmSync(dir, { recursive: true, force: true });
  });

  it('returns false and deletes file on broken JSON', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'leftover-'));
    const pidFile = join(dir, 'pid.json');
    writeFileSync(pidFile, 'not-json');
    const run = vi.fn();
    const res = await stopLeftover({ pidFile, run });
    expect(res).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(existsSync(pidFile)).toBe(false);
    rmSync(dir, { recursive: true, force: true });
  });

  it('returns false and deletes file on invalid pid (<= 1 or not integer)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'leftover-'));
    const pidFile = join(dir, 'pid.json');
    writeFileSync(pidFile, JSON.stringify({ pid: 1 }));
    const run = vi.fn();
    const res = await stopLeftover({ pidFile, run });
    expect(res).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(existsSync(pidFile)).toBe(false);
    rmSync(dir, { recursive: true, force: true });
  });

  it('signals Tirion process when running, waits, and deletes pid file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'leftover-'));
    const pidFile = join(dir, 'pid.json');
    writeFileSync(pidFile, JSON.stringify({ pid: 12345 }));

    const run = vi.fn().mockResolvedValue({ stdout: 'node tirion --prompt foo' });
    const kill = vi.fn();
    const wait = vi.fn().mockResolvedValue();

    const res = await stopLeftover({ pidFile, run, kill, wait });
    expect(res).toBe(true);
    expect(run).toHaveBeenCalledWith('ps', ['-p', '12345', '-o', 'command='], {});
    expect(kill).toHaveBeenCalledWith(12345, 'SIGTERM');
    expect(wait).toHaveBeenCalledWith(2000);
    expect(kill).toHaveBeenCalledWith(12345, 'SIGKILL');
    expect(existsSync(pidFile)).toBe(false);
    rmSync(dir, { recursive: true, force: true });
  });

  it('does not signal when pid command is not Tirion (pid reused)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'leftover-'));
    const pidFile = join(dir, 'pid.json');
    writeFileSync(pidFile, JSON.stringify({ pid: 12345 }));

    const run = vi.fn().mockResolvedValue({ stdout: '/bin/bash' });
    const kill = vi.fn();
    const wait = vi.fn();

    const res = await stopLeftover({ pidFile, run, kill, wait });
    expect(res).toBe(false);
    expect(run).toHaveBeenCalledWith('ps', ['-p', '12345', '-o', 'command='], {});
    expect(kill).not.toHaveBeenCalled();
    expect(existsSync(pidFile)).toBe(false);
    rmSync(dir, { recursive: true, force: true });
  });

  it('returns false when process is already gone (ps output empty)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'leftover-'));
    const pidFile = join(dir, 'pid.json');
    writeFileSync(pidFile, JSON.stringify({ pid: 12345 }));

    const run = vi.fn().mockResolvedValue({ stdout: '' });
    const kill = vi.fn();
    const wait = vi.fn();

    const res = await stopLeftover({ pidFile, run, kill, wait });
    expect(res).toBe(false);
    expect(kill).not.toHaveBeenCalled();
    expect(existsSync(pidFile)).toBe(false);
    rmSync(dir, { recursive: true, force: true });
  });
});
