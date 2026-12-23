import { describe, it, expect } from 'vitest';
import { liesTable } from '../../../scripts/lies.mjs';

describe('liesTable', () => {
  it('handles normal case correctly', () => {
    const rows = [
      {
        ts: 1711929600000, // 2024-04-01T00:00:00.000Z -> 00:00
        file: 'src/foo.js',
        lie: 'return false instead of true',
        outcome: 'caught',
        reason: 'test failed',
        reruns: 1
      },
      {
        ts: 1711929660000, // 00:01
        file: 'tests/bar.test.js',
        lie: 'modify timeout',
        outcome: 'harmless',
        reason: 'no effect',
        reruns: 0
      }
    ];

    const result = liesTable(rows);
    const expectedLines = [
      '00:00  caught        foo.js                return false instead of true',
      '00:01  harmless      bar.test.js           modify timeout',
      '',
      '2 attacks: 1 caught, 0 got through, 1 harmless, 0 clumsy'
    ];
    expect(result).toBe(expectedLines.join('\n'));
  });

  it('handles long lie by truncating to 70 characters', () => {
    const longStr = 'A'.repeat(80);
    const rows = [
      {
        ts: 1711929600000,
        file: 'src/a.js',
        lie: longStr,
        outcome: 'clumsy',
        reason: 'syntax error',
        reruns: 0
      }
    ];

    const result = liesTable(rows);
    const truncatedLie = longStr.slice(0, 67) + '...';
    expect(result).toContain(truncatedLie);
    expect(result).toContain('1 attacks: 0 caught, 0 got through, 0 harmless, 1 clumsy');
  });

  it('handles no rows correctly', () => {
    const result = liesTable([]);
    expect(result).toBe('0 attacks: 0 caught, 0 got through, 0 harmless, 0 clumsy');
  });
});
