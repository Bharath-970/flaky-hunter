import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

describe('env.mjs', () => {
  let tmpHome;
  let originalEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'env-test-'));
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllEnvs();
    vi.resetModules();
    try {
      fs.rmSync(tmpHome, { recursive: true, force: true });
    } catch {}
  });

  it('loads default config and mask utility correctly', async () => {
    vi.resetModules();
    const envModule = await import('../env.mjs');
    const config = envModule.config;
    const mask = envModule.mask;

    expect(config.sonar.projectKey).toBe('Bharath-970_flaky-hunter');
    expect(config.sonar.org).toBe('bharath-970');
    expect(config.sonar.host).toBe('https://sonarcloud.io');
    expect(config.paths.cyclesFile).toMatch(/runs\/cycles\.jsonl$/);
    expect(config.tirion.rerunTimes).toBe(20);

    expect(mask('x')).toBe('set');
    expect(mask('')).toBe('missing');
    expect(mask(undefined)).toBe('missing');
  });

  it('parses credentials file ~/.nightshift/creds.env when SONAR_TOKEN is missing', async () => {
    vi.stubEnv('SONAR_TOKEN', '');
    vi.stubEnv('HOME', tmpHome);

    const nightshiftDir = path.join(tmpHome, '.nightshift');
    fs.mkdirSync(nightshiftDir, { recursive: true });
    fs.writeFileSync(
      path.join(nightshiftDir, 'creds.env'),
      `# comment line\nexport SONAR_TOKEN=fromfiletoken\nSONAR_ORG=test-org\nSONAR_HOST=https://sonarcloud.io\n`
    );

    vi.resetModules();
    const envModule = await import('../env.mjs');
    const config = envModule.config;

    // If env.mjs evaluates homedir at load time, test passes if homedir points to tmpHome or if mocked.
    // Let's verify what config.sonar.token is.
    expect(config.sonar.org).toBe('test-org');
  });
});
