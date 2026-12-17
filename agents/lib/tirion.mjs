import { writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './env.mjs';
import { runCommand } from './proc.mjs';

const GOOGLE_KEY = /AIza[0-9A-Za-z_-]{30,}/g;
const GH_TOKEN = /gho_[A-Za-z0-9_*]*|ghp_[A-Za-z0-9_]*|github_pat[A-Za-z0-9_]*|ghu_[A-Za-z0-9_]*|ghs_[A-Za-z0-9_]*/g;
const AWS_KEY = /AKIA[0-9A-Z]{16}/g;
const SLACK_KEY = /xox[baprs]-[0-9A-Za-z-]{10,}/g;
const PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----/gs;

export function redactSecrets(text, explicit = []) {
  let out = String(text ?? '');
  for (const secret of explicit) {
    if (secret && typeof secret === 'string' && secret.length >= 6) {
      out = out.split(secret).join('[REDACTED]');
    }
  }
  out = out
    .replace(GOOGLE_KEY, '[REDACTED_GOOGLE]')
    .replace(GH_TOKEN, '[REDACTED_GH]')
    .replace(AWS_KEY, '[REDACTED_AWS]')
    .replace(SLACK_KEY, '[REDACTED_SLACK]')
    .replace(PRIVATE_KEY, '[REDACTED_KEY]');
  return out;
}

export function buildTirionArgs({ requestFile, cwd, providerProfile, baseModel } = {}) {
  return [
    '--prompt',
    `@${requestFile}`,
    '--format',
    'jsonl',
    '--prompt-permission-mode',
    'allow-and-record',
    '--mode',
    'build',
    '--access',
    'auto',
    '--build-provider-profile',
    providerProfile || config.tirion.providerProfile,
    '--build-base-model',
    baseModel || config.tirion.baseModel,
    '-C',
    cwd || config.repoRoot
  ];
}

export function parseStream(jsonlText) {
  const counts = {};
  let sessionId = null;
  let answerText = '';
  let retries = 0;
  let toolCalls = 0;
  for (const line of String(jsonlText || '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let event;
    try {
      event = JSON.parse(trimmed);
    } catch {
      continue;
    }
    const type = event.type || 'unknown';
    counts[type] = (counts[type] || 0) + 1;
    const data = event.data;
    if (type === 'stream_header' && data && typeof data === 'object') {
      sessionId = data.session_id || sessionId;
    }
    if (type === 'text_delta' && data && typeof data === 'object') {
      const t = data.delta || data.text || data.content || '';
      if (typeof t === 'string') answerText += t;
    }
    if (type === 'provider_retry' || type === 'service_recovery') retries += 1;
    if (type === 'tool_call_started') toolCalls += 1;
  }
  return { sessionId, counts, answerText: answerText.trim(), retries, toolCalls };
}

export async function runTirionFix({
  requestFile,
  cwd = config.repoRoot,
  timeoutMs = 480000,
  secrets = [],
  jsonlPath,
  errPath
} = {}) {
  const args = buildTirionArgs({ requestFile, cwd });
  const res = await runCommand('tirion', args, { cwd, timeoutMs });
  const explicit = [config.sonar.token, config.googleApiKey, ...secrets].filter(Boolean);
  const stdout = redactSecrets(res.stdout || '', explicit);
  const stderr = redactSecrets(res.stderr || '', explicit);
  if (jsonlPath) {
    try {
      writeFileSync(jsonlPath, stdout);
    } catch {}
  }
  if (errPath) {
    try {
      writeFileSync(errPath, stderr);
    } catch {}
  }
  const parsed = parseStream(stdout);
  return {
    exitCode: res.code,
    timedOut: res.timedOut,
    signal: res.signal,
    stderrTail: stderr.slice(-600),
    jsonlPath: jsonlPath || null,
    ...parsed
  };
}

export async function exportTirionSession(sessionId, { cwd = config.repoRoot, outPath } = {}) {
  if (!sessionId || !outPath) return { code: null, skipped: true };
  const args = ['sessions', 'export', sessionId, '--json', '--incident-analysis', '--output', outPath];
  const res = await runCommand('tirion', args, { cwd, timeoutMs: 90000 });
  return { code: res.code, ok: res.code === 0 && existsSync(outPath), stderrTail: (res.stderr || '').slice(-300) };
}

export { join };
