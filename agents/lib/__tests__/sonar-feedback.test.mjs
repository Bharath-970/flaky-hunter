import { describe, it, expect } from 'vitest';
import {
  needsSonarFix,
  sonarFindings,
  sonarReason,
  sonarRetryState
} from '../sonar-feedback.mjs';

describe('sonar-feedback', () => {
  describe('needsSonarFix', () => {
    it('returns true when gate status is ERROR', () => {
      expect(
        needsSonarFix({ gate: { status: 'ERROR' }, issues: { total: 0 } })
      ).toBe(true);
    });

    it('returns true when gate is OK but there are open issues', () => {
      expect(
        needsSonarFix({
          gate: { status: 'OK' },
          issues: { total: 1, issues: [{ message: 'bug' }] }
        })
      ).toBe(true);
    });

    it('returns false when gate is OK and no issues', () => {
      expect(
        needsSonarFix({
          gate: { status: 'OK' },
          issues: { total: 0, issues: [] }
        })
      ).toBe(false);
    });

    it('returns false when rounds >= maxRounds', () => {
      expect(
        needsSonarFix({
          gate: { status: 'ERROR' },
          issues: { total: 1 },
          rounds: 1,
          maxRounds: 1
        })
      ).toBe(false);
    });

    it('returns false when gate status is NONE or TIMEOUT', () => {
      expect(
        needsSonarFix({
          gate: { status: 'NONE' },
          issues: { total: 5, issues: [{ message: 'bug' }] }
        })
      ).toBe(false);

      expect(
        needsSonarFix({
          gate: { status: 'TIMEOUT' },
          issues: { total: 5, issues: [{ message: 'bug' }] }
        })
      ).toBe(false);
    });

    it('handles null or missing input gracefully', () => {
      expect(needsSonarFix({ gate: null, issues: null })).toBe(false);
    });
  });

  describe('sonarFindings', () => {
    it('extracts conditions not OK and issues', () => {
      const gate = {
        conditions: [
          { status: 'OK', metricKey: 'coverage', actualValue: '90', errorThreshold: '80' },
          { status: 'ERROR', metricKey: 'bugs', actualValue: '5', errorThreshold: '0' }
        ]
      };
      const issues = {
        issues: [
          {
            component: 'my-project:src/foo.js',
            line: 42,
            rule: 'javascript:S123',
            message: 'Fix this bug'
          },
          {
            component: 'my-project:src/bar.js',
            rule: 'javascript:S456',
            message: 'Line-less issue'
          }
        ]
      };

      const findings = sonarFindings({ gate, issues });
      expect(findings).toEqual([
        'bugs: 5, the limit is 0',
        'src/foo.js:42 javascript:S123: Fix this bug',
        'src/bar.js javascript:S456: Line-less issue'
      ]);
    });

    it('limits issues to at most 10', () => {
      const issueList = [];
      for (let i = 0; i < 15; i++) {
        issueList.push({
          component: `proj:file${i}.js`,
          line: i + 1,
          rule: 'rule:1',
          message: `msg ${i}`
        });
      }
      const findings = sonarFindings({ gate: null, issues: { issues: issueList } });
      expect(findings.length).toBe(10);
      expect(findings[9]).toBe('file9.js:10 rule:1: msg 9');
    });

    it('cuts messages to 200 characters and replaces line breaks with spaces', () => {
      const longMessage = 'Line 1\nLine 2 ' + 'a'.repeat(300);
      const issues = {
        issues: [
          {
            component: 'proj:test.js',
            line: 10,
            rule: 'r:1',
            message: longMessage
          }
        ]
      };
      const findings = sonarFindings({ gate: null, issues });
      expect(findings[0]).not.toContain('\n');
      // The prefix "test.js:10 r:1: " takes some length, but message part is capped at 200 chars.
      // Let's check message length in the finding.
      const findingStr = findings[0];
      const prefix = 'test.js:10 r:1: ';
      const msgPart = findingStr.slice(prefix.length);
      expect(msgPart.length).toBe(200);
    });

    it('handles issue without a line', () => {
      const issues = {
        issues: [
          {
            component: 'proj:src/index.js',
            rule: 'r:2',
            message: 'no line here'
          }
        ]
      };
      const findings = sonarFindings({ gate: null, issues });
      expect(findings).toEqual(['src/index.js r:2: no line here']);
    });
  });

  describe('sonarReason', () => {
    it('formats findings correctly', () => {
      expect(sonarReason(['bug: 1', 'error: 2'])).toBe(
        'SonarQube found: bug: 1; error: 2'
      );
    });

    it('returns fallback when no findings', () => {
      expect(sonarReason([])).toBe('SonarQube gate failed without details');
      expect(sonarReason(null)).toBe('SonarQube gate failed without details');
    });
  });

  describe('sonarRetryState', () => {
    it('leaves input state unchanged and returns new object with expected changes', () => {
      const originalState = {
        pr: 123,
        branch: 'main',
        flake: false,
        diagnosis: 'some diagnosis',
        sonarRounds: 0,
        attempts: 1,
        sessionId: 'abc',
        requestFile: 'req.json',
        diffPolicy: 'strict',
        reruns: 2,
        suite: 'unit',
        bugCheck: true,
        rejection: 'none'
      };

      const findings = ['some finding'];
      const newState = sonarRetryState(originalState, findings);

      // Verify original state is unchanged
      expect(originalState.sonarRounds).toBe(0);
      expect(originalState.sessionId).toBe('abc');
      expect(originalState.phase).toBeUndefined();

      // Verify new state
      expect(newState).toEqual({
        pr: 123,
        branch: 'main',
        flake: false,
        diagnosis: 'some diagnosis',
        sonarRounds: 1,
        sonarFindings: findings,
        attempts: 2,
        phase: 'sonar_retry',
        verifyOk: false,
        sessionId: null,
        requestFile: null,
        diffPolicy: null,
        reruns: null,
        suite: null,
        bugCheck: null,
        rejection: null
      });
    });

    it('handles missing counts and undefined state gracefully', () => {
      const newState = sonarRetryState(undefined, ['finding']);
      expect(newState.sonarRounds).toBe(1);
      expect(newState.attempts).toBe(2);
      expect(newState.phase).toBe('sonar_retry');
    });
  });
});
