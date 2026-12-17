import { describe, it, expect } from 'vitest';
import { config, mask, parseCredsContent } from '../env.mjs';

describe('env config', () => {
  it('exposes Sonar/project defaults, paths and tuning', () => {
    expect(config.sonar.projectKey).toBe('Bharath-970_flaky-hunter');
    expect(config.sonar.host).toBe('https://sonarcloud.io');
    expect(config.paths.cyclesFile).toMatch(/runs\/cycles\.jsonl$/);
    expect(config.tirion.rerunTimes).toBe(20);
    expect(mask('x')).toBe('set');
    expect(mask('')).toBe('missing');
    expect(mask(undefined)).toBe('missing');
  });

  it('parseCredsContent handles export prefix, comments, quotes, blanks and bad lines', () => {
    const parsed = parseCredsContent(`# comment line
export SONAR_TOKEN=fromfiletoken
SONAR_ORG=test-org
SONAR_HOST="https://sonarcloud.io"

BADLINE_NO_EQUALS
QUOTED='single value'
`);
    expect(parsed.SONAR_TOKEN).toBe('fromfiletoken');
    expect(parsed.SONAR_ORG).toBe('test-org');
    expect(parsed.SONAR_HOST).toBe('https://sonarcloud.io');
    expect(parsed.QUOTED).toBe('single value');
    expect(Object.keys(parsed)).not.toContain('BADLINE_NO_EQUALS');
  });
});
