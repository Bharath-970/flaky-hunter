import { describe, it, expect, vi } from 'vitest';
import { parseRateLimit, buildTirionArgs, runTirionFix } from '../tirion.mjs';

vi.mock('../proc.mjs', async (importOriginal) => {
  const orig = await importOriginal();
  return {
    ...orig,
    runCommand: vi.fn()
  };
});

import { runCommand } from '../proc.mjs';

describe('rate limit parsing and resume handling', () => {
  it('returns null when text has no sign of rate limit', () => {
    expect(parseRateLimit('some normal output')).toBeNull();
    expect(parseRateLimit('')).toBeNull();
  });

  it('parses tokens per minute limit exceeded with retry in duration', () => {
    const text = '... Generate content input tokens per minute limit exceeded on Free Tier. ... Please retry in 59.375974778s.; ...';
    const res = parseRateLimit(text);
    expect(res).toEqual({ daily: false, waitMs: Math.ceil(59.375974778 * 1000) });
  });

  it('parses requests per day limit exceeded with retry in hours/minutes/seconds', () => {
    const text = '... Generate content requests per day limit exceeded on Free Tier. ... Please retry in 20h13m36.26008169s. ...';
    const res = parseRateLimit(text);
    const expectedMs = Math.ceil((20 * 3600 + 13 * 60 + 36.26008169) * 1000);
    expect(res).toEqual({ daily: true, waitMs: expectedMs });
  });

  it('handles signs case-insensitively and returns default waitMs when no duration', () => {
    expect(parseRateLimit('RESOURCE_EXHAUSTED')).toEqual({ daily: false, waitMs: 60000 });
    expect(parseRateLimit('rate limit exceeded')).toEqual({ daily: false, waitMs: 60000 });
    expect(parseRateLimit('error 429')).toEqual({ daily: false, waitMs: 60000 });
    expect(parseRateLimit('rate limit per day')).toEqual({ daily: true, waitMs: 3600000 });
  });

  it('buildTirionArgs supports resumeSessionId', () => {
    const defaultArgs = buildTirionArgs({ requestFile: '/tmp/req.md' });
    expect(defaultArgs[0]).toBe('--prompt');
    expect(defaultArgs[1]).toBe('@/tmp/req.md');

    const resumeArgs = buildTirionArgs({ resumeSessionId: 'sess_abc' });
    expect(resumeArgs[0]).toBe('--resume');
    expect(resumeArgs[1]).toBe('sess_abc');
    expect(resumeArgs[2]).toBe('--prompt');
    expect(resumeArgs[3]).toContain('Continue the task');
  });

  it('runTirionFix: one minute limit then success (waited once, used --resume, rateLimit null)', async () => {
    let callCount = 0;
    runCommand.mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        return {
          code: 1,
          signal: null,
          timedOut: false,
          stdout: JSON.stringify({ type: 'stream_header', data: { session_id: 'sess_123' } }),
          stderr: 'Generate content input tokens per minute limit exceeded on Free Tier. Please retry in 30s.'
        };
      } else {
        return {
          code: 0,
          signal: null,
          timedOut: false,
          stdout: JSON.stringify({ type: 'stream_header', data: { session_id: 'sess_123' } }) + '\n' + JSON.stringify({ type: 'text_delta', data: 'success' }),
          stderr: ''
        };
      }
    });

    const waitFn = vi.fn(async () => {});
    const result = await runTirionFix({
      requestFile: '/tmp/req.md',
      wait: waitFn
    });

    expect(result.exitCode).toBe(0);
    expect(result.resumes).toBe(1);
    expect(result.rateLimit).toBeNull();
    expect(waitFn).toHaveBeenCalledTimes(1);
    expect(waitFn).toHaveBeenCalledWith(40000); // 30000 + 10000
  });

  it('runTirionFix: daily limit (no wait, no resume, rateLimit.daily true)', async () => {
    runCommand.mockResolvedValueOnce({
      code: 1,
      signal: null,
      timedOut: false,
      stdout: JSON.stringify({ type: 'stream_header', data: { session_id: 'sess_day' } }),
      stderr: 'Generate content requests per day limit exceeded. Please retry in 1h.'
    });

    const waitFn = vi.fn(async () => {});
    const result = await runTirionFix({
      requestFile: '/tmp/req.md',
      wait: waitFn
    });

    expect(result.exitCode).toBe(1);
    expect(result.resumes).toBe(0);
    expect(result.rateLimit).toEqual({ daily: true, waitMs: 3600000 });
    expect(waitFn).not.toHaveBeenCalled();
  });

  it('runTirionFix: giving up after maxResumes', async () => {
    runCommand.mockImplementation(async () => ({
      code: 1,
      signal: null,
      timedOut: false,
      stdout: JSON.stringify({ type: 'stream_header', data: { session_id: 'sess_max' } }),
      stderr: 'rate limit exceeded. Please retry in 1s.'
    }));

    const waitFn = vi.fn(async () => {});
    const result = await runTirionFix({
      requestFile: '/tmp/req.md',
      maxResumes: 2,
      wait: waitFn
    });

    expect(result.exitCode).toBe(1);
    expect(result.resumes).toBe(2);
    expect(result.rateLimit).toEqual({ daily: false, waitMs: 1000 });
    expect(waitFn).toHaveBeenCalledTimes(2);
  });
});
