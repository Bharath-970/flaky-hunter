import { describe, it, expect } from 'vitest';
import { verifyFailureReason, initialOrResumedState, buildReport } from '../report.mjs';

describe('verifyFailureReason', () => {
  it('handles missing diffPolicy', () => {
    expect(verifyFailureReason({})).toBe('verification did not run');
    expect(verifyFailureReason(null)).toBe('verification did not run');
  });

  it('handles diffPolicy ok false', () => {
    expect(verifyFailureReason({ diffPolicy: { ok: false, detail: 'diff changed code outside test' } }))
      .toBe('diff changed code outside test');
    expect(verifyFailureReason({ diffPolicy: { ok: false } }))
      .toBe('verification failed');
  });

  it('handles reruns not green', () => {
    expect(verifyFailureReason({
      diffPolicy: { ok: true },
      reruns: { allPassed: false, passRuns: 18, times: 20 }
    })).toBe('reruns not green (18/20)');
    expect(verifyFailureReason({
      diffPolicy: { ok: true },
      reruns: { allPassed: false }
    })).toBe('reruns not green (0/0)');
  });

  it('handles unexpected failures', () => {
    expect(verifyFailureReason({
      diffPolicy: { ok: true },
      reruns: { allPassed: true },
      unexpectedFailures: ['testA', 'testB']
    })).toBe('unexpected suite failures: testA, testB');
  });

  it('handles missing or failed bug check', () => {
    expect(verifyFailureReason({
      diffPolicy: { ok: true },
      reruns: { allPassed: true },
      unexpectedFailures: []
    })).toBe('bug check did not run');

    expect(verifyFailureReason({
      diffPolicy: { ok: true },
      reruns: { allPassed: true },
      unexpectedFailures: [],
      bugCheck: { ok: false, reason: 'bug check failed to catch flake' }
    })).toBe('bug check failed to catch flake');

    expect(verifyFailureReason({
      diffPolicy: { ok: true },
      reruns: { allPassed: true },
      unexpectedFailures: [],
      bugCheck: { ok: false }
    })).toBe('bug check failed');
  });

  it('returns unknown reason otherwise', () => {
    expect(verifyFailureReason({
      diffPolicy: { ok: true },
      reruns: { allPassed: true },
      unexpectedFailures: [],
      bugCheck: { ok: true }
    })).toBe('verify failed for an unknown reason');
  });
});

describe('initialOrResumedState', () => {
  it('returns fresh state when saved is missing or done', () => {
    const now = '2026-03-08T12:00:00.000Z';
    const fresh1 = initialOrResumedState(null, now);
    expect(fresh1.startedAt).toBe(now);
    expect(fresh1.phase).toBe('init');

    const fresh2 = initialOrResumedState({ phase: 'done' }, now);
    expect(fresh2.startedAt).toBe(now);
    expect(fresh2.phase).toBe('init');
  });

  it('returns saved state when in-progress', () => {
    const saved = { startedAt: '2026-03-08T10:00:00.000Z', phase: 'fixing', currentFlake: 'testX' };
    expect(initialOrResumedState(saved, '2026-03-08T12:00:00.000Z')).toEqual(saved);
  });
});

