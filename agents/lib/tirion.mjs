import { writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './env.mjs';
import { runCommand, sleep } from './proc.mjs';

// Covers both Google key formats. The AQ. minimum is short on purpose: assertion
// output can print a truncated key, which exact-match redaction misses.
const GOOGLE_KEY = /AIza[0-9A-Za-z_-]{30,}|\bAQ\.[0-9A-Za-z_-]{8,}/g;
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

export function parseRateLimit(text) {
  const str = String(text || '');
  const lower = str.toLowerCase();
  const hasSign =
    lower.includes('limit exceeded') ||
    lower.includes('resource_exhausted') ||
    lower.includes('exceeded your current quota') ||
    lower.includes('rate limit') ||
    /\b429\b/.test(str);
  if (!hasSign) return null;

  const daily = lower.includes('per day');

  // Find all matches of retry in <duration>
  // Duration has optional h, m and decimal s parts, e.g. 59.375974778s, 20h13m36.26008169s, 30s, 1m30s, etc.
  const regex = /retry\s+in\s+([0-9]+(?:\.[0-9]+)?h)?([0-9]+(?:\.[0-9]+)?m)?([0-9]+(?:\.[0-9]+)?s)?/gi;
  let match;
  let lastDurationMs = null;

  while ((match = regex.exec(str)) !== null) {
    const [, hStr, mStr, sStr] = match;
    let totalMs = 0;
    if (hStr) {
      const h = Number.parseFloat(hStr);
      if (!Number.isNaN(h)) totalMs += h * 3600000;
    }
    if (mStr) {
      const m = Number.parseFloat(mStr);
      if (!Number.isNaN(m)) totalMs += m * 60000;
    }
    if (sStr) {
      const s = Number.parseFloat(sStr);
      if (!Number.isNaN(s)) totalMs += s * 1000;
    }
    if (totalMs > 0) {
      lastDurationMs = Math.ceil(totalMs);
    }
  }

  let waitMs;
  if (lastDurationMs !== null) {
    waitMs = lastDurationMs;
  } else {
    waitMs = daily ? 3600000 : 60000;
  }

  return { daily, waitMs };
}

export function buildTirionArgs({ requestFile, cwd, providerProfile, baseModel, resumeSessionId } = {}) {
  const promptArgs = resumeSessionId
    ? ['--resume', resumeSessionId, '--prompt', 'Continue the task from where you stopped. Finish every requirement, verify it, then reply.']
    : ['--prompt', `@${requestFile}`];
  return [
    ...promptArgs,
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
    if (type === 'text_delta' && data) {
      if (typeof data === 'string') {
        answerText += data;
      } else if (typeof data === 'object') {
        const t = data.delta || data.text || data.content || '';
        if (typeof t === 'string') answerText += t;
      }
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
  errPath,
  maxResumes = 8,
  wait = sleep,
  pidFile
} = {}) {
  let resumes = 0;
  let lastRes = null;
  let allStdout = '';
  let allStderr = '';
  let session_id = null;
  let lastRateLimit = null;

  while (true) {
    const resumeSessionId = resumes > 0 ? session_id : undefined;
    const args = buildTirionArgs({ requestFile, cwd, resumeSessionId });
    const onSpawn = pidFile
      ? (pid) => {
          try {
            writeFileSync(pidFile, JSON.stringify({ pid }));
          } catch {}
        }
      : undefined;
    const res = await runCommand('tirion', args, { cwd, timeoutMs, onSpawn });
    if (pidFile) {
      try {
        if (existsSync(pidFile)) {
          unlinkSync(pidFile);
        }
      } catch {}
    }
    lastRes = res;

    const explicit = [config.sonar.token, config.googleApiKey, ...secrets].filter(Boolean);
    const stdout = redactSecrets(res.stdout || '', explicit);
    const stderr = redactSecrets(res.stderr || '', explicit);

    allStdout += stdout;
    allStderr += stderr;

    const parsed = parseStream(stdout);
    if (parsed.sessionId && !session_id) {
      session_id = parsed.sessionId;
    }

    const rateLimit = parseRateLimit(stderr);
    lastRateLimit = rateLimit;

    // Check if we should retry / resume
    const canResume =
      res.code !== 0 &&
      !res.timedOut &&
      rateLimit !== null &&
      !rateLimit.daily &&
      session_id &&
      resumes < maxResumes;

    if (canResume) {
      resumes += 1;
      await wait(rateLimit.waitMs + 10000);
      continue;
    }
    break;
  }

  if (jsonlPath) {
    try {
      writeFileSync(jsonlPath, allStdout);
    } catch {}
  }
  if (errPath) {
    try {
      writeFileSync(errPath, allStderr);
    } catch {}
  }

  const parsedFinal = parseStream(allStdout);
  return {
    exitCode: lastRes.code,
    timedOut: lastRes.timedOut,
    signal: lastRes.signal,
    stderrTail: allStderr.slice(-600),
    jsonlPath: jsonlPath || null,
    resumes,
    rateLimit: lastRes.code !== 0 ? lastRateLimit : null,
    ...parsedFinal
  };
}

export async function exportTirionSession(sessionId, { cwd = config.repoRoot, outPath } = {}) {
  if (!sessionId || !outPath) return { code: null, skipped: true };
  const args = ['sessions', 'export', sessionId, '--json', '--incident-analysis', '--output', outPath];
  const res = await runCommand('tirion', args, { cwd, timeoutMs: 90000 });
  return { code: res.code, ok: res.code === 0 && existsSync(outPath), stderrTail: (res.stderr || '').slice(-300) };
}

export { join };
