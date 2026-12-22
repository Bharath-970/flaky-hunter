import { describe, it, expect } from 'vitest';
import { pickIssue, issueDiffPolicy, issueStillOpen } from '../sonar-jobs.mjs';

describe('sonar-jobs', () => {
  describe('pickIssue', () => {
    it('picks qualifying issues in severity order and breaks ties by key', () => {
      const issues = [
        { key: 'B2', severity: 'MAJOR', type: 'CODE_SMELL', rule: 'rule-b', component: 'proj:agents/b.mjs', line: 10, message: 'msg b' },
        { key: 'A1', severity: 'BLOCKER', type: 'CODE_SMELL', rule: 'rule-a', component: 'proj:agents/a.mjs', line: 1, message: 'msg a' },
        { key: 'A2', severity: 'BLOCKER', type: 'CODE_SMELL', rule: 'rule-a2', component: 'proj:agents/a2.mjs', line: 5, message: 'msg a2' },
      ];
      const job = pickIssue({ issues, known: [] });
      expect(job).toEqual({
        kind: 'issue',
        id: 'rule-a in agents/a.mjs',
        key: 'A1',
        rule: 'rule-a',
        line: 1,
        message: 'msg a',
        file: 'agents/a.mjs',
        signatures: ['msg a'],
        passes: 0,
        failures: 0
      });
    });

    it('filters out non-CODE_SMELL/BUG, non-.mjs, outside agents/src, __tests__, and known issues', () => {
      const issues = [
        { key: 'X1', severity: 'BLOCKER', type: 'VULNERABILITY', rule: 'r-vuln', component: 'proj:agents/x.mjs', line: 1, message: 'vuln' },
        { key: 'X2', severity: 'BLOCKER', type: 'CODE_SMELL', rule: 'r-js', component: 'proj:agents/x.js', line: 1, message: 'js' },
        { key: 'X3', severity: 'BLOCKER', type: 'CODE_SMELL', rule: 'r-ext', component: 'proj:other/x.mjs', line: 1, message: 'ext' },
        { key: 'X4', severity: 'BLOCKER', type: 'CODE_SMELL', rule: 'r-test', component: 'proj:agents/__tests__/x.mjs', line: 1, message: 'test' },
        { key: 'X5', severity: 'BLOCKER', type: 'CODE_SMELL', rule: 'r-known', component: 'proj:agents/known.mjs', line: 1, message: 'known' },
        { key: 'OK1', severity: 'MAJOR', type: 'BUG', rule: 'r-ok', component: 'proj:src/ok.mjs', line: 10, message: 'ok bug' }
      ];
      const job = pickIssue({ issues, known: ['r-known in agents/known.mjs'] });
      expect(job.rule).toBe('r-ok');
    });

    it('returns null if no issues qualify', () => {
      expect(pickIssue({ issues: [], known: [] })).toBeNull();
      expect(pickIssue({ issues: null, known: [] })).toBeNull();
    });
  });

  describe('issueDiffPolicy', () => {
    it('fails when no changes were made', () => {
      const res = issueDiffPolicy({ changedFiles: [], file: 'agents/foo.mjs', diff: '' });
      expect(res.ok).toBe(false);
      expect(res.detail).toContain('no change was made');
    });

    it('fails when unrelated files changed', () => {
      const res = issueDiffPolicy({ changedFiles: ['agents/foo.mjs', 'agents/bar.mjs'], file: 'agents/foo.mjs', diff: '' });
      expect(res.ok).toBe(false);
      expect(res.detail).toContain('unrelated change');
    });

    it('detects weakened checks with NOSONAR, eslint-disable, @ts-ignore (case-insensitive) in added lines', () => {
      const diffs = [
        '+ // NOSONAR',
        '+ /* nosonar */',
        '+ // eslint-disable-line',
        '+ // @TS-IGNORE'
      ];
      for (const diff of diffs) {
        const res = issueDiffPolicy({ changedFiles: ['agents/foo.mjs'], file: 'agents/foo.mjs', diff });
        expect(res.ok).toBe(false);
        expect(res.weakened).toBe(true);
        expect(res.detail).toContain('silenced');
      }
    });

    it('allows header line +++ and removed lines containing nosonar', () => {
      const diff = '+++ b/agents/foo.mjs\n- // nosonar was here\n+ const x = 1;';
      const res = issueDiffPolicy({ changedFiles: ['agents/foo.mjs'], file: 'agents/foo.mjs', diff });
      expect(res.ok).toBe(true);
      expect(res.weakened).toBe(false);
    });
  });

  describe('issueStillOpen', () => {
    it('returns true if an issue with same rule and file exists', () => {
      const issues = [{ rule: 'r1', component: 'proj:agents/foo.mjs' }];
      const job = { rule: 'r1', file: 'agents/foo.mjs' };
      expect(issueStillOpen({ issues, job })).toBe(true);
    });

    it('returns false otherwise', () => {
      const issues = [{ rule: 'r2', component: 'proj:agents/foo.mjs' }];
      const job = { rule: 'r1', file: 'agents/foo.mjs' };
      expect(issueStillOpen({ issues, job })).toBe(false);
    });
  });
});
