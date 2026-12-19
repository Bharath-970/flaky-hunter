import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

vi.mock('node:child_process', () => ({ spawn: vi.fn() }));
import { spawn } from 'node:child_process';

import { redactSecrets, buildTirionArgs, parseStream, runTirionFix } from '../tirion.mjs';
import { gateDecision, formatIssues, getGate, searchIssues, pollGate, runPrScan } from '../sonar.mjs';
import {
  currentBranch, checkoutNewBranch, addPaths, commitMessage, pushBranch,
  createPr, mergeSquashDelete, checkoutMainAndPull
} from '../gitgh.mjs';
import { runCommand } from '../proc.mjs';
import { createMergeReceipt, openLedger, recordDecision, listLedger } from '../proof.mjs';

function fakeChild({ code = 0, signal = null, stdout = '', stderr = '', error = null } = {}) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = vi.fn(() => true);
  queueMicrotask(() => {
    if (error) return child.emit('error', error);
    if (stdout) child.stdout.emit('data', Buffer.from(stdout));
    if (stderr) child.stderr.emit('data', Buffer.from(stderr));
    child.emit('close', code, signal);
  });
  return child;
}

const TIRION_JSONL = [
  JSON.stringify({ type: 'stream_header', data: { session_id: 'sess_test' } }),
  JSON.stringify({ type: 'text_delta', data: { delta: 'token=SECRET123 all fixed' } }),
  JSON.stringify({ type: 'completed', data: {} })
].join('\n');

beforeEach(() => {
  vi.clearAllMocks();
  spawn.mockImplementation((command, args = []) => {
    const cmd = String(command);
    const a = args.map(String);
    let stdout = '';
    let code = 0;
    if (cmd.includes('tirion')) {
      stdout = a[0] === 'sessions' ? '' : TIRION_JSONL;
    } else if (cmd.includes('gh')) {
      if (a[0] === 'pr' && a[1] === 'create') stdout = 'https://github.com/Bharath-970/flaky-hunter/pull/99';
      else if (a[0] === 'pr' && a[1] === 'view') stdout = '99';
    } else if (cmd.includes('git')) {
      if (a[0] === 'branch' && a[1] === '--show-current') stdout = 'flaky-fix/race-abc';
      else if (a[0] === 'log') stdout = 'deadbeef fix(test): deflake x';
    } else if (cmd.includes('npx') || a.includes('@sonar/scan')) {
      stdout = 'ANALYSIS SUCCESSFUL';
    }
    return fakeChild({ code, stdout });
  });
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const u = String(url);
    let body;
    if (u.includes('/api/issues/search')) body = { total: 0, issues: [] };
    else body = { projectStatus: { status: 'OK', conditions: [{ metricKey: 'new_coverage', status: 'OK', actualValue: '90' }] } };
    return { ok: true, status: 200, text: async () => JSON.stringify(body), json: async () => body };
  }));
});

describe('tirion worker pure helpers', () => {
  it('redacts explicit secrets and known token shapes', () => {
    const googleLike = 'AIza' + 'SyABCDEFGHIJKLMNOPQRSTUVWXYZ123456';
    const ghLike = 'gho_' + 'abcdefghijklmnopqrstuvwxyz123456';
    const out = redactSecrets(`a=SECRET123 b=${googleLike} c=${ghLike}`, ['SECRET123']);
    expect(out).not.toContain('SECRET123');
    expect(out).not.toContain(googleLike);
    expect(out).not.toContain(ghLike);
    expect(out).toContain('[REDACTED');
  });

  it('redacts AQ.-format Google keys, including truncated ones', () => {
    const full = 'AQ.' + 'Zz9_fakeFAKEfake-0123456789abcdefghijklmnopqrstuvw';
    const truncated = full.slice(0, 37);
    const out = redactSecrets(`full=${full} expected '${truncated}…' to be 'x'`, [full]);
    expect(out).not.toContain(truncated);
    expect(out).toContain("expected '[REDACTED_GOOGLE]…' to be 'x'");
  });

  it('builds headless tirion args with jsonl + unattended flags', () => {
    const args = buildTirionArgs({ requestFile: '/tmp/r.md', cwd: '/repo' });
    expect(args).toContain('@/tmp/r.md');
    expect(args).toContain('jsonl');
    expect(args).toContain('allow-and-record');
    expect(args).toContain('auto');
    expect(args).toContain('google');
  });

  it('parses a jsonl stream into session/answer/retries', () => {
    const p = parseStream([
      '{"type":"stream_header","data":{"session_id":"s1"}}',
      '{"type":"text_delta","data":{"delta":"DONE"}}',
      '{"type":"provider_retry"}',
      '{"type":"tool_call_started"}',
      'not json'
    ].join('\n'));
    expect(p.sessionId).toBe('s1');
    expect(p.answerText).toBe('DONE');
    expect(p.retries).toBe(1);
    expect(p.toolCalls).toBe(1);
  });

  it('accepts string data deltas, including split over two events', () => {
    const p = parseStream([
      '{"type":"text_delta","data":"KEY_"}',
      '{"type":"text_delta","data":"OK"}'
    ].join('\n'));
    expect(p.answerText).toBe('KEY_OK');
  });
});

