import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

vi.mock('node:child_process', () => ({ spawn: vi.fn() }));
import { spawn } from 'node:child_process';
import { runSuite, classifyCycles, rerunFileTimes, runFullSuiteTimes } from '../vitest.mjs';

function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = vi.fn(() => true);
  return child;
}

function mockSpawn({ code = 0, signal = null, report = null, writeReport = true, emit = 'close', delayMs = 0 } = {}) {
  spawn.mockImplementation((bin, args) => {
    const child = fakeChild();
    const outArg = (args || []).find((a) => String(a).startsWith('--outputFile='));
    const outPath = outArg ? String(outArg).slice('--outputFile='.length) : null;
    queueMicrotask(() => {
      if (emit === 'error') {
        child.emit('error', Object.assign(new Error('spawn npx ENOENT'), { code: 'ENOENT' }));
        return;
      }
      if (writeReport && outPath && report !== null) {
        try {
          mkdirSync(dirname(outPath), { recursive: true });
          if (typeof report === 'object') {
            writeFileSync(outPath, JSON.stringify(report));
          } else {
            writeFileSync(outPath, String(report));
          }
        } catch {}
      }
      const fire = () => child.emit('close', code, signal);
      if (delayMs > 0) setTimeout(fire, delayMs);
      else fire();
    });
    return child;
  });
}

describe('vitest.mjs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('runSuite', () => {
    it('handles happy exit 0 with correct report parsing', async () => {
      const report = {
        success: true,
        numTotalTests: 9,
        numPassedTests: 9,
        numFailedTests: 0,
        testResults: [
          {
            name: '/repo/tests/stable.test.mjs',
            assertionResults: [
              { fullName: 'adds numbers', title: 'adds numbers', status: 'passed', duration: 1 }
            ]
          }
        ]
      };
      mockSpawn({ code: 0, report });

      const res = await runSuite({ file: 'tests/stable.test.mjs' });
      expect(res.success).toBe(true);
      expect(res.numPassed).toBe(9);
      expect(res.tests.length).toBe(1);
      expect(res.tests[0].id).toBe('adds numbers');
      expect(res.fatal).toBeUndefined();
    });

    it('handles test failure exit 1 as data, not fatal', async () => {
      const report = {
        success: false,
        numTotalTests: 2,
        numPassedTests: 1,
        numFailedTests: 1,
        testResults: [
          {
            name: '/repo/tests/x.test.mjs',
            assertionResults: [
              {
                fullName: 'flaky one',
                status: 'failed',
                failureMessages: ['AssertionError: expected 1 to be 2\n  at x.test.mjs:9']
              }
            ]
          }
        ]
      };
      mockSpawn({ code: 1, report });

      const res = await runSuite({ file: 'tests/x.test.mjs' });
      expect(res.success).toBe(false);
      expect(res.exitCode).toBe(1);
      expect(res.numFailed).toBe(1);
      expect(res.tests[0].failureMessages[0]).toContain('AssertionError');
      expect(res.fatal).toBeUndefined();
    });

    it('handles spawn error', async () => {
      mockSpawn({ emit: 'error' });

      const res = await runSuite({ file: 'tests/stable.test.mjs' });
      expect(res.success).toBe(false);
      expect(res.fatal).toMatch(/^Spawn error/);
      expect(res.tests).toEqual([]);
    });

    it('handles timeout correctly', async () => {
      spawn.mockImplementation(() => {
        const child = fakeChild();
        return child;
      });

      const res = await runSuite({ file: 'tests/stable.test.mjs', timeoutMs: 30 });
      expect(res.success).toBe(false);
      expect(res.fatal).toContain('Timeout');
      expect(res.signal).toBe('SIGKILL');
    });

    it('handles missing report file', async () => {
      mockSpawn({ code: 0, writeReport: false });

      const res = await runSuite({ file: 'tests/stable.test.mjs' });
      expect(res.success).toBe(false);
      expect(res.fatal).toContain('not found or empty');
    });

    it('handles bad JSON report', async () => {
      mockSpawn({ code: 0, report: '{ not json', writeReport: true });

      const res = await runSuite({ file: 'tests/stable.test.mjs' });
      expect(res.success).toBe(false);
      expect(res.fatal).toContain('Failed to parse JSON report');
    });
  });

  describe('classifyCycles', () => {
    it('classifies flaky, stable, broken, and insufficient cycles correctly', () => {
      const cycles = [
        // Cycle 0
        {
          ts: '2023-01-01T00:00:00.000Z',
          tests: [
            { file: 'testA.mjs', id: 't1', status: 'failed', failureMessages: ['err1'] },
            { file: 'testB.mjs', id: 't2', status: 'passed' },
            { file: 'testC.mjs', id: 't3', status: 'failed', failureMessages: ['errC'] }
          ]
        },
        // Cycle 1
        {
          ts: '2023-01-01T01:00:00.000Z',
          tests: [
            { file: 'testA.mjs', id: 't1', status: 'passed' },
            { file: 'testB.mjs', id: 't2', status: 'passed' },
            { file: 'testC.mjs', id: 't3', status: 'failed', failureMessages: ['errC'] }
          ]
        },
        // Cycle 2
        {
          ts: '2023-01-01T02:00:00.000Z',
          tests: [
            { file: 'testA.mjs', id: 't1', status: 'failed', failureMessages: ['err2'] },
            { file: 'testB.mjs', id: 't2', status: 'passed' },
            { file: 'testC.mjs', id: 't3', status: 'failed', failureMessages: ['errC'] }
          ]
        }
      ];

      const classified = classifyCycles(cycles);

      // testA has mixed passes and failures -> flaky
      const flakyA = classified.flaky.find(f => f.file === 'testA.mjs' && f.id === 't1');
      expect(flakyA).toBeDefined();
      expect(flakyA.passes).toBe(1);
      expect(flakyA.failures).toBe(2);

      // testB always passes -> stableCount should include it
      expect(classified.stableCount).toBeGreaterThan(0);

      // testC fails every cycle (length 3 >= 3) -> broken
      const brokenC = classified.broken.find(b => b.file === 'testC.mjs' && b.id === 't3');
      expect(brokenC).toBeDefined();

      // Test insufficient cycles case
      const shortCycles = [cycles[0]];
      const shortClassified = classifyCycles(shortCycles);
      expect(shortClassified.broken.length).toBe(0);
      expect(shortClassified.insufficient).toBe(true);
    });
  });

  describe('rerunFileTimes and runFullSuiteTimes', () => {
    it('rerunFileTimes executes correctly and invokes onCycle', async () => {
      const report = {
        success: true,
        numTotalTests: 1,
        numPassedTests: 1,
        numFailedTests: 0,
        testResults: [{ name: 'test.mjs', assertionResults: [{ fullName: 'p1', status: 'passed' }] }]
      };
      mockSpawn({ code: 0, report });

      const onCycle = vi.fn(async () => {});
      const result = await rerunFileTimes({ file: 'tests/stable.test.mjs', times: 3, onCycle });

      expect(result.passRuns).toBe(3);
      expect(result.failRuns).toBe(0);
      expect(result.allPassed).toBe(true);
      expect(onCycle).toHaveBeenCalledTimes(3);
    });

    it('runFullSuiteTimes executes correctly', async () => {
      const report = {
        success: true,
        numTotalTests: 2,
        numPassedTests: 2,
        numFailedTests: 0,
        testResults: []
      };
      mockSpawn({ code: 0, report });

      const result = await runFullSuiteTimes({ times: 2 });
      expect(result.allPassed).toBe(true);
      expect(result.passRuns).toBe(2);
    });
  });
});
