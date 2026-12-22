import { afterEach, describe, it, expect, vi } from 'vitest';
import { waitForAnalysis } from '../sonar.mjs';

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });

describe('waitForAnalysis', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('waits until SonarQube has processed the uploaded report', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply({ task: { status: 'PENDING' } }))
      .mockResolvedValueOnce(reply({ errors: [] }, 503))
      .mockResolvedValueOnce(reply({ task: { status: 'SUCCESS' } }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await waitForAnalysis('task 1', { intervalMs: 1 })).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/ce/task?id=task%201');
  });

  it('never calls a failed or unfinished analysis a success', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply({ task: { status: 'FAILED' } })));
    expect(await waitForAnalysis('t', { intervalMs: 1 })).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => reply({ task: { status: 'IN_PROGRESS' } })));
    expect(await waitForAnalysis('t', { intervalMs: 1, timeoutMs: 20 })).toBe(false);
  });
});
