import { test, expect } from 'vitest';
import { tirionCost, collectFacts, fixFacts } from '../run-facts.mjs';

test('tirionCost parses session_usage correctly with multiple events, bad lines, and none', () => {
  const jsonl = [
    'not json',
    JSON.stringify({ type: 'other' }),
    JSON.stringify({ type: 'session_usage', data: { cost: { estimated_usd_micros: 1500000, input_tokens: 100, output_tokens: 50 } } }),
    JSON.stringify({ type: 'session_usage', data: { cost: { estimated_usd_micros: 2500000, input_tokens: 200, output_tokens: 100 } } })
  ].join('\n');

  const cost = tirionCost(jsonl);
  expect(cost).toEqual({
    usd: 2.5,
    inputTokens: 200,
    outputTokens: 100
  });

  expect(tirionCost('not json\n{"type":"other"}')).toBeNull();
  expect(tirionCost('')).toBeNull();
});

test('collectFacts uses real shapes and split functions', () => {
  const startedAt = '2026-12-20T06:45:00.000Z';
  const now = '2026-12-20T07:45:00.000Z';

  const cycles = [
    { cycle: 40, ts: '2026-12-20T06:40:00.000Z', success: false, numPassed: 70, numFailed: 5 }, // before startedAt
    { cycle: 41, ts: '2026-12-20T06:46:50.212Z', success: false, numPassed: 77, numFailed: 2 },
    { cycle: 42, ts: '2026-12-20T07:32:50.212Z', success: true, numPassed: 80, numFailed: 0 }
  ];

  const events = [
    { ts: '2026-12-20T06:44:00.000Z', event: 'workflow_error' }, // before startedAt
    { ts: '2026-12-20T06:46:06.340Z', event: 'fix_retry', slug: 'race-1', flake: 'payment order' },
    { ts: '2026-12-20T06:46:10.000Z', event: 'overnight_start' },
    { ts: '2026-12-20T06:48:00.000Z', event: 'overnight_start' },
    { ts: '2026-12-20T06:48:10.000Z', event: 'resumed', flake: 'payment order', stage: 'verify', step: 4, steps: 6 },
    { ts: '2026-12-20T06:49:00.000Z', event: 'fix_deferred' },
    { ts: '2026-12-20T06:49:10.000Z', event: 'workflow_error' },
    { ts: '2026-12-20T06:49:20.000Z', event: 'process_error' }
  ];

  const flakeStates = {
    'race-1': {
      flake: { id: 'payment order', file: 'tests/race.test.mjs', passes: 1, failures: 11 },
      startedAt: '2026-12-20T06:45:05.749Z',
      attempts: 2,
      patch: 'diff merged',
      diagnosis: '{"cause":"race-ordering","evidence":"order differs"}',
      bugCheck: { required: ['a:throw', 'a:reverse', 'a:drop'], missed: [] },
      rejection: { reason: '...', patch: 'diff refused' }
    },
    'race-refuse': {
      flake: { id: 'refused flake', file: 'tests/refuse.test.mjs', passes: 0, failures: 5 },
      startedAt: '2026-12-20T06:45:05.749Z',
      attempts: 1,
      rejection: { reason: 'verify failed: fix no longer catches: processPayments:reverse' } // no patch
    }
  };

  const costs = {
    'race-1': 0.026
  };

  const merges = [
    { ts: '2026-12-20T06:47:59.154Z', pr: 18, slug: 'race-1', flake: 'payment order', sessionId: 'sess_b', gate: 'OK', reruns: '20/20' }
  ];

  const refusals = [
    { ts: '2026-12-20T06:46:06.340Z', slug: 'race-refuse', flake: 'refused flake', attempt: 1, reason: 'verify failed: fix no longer catches: processPayments:reverse', sessionId: 'sess_a' }
  ];

  const facts = collectFacts({
    startedAt,
    cycles,
    merges,
    refusals,
    events,
    flakeStates,
    costs,
    now
  });

  expect(facts.start).toBe(startedAt);
  expect(facts.end).toBe('2026-12-20T07:32:50.212Z');
  expect(facts.hours).toBe(0.8);

  expect(facts.cycles).toEqual([
    { ts: '2026-12-20T06:46:50.212Z', failed: 2 },
    { ts: '2026-12-20T07:32:50.212Z', failed: 0 }
  ]);
  expect(facts.greenAtEnd).toBe(1);
  expect(facts.pauses).toBe(1);
  expect(facts.errors).toBe(2);
  expect(facts.usd).toBe(0.026);

  expect(facts.fixes.length).toBe(1);
  expect(facts.fixes[0]).toEqual({
    flake: 'payment order',
    file: 'tests/race.test.mjs',
    pr: 18,
    session: 'sess_b',
    gate: 'OK',
    reruns: '20/20',
    passes: 1,
    failures: 11,
    cause: 'race-ordering',
    evidence: 'order differs',
    bugsCaught: 3,
    bugsTotal: 3,
    bugNames: ['a:throw', 'a:reverse', 'a:drop'],
    patch: 'diff merged',
    foundAt: '2026-12-20T06:45:05.749Z',
    mergedAt: '2026-12-20T06:47:59.154Z',
    minutes: 2.9,
    attempts: 2,
    usd: 0.026
  });

  expect(facts.refused.length).toBe(1);
  expect(facts.refused[0]).toEqual({
    at: '2026-12-20T06:46:06.340Z',
    flake: 'refused flake',
    reason: 'fix no longer catches: processPayments:reverse',
    attempt: 1,
    patch: null,
    mergedLater: false
  });

  expect(facts.restarts.length).toBe(1);
  expect(facts.restarts[0]).toEqual({
    stoppedAt: '2026-12-20T06:46:10.000Z',
    startedAt: '2026-12-20T06:48:00.000Z',
    flake: 'payment order',
    step: 4,
    steps: 6
  });
});

test('reads a diagnosis that is wrapped in a code fence or stray words, and survives a broken one', () => {
  const cause = (diagnosis) => fixFacts([{ slug: 'a', ts: '2026-12-20T06:47:59.154Z' }], { a: { diagnosis } }, {})[0].cause;
  expect(cause('```json\n{"cause":"randomness"}\n```')).toBe('randomness');
  expect(cause('json\n{"cause":"timing-budget"}')).toBe('timing-budget');
  expect(cause('{"cause":')).toBeNull();
  expect(cause(undefined)).toBeNull();
});

test('collectFacts does not call a fix that died on an error a refused fix', () => {
  const ts = '2026-12-22T18:00:00.000Z';
  const refusals = [
    { ts, slug: 'stock-1', flake: 'stock', reason: 'Model provider x stream ended', sessionId: null },
    { ts, slug: 'cache-1', flake: 'cache', reason: 'verify failed: weak', sessionId: 'sess_a' },
    { ts, slug: 'ids-1', flake: 'ids', reason: 'verify failed: weak', sessionId: null }
  ];
  const events = [
    { ts, event: 'workflow_error' }, { ts, event: 'fix_restarted' }, { ts, event: 'workflow_error' },
    { ts, event: 'fix_unfinished', flake: 'price', reason: 'boom' }
  ];
  const facts = collectFacts({ startedAt: ts, refusals, events, now: ts });
  expect(facts.refused.map((r) => r.flake)).toEqual(['cache', 'ids']);
  expect(facts.unfinished.map((r) => r.flake)).toEqual(['stock', 'price']);
  expect(facts).toMatchObject({ errors: 2, retriedErrors: 1 });
});
