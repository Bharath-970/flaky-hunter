import { describe, it, expect } from 'vitest';
import { heldUp } from '../after-fix.mjs';

describe('heldUp', () => {
  it('handles a fix that held (all passed after merge)', () => {
    const cycles = [
      { ts: '2026-12-20T07:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'failed' }] }, // before merge
      { ts: '2026-12-20T08:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'passed' }] }, // after merge
      { ts: '2026-12-20T09:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'passed' }] }  // after merge
    ];
    const result = heldUp({
      cycles,
      flake: 'test1',
      mergedAt: '2026-12-20T07:30:00.000Z'
    });
    expect(result).toEqual({
      runs: 2,
      failures: 0,
      firstFailureAt: null
    });
  });

  it('handles a fix that failed again later', () => {
    const cycles = [
      { ts: '2026-12-20T08:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'passed' }] },
      { ts: '2026-12-20T09:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'failed' }] },
      { ts: '2026-12-20T10:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'failed' }] }
    ];
    const result = heldUp({
      cycles,
      flake: 'test1',
      mergedAt: '2026-12-20T07:30:00.000Z'
    });
    expect(result).toEqual({
      runs: 3,
      failures: 2,
      firstFailureAt: '2026-12-20T09:00:00.000Z'
    });
  });

  it('ignores results before the merge and after until', () => {
    const cycles = [
      { ts: '2026-12-20T07:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'failed' }] }, // before mergedAt
      { ts: '2026-12-20T08:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'passed' }] }, // valid
      { ts: '2026-12-20T09:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'failed' }] }, // valid (first failure)
      { ts: '2026-12-20T10:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'passed' }] }  // after until
    ];
    const result = heldUp({
      cycles,
      flake: 'test1',
      mergedAt: '2026-12-20T07:30:00.000Z',
      until: '2026-12-20T09:30:00.000Z'
    });
    expect(result).toEqual({
      runs: 2,
      failures: 1,
      firstFailureAt: '2026-12-20T09:00:00.000Z'
    });
  });

  it('ignores other tests and cycles without tests or skipped results', () => {
    const cycles = [
      { ts: '2026-12-20T08:00:00.000Z' }, // no tests
      { ts: '2026-12-20T08:30:00.000Z', tests: null }, // tests not array
      { ts: '2026-12-20T09:00:00.000Z', tests: [{ id: 'other', file: 'b.test.mjs', status: 'failed' }] }, // other test
      { ts: '2026-12-20T09:30:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'skipped' }] }, // skipped
      { ts: '2026-12-20T10:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'passed' }] } // valid
    ];
    const result = heldUp({
      cycles,
      flake: 'test1',
      mergedAt: '2026-12-20T07:30:00.000Z'
    });
    expect(result).toEqual({
      runs: 1,
      failures: 0,
      firstFailureAt: null
    });
  });

  it('handles no later cycles (0 runs)', () => {
    const cycles = [
      { ts: '2026-12-20T07:00:00.000Z', tests: [{ id: 'test1', file: 'a.test.mjs', status: 'passed' }] }
    ];
    const result = heldUp({
      cycles,
      flake: 'test1',
      mergedAt: '2026-12-20T08:00:00.000Z'
    });
    expect(result).toEqual({
      runs: 0,
      failures: 0,
      firstFailureAt: null
    });
  });

  it('handles invalid cycles parameter gracefully', () => {
    const result = heldUp({
      cycles: null,
      flake: 'test1',
      mergedAt: '2026-12-20T07:30:00.000Z'
    });
    expect(result).toEqual({
      runs: 0,
      failures: 0,
      firstFailureAt: null
    });
  });
});
