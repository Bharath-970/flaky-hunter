import { EventEmitter } from 'node:events';
import { describe, it, expect } from 'vitest';
import { mailHtml, mailMessage, mailText, nightChart, sendToOwner, wrap } from '../morning-mail.mjs';

const facts = {
  start: '2026-12-20T00:00:00.000Z', end: '2026-12-20T06:00:00.000Z', hours: 6, pauses: 0, errors: 0, restarts: [], stillFlaky: [],
  cycles: [{ ts: '2026-12-20T00:10:00.000Z', failed: 3 }, { ts: '2026-12-20T05:59:00.000Z', failed: 0 }],
  fixes: [{ kind: 'flake', flake: 'queue keeps <order>', pr: 18, mergedAt: '2026-12-20T01:00:00.000Z' }],
  refused: [{ flake: 'queue keeps <order>', reason: 'fix no longer catches: pay:reverse' }],
  sabotage: { tries: 9, fooledReruns: 7, gotThrough: 0 }
};

function fakeCurl(code) {
  const seen = {};
  const run = (command, args) => {
    Object.assign(seen, { command, args });
    const child = new EventEmitter();
    child.stdin = { end: (text) => { seen.input = text; setImmediate(() => child.emit('close', code)); } };
    return child;
  };
  return { seen, run };
}

describe('morning mail', () => {
  it('tells the night in at most 60 columns', () => {
    const text = mailText(facts, { timeZone: 'UTC', note: 'We fixed 1 test.' });
    expect(Math.max(...text.split('\n').map((line) => line.length))).toBeLessThanOrEqual(60);
    const flat = text.replace(/\s+/g, ' ');
    for (const part of ['1 FLAKY TEST FIXED. 1 BAD FIX REFUSED.', 'PR 18', 'THE LIAR ON OUR TEAM', '7 passed 20 of 20 reruns', 'None fooled the crew', 'NEEDS YOU']) {
      expect(flat).toContain(part);
    }
  });

  it('draws failures, clean runs and merges where they happened', () => {
    const rows = nightChart(facts, 12);
    expect(rows).toEqual(['  #', '  #', '  #', '  #          .', '    ^']);
  });

  it('wraps long words without losing or looping on them', () => {
    expect(wrap(`a ${'x'.repeat(80)} b`).join(' ').replace(/\s+/g, ' ').trim()).toBe(`a ${'x'.repeat(80)} b`);
  });

  it('escapes the HTML version and carries both versions intact', () => {
    const text = mailText(facts, { timeZone: 'UTC' });
    const html = mailHtml(text);
    expect(html).toContain('queue keeps &lt;order&gt;');
    const message = mailMessage({ address: 'me@example.test', subject: 'Good morning', text, html });
    const [, plain, rich] = message.split('--flaky-hunter-morning\r\n').map((part) => Buffer.from(part.split('\r\n\r\n')[1] ?? '', 'base64').toString('utf8'));
    expect(plain).toBe(text);
    expect(rich).toBe(html);
  });

  it('mails only the owner and keeps the password off the command line', async () => {
    const { seen, run } = fakeCurl(0);
    expect(await sendToOwner({ messageFile: '/tmp/m.eml', address: 'me@example.test', password: 'secretword', run })).toEqual({ sent: true });
    expect(JSON.stringify([seen.command, seen.args])).not.toContain('secretword');
    expect(seen.input.match(/mail-rcpt/g)).toHaveLength(1);
    expect(seen.input).toContain('mail-rcpt = "me@example.test"');
  });

  it('does not send without an account, and never leaks a refused password', async () => {
    expect(await sendToOwner({ messageFile: 'x' })).toEqual({ sent: false, reason: 'no mail account is set up' });
    expect(await sendToOwner({ messageFile: 'x', address: 'a@b.c"\nurl = "x', password: 'p' })).toMatchObject({ sent: false });
    const { run } = fakeCurl(67);
    expect(await sendToOwner({ messageFile: 'x', address: 'me@example.test', password: 'secretword', run })).toEqual({ sent: false, reason: 'the mail server refused it (curl 67)' });
  });
});