describe('sonar gate decision + IO (mocked fetch/spawn)', () => {
  it('decides mergeable only on OK', () => {
    expect(gateDecision({ status: 'OK', conditions: [] }).mergeable).toBe(true);
    const bad = gateDecision({ status: 'ERROR', conditions: [{ metricKey: 'new_coverage', status: 'ERROR', actualValue: '57', errorThreshold: '80' }] });
    expect(bad.mergeable).toBe(false);
    expect(bad.reasons.join(' ')).toContain('new_coverage');
    expect(gateDecision({ status: 'NONE' }).mergeable).toBe(false);
  });

  it('formats issues for feedback', () => {
    const text = formatIssues({ issues: [{ severity: 'MAJOR', type: 'CODE_SMELL', component: 'a/b/x.mjs', message: 'empty block' }] });
    expect(text).toContain('MAJOR');
    expect(text).toContain('x.mjs');
    expect(formatIssues({ issues: [] })).toContain('No open');
  });

  it('fetches gate and issues, and polls OK', async () => {
    const gate = await getGate({ pullRequest: 99 });
    expect(gate.status).toBe('OK');
    const issues = await searchIssues({ pullRequest: 99 });
    expect(issues.total).toBe(0);
    const polled = await pollGate({ pullRequest: 99, intervalMs: 1, timeoutMs: 50 });
    expect(polled.status).toBe('OK');
  });

  it('runs the PR scanner via spawn and reports code', async () => {
    const r = await runPrScan({ pr: 99, branch: 'flaky-fix/x', lcovPath: '/nonexistent/lcov.info' });
    expect(r.code).toBe(0);
    expect(r.stdoutTail).toContain('ANALYSIS SUCCESSFUL');
  });
});

describe('git/gh wrappers (mocked spawn)', () => {
  it('covers branch/add/commit/push/pr/merge/checkout', async () => {
    expect(await currentBranch()).toBe('flaky-fix/race-abc');
    await checkoutNewBranch('flaky-fix/new');
    await addPaths(['tests']);
    await commitMessage('fix(test): x');
    await pushBranch('flaky-fix/new');
    const pr = await createPr({ head: 'flaky-fix/new', title: 't', body: 'b' });
    expect(pr.number).toBe(99);
    expect(pr.url).toContain('/pull/99');
    await mergeSquashDelete(99);
    const head = await checkoutMainAndPull();
    expect(head).toContain('fix(test)');
    expect(spawn).toHaveBeenCalled();
  });

  it('runCommand resolves code/stdout', async () => {
    const r = await runCommand('git', ['branch', '--show-current']);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('flaky-fix');
  });
});

describe('tirion supervised worker (mocked spawn)', () => {
  it('runs tirion, parses stream, redacts secrets to disk', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'fh-tirion-'));
    const jsonlPath = join(dir, 'events.jsonl');
    const errPath = join(dir, 'events.err');
    const r = await runTirionFix({
      requestFile: '/tmp/req.md',
      cwd: dir,
      jsonlPath,
      errPath,
      secrets: ['SECRET123'],
      timeoutMs: 30000
    });
    expect(r.exitCode).toBe(0);
    expect(r.sessionId).toBe('sess_test');
    expect(r.answerText).toContain('all fixed');
    expect(existsSync(jsonlPath)).toBe(true);
    const onDisk = readFileSync(jsonlPath, 'utf8');
    expect(onDisk).not.toContain('SECRET123');
    expect(onDisk).toContain('[REDACTED]');
  });
});

describe('omega proof + ledger (real, temp store)', () => {
  it('creates a passed receipt and a hash-chained merged/blocked ledger', () => {
    const rcpt = createMergeReceipt({
      pr: 99, gate: { status: 'OK' },
      reruns: { allPassed: true, passRuns: 20, times: 20 },
      suite: { allPassed: true, passRuns: 5, times: 5 },
      diffPolicy: { ok: true, detail: 'tests-only' },
      sessionId: 'sess_test',
      bugCheck: { ok: true, reason: 'caught 3/3 deliberate breakages' }
    });
    expect(rcpt.protocol).toBe('omega-evidence-proof/v0');
    expect(rcpt.status).toBe('passed');
    expect(rcpt.checks).toHaveLength(5);

    const file = join(mkdtempSync(join(tmpdir(), 'fh-ledger-')), 'ledger.jsonl');
    const ledger = openLedger(file);
    recordDecision(ledger, { merged: true, pr: 99, reason: 'gate green', sessionId: 's', gateStatus: 'OK' });
    recordDecision(ledger, { merged: false, pr: 100, reason: 'gate red', gateStatus: 'ERROR' });
    const entries = listLedger(ledger);
    expect(entries).toHaveLength(2);
    expect(entries[0].decision.metadata.decision).toBe('merged');
    expect(entries[1].decision.metadata.decision).toBe('blocked');
    expect(entries.every((e) => e.hash && e.prevHash)).toBe(true);
  });
});
