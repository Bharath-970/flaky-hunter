import { describe, it, expect } from 'vitest';
import { renderDashboard } from '../dashboard.mjs';
import { dashboardBrief, refusalText } from '../dashboard-text.mjs';

const fix = (over = {}) => ({
  kind: 'flake', flake: 'queue keeps order', pr: 18, gate: 'OK', reruns: '20/20', passes: 1, failures: 11, cause: 'race-ordering',
  evidence: null, bugsCaught: 3, bugsTotal: 3, patch: 'diff --git a/x b/x\n@@ -1 +1 @@\n-old\n+good line', mergedAt: '2026-12-20T07:00:00.000Z',
  minutes: 2.9, attempts: 2, usd: 0.04, held: { runs: 158, failures: 0 }, sentBack: [], sentBackFailed: null, ...over
});
const refusal = { flake: 'queue keeps order', reason: 'fix no longer catches: pay:reverse', patch: '+results.sort()', mergedLater: true };
const night = (over = {}) => ({
  start: '2026-12-20T06:00:00.000Z', end: '2026-12-20T12:00:00.000Z', hours: 6, testRuns: 1200, greenAtEnd: 2, pauses: 0, errors: 0, usd: 0.14,
  cycles: [{ ts: '2026-12-20T06:10:00.000Z', failed: 2 }, { ts: '2026-12-20T08:00:00.000Z', failed: 0 }, { ts: '2026-12-20T12:00:00.000Z', failed: 0 }],
  fixes: [fix()], refused: [refusal], restarts: [], stillFlaky: [], ...over
});
const options = { repoUrl: 'https://example.test/repo', timeZone: 'UTC' };
const page = (over, more) => renderDashboard(night(over), { ...options, ...more });

describe('dashboard', () => {
  it('leads with what happened and shows the refused fix next to the merged one', () => {
    const html = page();
    expect(html).toContain('<h1>1 flaky test fixed. 1 bad fix refused.</h1>');
    expect(html).toContain('It would have hidden a real bug.');
    expect(html.indexOf('+results.sort()')).toBeLessThan(html.indexOf('+good line'));
    expect(html).toContain('This one caught 3 of 3 deliberate bugs.');
  });

  it('draws one bar per suite run and says whether fixes held', () => {
    const html = page();
    expect(html.match(/<i class="(?:ok|red)"/g)).toHaveLength(3);
    expect(html).toContain('The crew ran it 158 more times before the run ended, with no failures.');
    expect(page({ fixes: [fix({ held: { runs: 9, failures: 2 } })] })).toContain('It failed 2 of 9 later runs');
  });

  it('escapes everything that comes from tests, diffs and the model', () => {
    const bad = '<img src=x onerror=alert(1)>';
    const html = page(
      { fixes: [fix({ flake: bad, evidence: bad, patch: `+${bad}`, sentBack: [bad] })], refused: [{ ...refusal, flake: bad, reason: bad }], stillFlaky: [{ id: bad, passes: 1, failures: 1 }] },
      { note: bad }
    );
    expect(html).not.toContain('<img');
  });

  it('says so when a test was made flaky on purpose', () => {
    expect(page({}, { planted: ['queue keeps order'] })).toContain('Made flaky on purpose to test the crew.');
    expect(page()).not.toContain('on purpose to test the crew');
  });

  it('shows Sonar issues and fixes that SonarQube sent back', () => {
    const issue = fix({ kind: 'issue', flake: 'javascript:S1 in agents/lib/a.mjs', message: 'Simplify this.', sentBack: [] });
    const html = page({ fixes: [issue, fix({ sentBack: ['tests/a.mjs:3 S2: unused'] })], refused: [] });
    expect(html).toContain('1 flaky test fixed. 1 Sonar issue fixed.');
    expect(html).toContain('issue gone');
    expect(html).toContain('the merged version is the repaired one');
  });

  it('is honest about a quiet night and about trouble', () => {
    const quiet = page({ fixes: [], refused: [] });
    expect(quiet).toContain('Nothing needed fixing. 3 suite runs checked.');
    expect(quiet).toContain('No crashes, no errors, no usage limits.');
    const restart = { stoppedAt: '2026-12-20T07:01:00.000Z', startedAt: '2026-12-20T07:03:00.000Z', flake: 'x', step: 4, steps: 6 };
    const rough = page({ restarts: [restart], errors: 1, pauses: 2, stillFlaky: [{ id: 'cache', passes: 3, failures: 2 }] });
    expect(rough).toContain('stopped at 07:01 and was started again at 07:03');
    expect(rough).toContain('at step 4 of 6');
    expect(rough).toContain('2 of the last 5 runs');
    expect(rough).toContain('1 step failed with an error and did not lead to a merge.');
    const unfinished = [{ flake: 'stock', reason: 'Model provider x stream ended' }, { flake: 'ids', reason: 'boom' }];
    const dropped = page({ errors: 4, retriedErrors: 2, unfinished, corrections: ['the first version was wrong.'] });
    expect(dropped).toContain('never finished: the connection to the AI model dropped.');
    expect(dropped).toContain('an error stopped it (boom).');
    expect(dropped).toContain('2 steps failed with an error and had to be done again.');
    expect(dropped).toContain('Corrected later: the first version was wrong.');
    expect(dropped).not.toContain('did not lead to a merge');
  });

  it('says in plain words that a fix touched the wrong file', () => {
    expect(refusalText('unrelated change: a.mjs')).toBe('It also changed a file that has nothing to do with the job (a.mjs).');
  });

  it('gives the Reporter agent the refusal and the planted tests in its brief', () => {
    const brief = dashboardBrief(night(), { timeZone: 'UTC', planted: ['queue keeps order'] });
    expect(brief).toContain('from 06:00 to 12:00, 6 hours');
    expect(brief).toContain('A later version was good and was merged.');
    expect(brief).toContain('1 test had been made flaky on purpose to test the crew. The crew fixed 1 of those 1.');
  });
});
