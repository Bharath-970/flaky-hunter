import { appendFileSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function appendJsonl(file, obj) {
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, JSON.stringify(obj) + '\n');
}

export function readJsonl(file) {
  if (!existsSync(file)) return [];
  try {
    const content = readFileSync(file, 'utf8');
    const lines = content.split('\n');
    const results = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        results.push(JSON.parse(trimmed));
      } catch {}
    }
    return results;
  } catch {
    return [];
  }
}

export function writeJson(file, obj) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(obj, null, 2) + '\n');
}

export function readJson(file, fallback) {
  if (!existsSync(file)) return fallback;
  try {
    const content = readFileSync(file, 'utf8');
    return JSON.parse(content);
  } catch {
    return fallback;
  }
}

export function createLogger({ name, file, echo = true }) {
  function log(level, msg, meta = {}) {
    const record = {
      ts: new Date().toISOString(),
      level,
      name,
      msg,
      ...meta
    };
    if (file) {
      try {
        appendJsonl(file, record);
      } catch {}
    }
    if (echo) {
      const metaKeys = Object.keys(meta);
      const metaStr = metaKeys.length > 0 ? ' ' + JSON.stringify(meta) : '';
      console.log(`[${record.ts}] ${level.toUpperCase()} ${name}: ${msg}${metaStr}`);
    }
  }

  return {
    info: (msg, meta) => log('info', msg, meta),
    warn: (msg, meta) => log('warn', msg, meta),
    error: (msg, meta) => log('error', msg, meta),
    event: (msg, meta) => log('event', msg, meta),
    debug: (msg, meta) => log('debug', msg, meta)
  };
}
