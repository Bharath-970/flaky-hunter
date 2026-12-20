import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as gitgh from '../gitgh.mjs';
import * as proc from '../proc.mjs';

vi.mock('../proc.mjs', () => ({
  runCommand: vi.fn(),
}));

describe('gitgh helpers (task 12)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('commitStaged', () => {
    it('returns false when nothing is staged', async () => {
      vi.mocked(proc.runCommand).mockResolvedValueOnce({
        stdout: '',
        stderr: '',
        code: 0,
      });

      const res = await gitgh.commitStaged('my commit', '/repo');
      expect(res).toBe(false);
      expect(proc.runCommand).toHaveBeenCalledTimes(1);
      expect(proc.runCommand).toHaveBeenCalledWith(
        'git',
        ['diff', '--cached', '--name-only'],
        expect.any(Object)
      );
    });

    it('commits and returns true when something is staged', async () => {
      vi.mocked(proc.runCommand)
        .mockResolvedValueOnce({
          stdout: 'some-file.js\n',
          stderr: '',
          code: 0,
        })
        .mockResolvedValueOnce({
          stdout: '',
          stderr: '',
          code: 0,
        });

      const res = await gitgh.commitStaged('my commit', '/repo');
      expect(res).toBe(true);
      expect(proc.runCommand).toHaveBeenCalledTimes(2);
      expect(proc.runCommand).toHaveBeenNthCalledWith(
        1,
        'git',
        ['diff', '--cached', '--name-only'],
        expect.any(Object)
      );
      expect(proc.runCommand).toHaveBeenNthCalledWith(
        2,
        'git',
        ['commit', '-m', 'my commit'],
        expect.any(Object)
      );
    });
  });

  describe('findPr', () => {
    it('returns parsed PR json when found', async () => {
      vi.mocked(proc.runCommand).mockResolvedValueOnce({
        stdout: JSON.stringify([{ number: 42, state: 'OPEN' }]),
        stderr: '',
        code: 0,
      });

      const pr = await gitgh.findPr('feat/branch', '/repo');
      expect(pr).toEqual({ number: 42, state: 'OPEN' });
      expect(proc.runCommand).toHaveBeenCalledWith(
        'gh',
        ['pr', 'list', '--head', 'feat/branch', '--state', 'all', '--limit', '1', '--json', 'number,state'],
        expect.any(Object)
      );
    });

    it('returns null when list is empty', async () => {
      vi.mocked(proc.runCommand).mockResolvedValueOnce({
        stdout: '[]',
        stderr: '',
        code: 0,
      });

      const pr = await gitgh.findPr('feat/branch', '/repo');
      expect(pr).toBeNull();
    });
  });

  describe('ensureOnBranch', () => {
    it('does nothing when already on branch', async () => {
      vi.mocked(proc.runCommand).mockResolvedValueOnce({
        stdout: 'feat/branch\n',
        stderr: '',
        code: 0,
      });

      await gitgh.ensureOnBranch('feat/branch', '/repo');
      expect(proc.runCommand).toHaveBeenCalledTimes(1);
      expect(proc.runCommand).toHaveBeenCalledWith(
        'git',
        ['branch', '--show-current'],
        expect.any(Object)
      );
    });

    it('checkouts branch when on another branch', async () => {
      vi.mocked(proc.runCommand)
        .mockResolvedValueOnce({
          stdout: 'main\n',
          stderr: '',
          code: 0,
        })
        .mockResolvedValueOnce({
          stdout: '',
          stderr: '',
          code: 0,
        });

      await gitgh.ensureOnBranch('feat/branch', '/repo');
      expect(proc.runCommand).toHaveBeenCalledTimes(2);
      expect(proc.runCommand).toHaveBeenNthCalledWith(
        1,
        'git',
        ['branch', '--show-current'],
        expect.any(Object)
      );
      expect(proc.runCommand).toHaveBeenNthCalledWith(
        2,
        'git',
        ['checkout', 'feat/branch'],
        expect.any(Object)
      );
    });
  });

  describe('error handling', () => {
    it('throws when command fails', async () => {
      vi.mocked(proc.runCommand).mockRejectedValueOnce(new Error('git error'));

      await expect(gitgh.commitStaged('msg', '/repo')).rejects.toThrow('git error');
    });
  });
});
