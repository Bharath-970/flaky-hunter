import { describe, it, expect, vi } from 'vitest';
import {
  processPayments,
  searchItems,
  withTimeout,
  unreliableRemote,
  randomInt,
  store
} from '../src/payments.mjs';

describe('payments utilities (stable smoke coverage)', () => {
  it('processes every payment and returns one result per id, order-independent', async () => {
    const out = await processPayments([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(out).toHaveLength(3);
    expect(new Set(out.map((r) => r.id))).toEqual(new Set([1, 2, 3]));
    expect(out.every((r) => r.status === 'processed')).toBe(true);
  });

  it('maps search terms to scored results', async () => {
    const out = await searchItems(['a', 'bb']);
    expect(out).toEqual([
      { term: 'a', score: 1 },
      { term: 'bb', score: 2 }
    ]);
  });

  it('withTimeout resolves when the work settles before the deadline', async () => {
    const v = await withTimeout(Promise.resolve('ok'), 50);
    expect(v).toBe('ok');
  });

  it('unreliableRemote covers both resolve and reject outcomes deterministically', async () => {
    const spy = vi.spyOn(Math, 'random');
    spy.mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);
    await expect(unreliableRemote(1)).resolves.toEqual({ ok: true });
    await expect(unreliableRemote(1)).rejects.toThrow(/503/);
    spy.mockRestore();
  });

  it('randomInt always returns an in-range integer', () => {
    for (let i = 0; i < 50; i++) {
      const n = randomInt(1000);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1000);
    }
  });

  it('session store add/count/reset', () => {
    store.reset();
    expect(store.count()).toBe(0);
    store.add('widget');
    expect(store.count()).toBe(1);
    store.reset();
    expect(store.count()).toBe(0);
  });
});
