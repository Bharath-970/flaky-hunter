import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, it, expect, vi } from 'vitest';

const NIGHT = '2999-01-01T00:00:00.000Z'; // No log has entries this late, so the facts are those of an empty night.

function modelSays(...notes) {
  const seen = [];
  vi.stubGlobal('fetch', async (_url, { body }) => {
    seen.push(body);
    const content = notes[Math.min(seen.length, notes.length) - 1];
    const base = { id: 'x', created: 1, model: 'fake', usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
    if (body.includes('"stream":true')) {
      const chunk = { ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: 'stop' }] };
      return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, { headers: { 'content-type': 'text/event-stream' } });
    }
    const message = { ...base, object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] };
    return new Response(JSON.stringify(message), { headers: { 'content-type': 'application/json' } });
  });
  return seen;
}

describe('publishDashboard', () => {
  let dir;
  let file;
  let publishDashboard;
  let mailMorningReport;
  beforeAll(async () => {
    vi.stubEnv('GOOGLE_API_KEY', 'fake');
    dir = mkdtempSync(join(tmpdir(), 'fh-report-crew-'));
    file = join(dir, 'dashboard.html');
    ({ publishDashboard, mailMorningReport } = await import('../../report-crew.mjs'));
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });
  const publish = () => publishDashboard({ startedAt: NIGHT, now: NIGHT, file, retryMs: 0 });

  it("prints the Reporter agent's note", async () => {
    modelSays('A quiet night. Nothing is waiting for you.');
    expect(await publish()).toMatchObject({ by: 'Reporter agent', note: 'printed' });
    expect(readFileSync(file, 'utf8')).toContain('A quiet night. Nothing is waiting for you.');
  });

  it('sends a note with a made-up number back once, with the reason', async () => {
    const seen = modelSays('We fixed 41 tests.', 'A quiet night.');
    expect(await publish()).toMatchObject({ note: 'printed' });
    expect(seen[1]).toContain('not in the logs: 41');
    expect(readFileSync(file, 'utf8')).not.toContain('41 tests');
  });

  it('leaves the note out when the agent insists on it', async () => {
    modelSays('We fixed 41 tests.');
    expect(await publish()).toMatchObject({ note: 'left out: not in the logs: 41' });
    expect(readFileSync(file, 'utf8')).not.toContain('<blockquote>');
  });

  it('tries again when the connection drops', async () => {
    modelSays('A quiet night.');
    const answer = globalThis.fetch;
    let calls = 0;
    vi.stubGlobal('fetch', async (...args) => ((calls += 1) === 1 ? new Response('{"error":{"message":"bad"}}', { status: 400 }) : answer(...args)));
    expect(await publish()).toMatchObject({ by: 'Reporter agent', note: 'printed' });
  });

  it('still draws the page when the model is unavailable', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"error":{"message":"bad key"}}', { status: 400 }));
    expect(await publish()).toMatchObject({ by: 'the crew, without the agent' });
    expect(readFileSync(file, 'utf8')).toContain('Nothing needed fixing.');
  });

  it('mails the night to its owner and leaves the address out of the files it keeps', async () => {
    const outbox = {};
    const send = async ({ messageFile, address }) => {
      Object.assign(outbox, { messageFile, address, message: readFileSync(messageFile, 'utf8') });
      return { sent: true };
    };
    const account = { address: 'me@example.test', password: 'secretword' };
    expect(await mailMorningReport({ startedAt: NIGHT, now: NIGHT, note: 'A quiet night.', dir, send, account })).toEqual({ sent: true });
    expect(outbox.message).toContain('To: <me@example.test>');
    expect(outbox.message).not.toContain('secretword');
    expect(existsSync(outbox.messageFile)).toBe(false);
    for (const name of ['morning-email.txt', 'morning-email.html']) {
      const kept = readFileSync(join(dir, name), 'utf8');
      expect(kept).toContain('A quiet night.');
      expect(kept).not.toContain('me@example.test');
    }
  });
});