describe('buildReport', () => {
  it('prints None when no fixes and excludes pre-window merges/refusals', () => {
    const startedAt = '2026-03-08T10:00:00.123456Z';
    const state = { startedAt };
    const cycles = [
      { ts: '2026-03-08T10:05:00.000Z', numFailed: 0, tests: [] }
    ];
    const merges = [
      { ts: '2026-03-08T09:30:00.000Z', flake: 'oldFlake', pr: 1 }
    ];
    const refusals = [
      { ts: '2026-03-08T08:00:00.000Z', flake: 'ancientRefusal', reason: 'timeout' }
    ];
    const events = [];
    const ledgerEntries = [];

    const { markdown, json } = buildReport({
      state,
      cycles,
      merges,
      refusals,
      events,
      ledgerEntries,
      mainGate: 'OK',
      now: '2026-03-08T11:00:00.000Z'
    });

    expect(markdown).toContain('- None. This run found nothing to fix.');
    expect(json.earlier.merges).toBe(1);
    expect(json.earlier.refusals).toBe(1);
  });

  it('reports in-window merges and refusals correctly, restarts, gaps, and still flaky', () => {
    const startedAt = '2026-03-08T10:00:00.123456Z';
    const state = { startedAt };
    const cycles = [
      { ts: '2026-03-08T10:01:00.000Z', numFailed: 1, tests: [{ id: 't1', file: 'a.test.mjs', status: 'failed' }] },
      { ts: '2026-03-08T10:11:00.000Z', numFailed: 0, tests: [{ id: 't1', file: 'a.test.mjs', status: 'passed' }] },
      { ts: '2026-03-08T10:25:00.000Z', numFailed: 1, tests: [{ id: 't1', file: 'a.test.mjs', status: 'failed' }] }
    ];
    const merges = [
      { ts: '2026-03-08T09:30:00.000Z', flake: 'oldFlake', pr: 1 },
      { ts: '2026-03-08T10:05:00.000Z', flake: 'fixedFlake', pr: 2, reruns: '20/20', gate: 'OK', sessionId: 's1' }
    ];
    const refusals = [
      { ts: '2026-03-08T10:15:00.000Z', flake: 'refusedFlake', stage: 'verify', reason: 'diffPolicy failed' }
    ];
    const events = [
      { ts: '2026-03-08T10:00:00.123456Z', event: 'overnight_start' },
      { ts: '2026-03-08T10:02:00.000Z', event: 'overnight_start' },
      { ts: '2026-03-08T10:03:00.000Z', event: 'process_error' }
    ];
    const ledgerEntries = [
      { recordedAt: '2026-03-08T10:06:00.000Z' }
    ];

    const { markdown, json } = buildReport({
      state,
      cycles,
      merges,
      refusals,
      events,
      ledgerEntries,
      mainGate: 'OK',
      now: '2026-03-08T11:00:00.000Z'
    });

    expect(markdown).toContain('fixedFlake: MERGED in PR #2');
    expect(markdown).toContain('refusedFlake: REFUSED at verify: diffPolicy failed');
    expect(markdown).toContain('Before this run');
    expect(markdown).toContain('Earlier merges: 1');
    expect(markdown).toContain('Restarts: 1');
    expect(markdown).toContain('Longest gap between cycles: 14min');
    expect(json.earlier.merges).toBe(1);
    expect(json.restarts).toBe(1);
    expect(json.ledgerEntries).toBe(1);
    expect(json.longestGapMinutes).toBe(14);
    expect(json.cyclesWithFailures).toBe(2);
  });

  it('lists a fix that died on an error as not finished, and shows corrections of this run only', () => {
    const startedAt = '2026-03-08T10:00:00.000Z';
    const { markdown, json } = buildReport({
      state: { startedAt }, cycles: [], merges: [], events: [], ledgerEntries: [], mainGate: 'OK', now: startedAt,
      refusals: [{ ts: startedAt, flake: 'stock', stage: 'verify', attempt: 1, reason: 'Model provider x stream ended', sessionId: null }],
      corrections: [{ run: startedAt, text: 'counted wrong.' }, { run: 'another', text: 'not this one.' }]
    });
    expect(markdown).toContain('- Not finished: the fix for "stock": the connection to the AI model dropped.');
    expect(markdown).toContain('- stock: NOT FINISHED: Model provider x stream ended');
    expect(markdown).toContain('- Corrected later: counted wrong.');
    expect(markdown).not.toMatch(/REFUSED|refused before|not this one/);
    expect(json.refusals).toEqual([]);
  });

  it('separates paused fixes, second tries and attempts', () => {
    const at = (m) => `2026-03-08T10:${m}:00.000Z`;
    const base = { state: { startedAt: at('00') }, cycles: [], merges: [], ledgerEntries: [], mainGate: 'OK', now: at('30') };
    const paused = buildReport({ ...base, refusals: [], events: [{ ts: at('05'), event: 'fix_deferred' }] });
    expect(paused.markdown).toContain("- None finished. Fixes were paused by the model's usage limit.");
    expect(paused.markdown).not.toContain('nothing to fix');
    const retried = buildReport({
      ...base,
      refusals: [{ ts: at('06'), flake: 'f', stage: 'verify', attempt: 1, reason: 'weak' }],
      events: [{ ts: at('06'), event: 'fix_retry' }]
    });
    expect(retried.markdown).toContain('- f: REFUSED at verify (attempt 1): weak');
    expect(retried.json).toMatchObject({ deferred: 0, retries: 1 });
  });

  it('makes endIso the later of the last cycle and last event in the window', () => {
    const startedAt = '2026-03-08T10:00:00.000Z';
    const state = { startedAt };
    const cycles = [
      { ts: '2026-03-08T10:05:00.000Z' }
    ];
    const events = [
      { ts: '2026-03-08T10:15:00.000Z', event: 'some_event' }
    ];
    const report = buildReport({
      state,
      cycles,
      merges: [],
      refusals: [],
      events,
      ledgerEntries: [],
      mainGate: 'OK',
      now: '2026-03-08T11:00:00.000Z'
    });
    expect(report.json.window.hours).toBe(0.3); // 10:00 to 10:15 is 15 mins = 0.3 hours
  });
});
