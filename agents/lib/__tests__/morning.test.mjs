import { describe, it, expect } from 'vitest';
import { morningSummary } from '../morning.mjs';

describe('morningSummary', () => {
  it('handles UTC timezone, merges, refusal later merged, restarts with resumed, restart without resumed, no merges, gate not OK, still flaky', () => {
    const startedAt = '2026-03-08T08:00:00.000Z';
    const endIso = '2026-03-08T12:00:00.000Z';
    const hours = 4.0;
    const timeZone = 'UTC';

    // 1. Merges and Refusals with a refusal later merged
    const merges = [
      { flake: 'testA', pr: 123, gate: 'OK' },
      { flake: 'testB', pr: 124, gate: 'OK' }
    ];
    const refusals = [
      { flake: 'testB', reason: 'verify failed: diffPolicy failed' },
      { flake: 'testC', reason: 'timeout' }
    ];

    // 2. Events for restarts
    const events = [
      { ts: '2026-03-08T08:00:00.000Z', event: 'overnight_start' },
      { ts: '2026-03-08T09:30:00.000Z', event: 'process_error' },
      { ts: '2026-03-08T09:35:00.000Z', event: 'overnight_start' },
      { ts: '2026-03-08T09:36:00.000Z', event: 'resumed', flake: 'testX', step: 2, steps: 5 },
      { ts: '2026-03-08T11:00:00.000Z', event: 'stopped_clean' },
      { ts: '2026-03-08T11:05:00.000Z', event: 'overnight_start' }
    ];

    const deferred = 2;
    const cycles = 180;
    const stillFlaky = [
      { id: 'testD', file: 'd.test.mjs' }
    ];

    const lines = morningSummary({
      startedAt,
      endIso,
      hours,
      cycles,
      merges,
      refusals,
      deferred,
      stillFlaky,
      events,
      timeZone
    });

    const text = lines.join('\n');
    expect(text).toContain('Good morning. Here is what happened while you were away (08:00 to 12:00, 4h).');
    expect(text).toContain('- 2 flaky tests fixed and merged: testA (#123), testB (#124).');
    expect(text).toContain('- 2 bad fixes refused before merging:');
    expect(text).toContain('  - testB: diffPolicy failed. A later try was merged.');
    expect(text).toContain('  - testC: timeout');
    expect(text).toContain('- 09:30: the process stopped. 09:35: started again and picked up testX from step 2 of 5.');
    expect(text).toContain('- 11:00: the process stopped. 11:05: started again.');
    expect(text).toContain("- The model's usage limit paused fixing 2 times.");
    expect(text).toContain('- SonarQube quality gate: passed on all 2 merged PRs.');
    expect(text).toContain('- Test suite checked 180 times.');
    expect(text).toContain('- Needs you: 1 test still flaky: testD.');
  });

  it('handles single bad fix, single limit pause, single test suite check, single still flaky, and single merge gate phrasing', () => {
    const startedAt = '2026-03-08T01:00:00.000Z';
    const endIso = '2026-03-08T02:00:00.000Z';
    const hours = 1.0;
    const timeZone = 'UTC';

    const merges = [
      { flake: 'testOnly', pr: 99, gate: 'OK' }
    ];
    const refusals = [
      { flake: 'testRefuse', reason: 'verify failed: error' }
    ];
    const events = [];
    const deferred = 1;
    const cycles = 1;
    const stillFlaky = [
      { id: 'testOne' }
    ];

    const lines = morningSummary({
      startedAt,
      endIso,
      hours,
      cycles,
      merges,
      refusals,
      deferred,
      stillFlaky,
      events,
      timeZone
    });

    const text = lines.join('\n');
    expect(text).toContain('- 1 flaky test fixed and merged: testOnly (#99).');
    expect(text).toContain('- 1 bad fix refused before merging:');
    expect(text).toContain('  - testRefuse: error');
    expect(text).toContain("- The model's usage limit paused fixing 1 time.");
    expect(text).toContain('- SonarQube quality gate: passed on the merged PR.');
    expect(text).toContain('- Test suite checked 1 time.');
    expect(text).toContain('- Needs you: 1 test still flaky: testOne.');

    // Without a PR number leave out the brackets
    const linesNoPr = morningSummary({
      startedAt,
      endIso,
      hours,
      cycles: 3,
      merges: [{ flake: 'testNoPr', gate: 'ERROR' }],
      refusals: [],
      deferred: 0,
      stillFlaky: [],
      events: [],
      timeZone
    });
    expect(linesNoPr.join('\n')).toContain('- 1 flaky test fixed and merged: testNoPr.');

    // Also test with no merges at all
    const linesNoMerges = morningSummary({
      startedAt,
      endIso,
      hours,
      cycles: 3,
      merges: [],
      refusals: [],
      deferred: 0,
      stillFlaky: [],
      events: [],
      timeZone
    });
    expect(linesNoMerges.join('\n')).toContain('- No flaky tests fixed.');
  });
});

describe('SonarQube issues in the summary', () => {
  it('counts them apart from flaky tests', () => {
    const merges = [{ flake: 'a', pr: 1, gate: 'OK' }, { flake: 'S1 in agents/lib/a.mjs', kind: 'issue', pr: 2, gate: 'OK' }];
    const text = morningSummary({ startedAt: '2026-03-08T08:00:00.000Z', endIso: '2026-03-08T09:00:00.000Z', hours: 1, cycles: 3, merges, refusals: [], events: [], timeZone: 'UTC' }).join('\n');
    expect(text).toContain('- 1 flaky test fixed and merged: a (#1).');
    expect(text).toContain("- 1 SonarQube issue in the crew's own code fixed and merged: S1 in agents/lib/a.mjs (#2).");
  });
});
