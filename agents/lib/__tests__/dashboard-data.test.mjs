import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { dashboardFacts } from '../dashboard-data.mjs';

const at = (time) => `2026-12-20T${time}:00.000Z`;
const rows = (list) => `${list.map((row) => JSON.stringify(row)).join('\n')}\n`;
const usage = (micros) => rows([{ type: 'session_usage', data: { cost: { estimated_usd_micros: micros, input_tokens: 1, output_tokens: 1 } } }]);

describe('dashboardFacts', () => {
  let runsDir;
  beforeAll(() => {
    runsDir = mkdtempSync(join(tmpdir(), 'fh-dashboard-'));
    for (const dir of ['state', 'tirion']) mkdirSync(join(runsDir, dir));
    const cycle = (time, a, b) => ({
      ts: at(time), numFailed: [a, b].filter((s) => s === 'failed').length,
      tests: [{ id: 'a', file: '/r/tests/a.test.mjs', status: a, failureMessages: [] }, { id: 'b', file: '/r/tests/b.test.mjs', status: b, failureMessages: [] }]
    });
    writeFileSync(join(runsDir, 'cycles.jsonl'), rows([cycle('05:00', 'failed', 'failed'), cycle('06:10', 'failed', 'passed'), cycle('07:00', 'passed', 'failed'), cycle('08:00', 'passed', 'passed')]));
    writeFileSync(join(runsDir, 'merges.jsonl'), rows([{ ts: at('06:30'), pr: 7, slug: 'a-1', flake: 'a', gate: 'OK', reruns: '20/20' }]));
    writeFileSync(join(runsDir, 'corrections.jsonl'), rows([{ run: at('06:00'), text: 'one' }, { run: at('05:00'), text: 'two' }]));
    writeFileSync(join(runsDir, 'state', 'a-1.json'), JSON.stringify({ flake: { id: 'a' }, sonarRounds: 1, sonarFindings: ['x: y'] }));
    writeFileSync(join(runsDir, 'tirion', 'a-1-events.jsonl'), usage(20000));
    writeFileSync(join(runsDir, 'tirion', 'a-1-a2-events.jsonl'), usage(30000));
  });
  afterAll(() => rmSync(runsDir, { recursive: true, force: true }));

  it('joins the logs of one run and leaves earlier runs out', () => {
    const facts = dashboardFacts({ runsDir, startedAt: at('06:00'), now: at('08:00') });
    expect(facts.cycles).toHaveLength(3);
    expect(facts.testRuns).toBe(6);
    expect(facts.corrections).toEqual(['one']);
    expect(facts.fixes[0]).toMatchObject({ pr: 7, kind: 'flake', usd: 0.05, sentBack: ['x: y'], held: { runs: 2, failures: 0 } });
    expect(facts.stillFlaky.map((test) => test.id)).toEqual(['b']);
  });

  it('works when nothing was logged at all', () => {
    const facts = dashboardFacts({ runsDir: join(runsDir, 'missing'), startedAt: at('06:00'), now: at('08:00') });
    expect(facts).toMatchObject({ fixes: [], refused: [], cycles: [], testRuns: 0, stillFlaky: [] });
  });
});
