import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { appendJsonl, readJsonl, writeJson, readJson, createLogger } from '../logger.mjs';

describe('logger.mjs', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'logger-test-'));
  });

  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  });

  it('appendJsonl and readJsonl round-trip objects', () => {
    const filePath = path.join(tmpDir, 'test.jsonl');
    const obj1 = { a: 1, msg: 'hello' };
    const obj2 = { b: 2, msg: 'world' };

    appendJsonl(filePath, obj1);
    appendJsonl(filePath, obj2);

    const items = readJsonl(filePath);
    expect(items).toEqual([obj1, obj2]);
  });

  it('readJsonl returns [] for a missing file', () => {
    const missingPath = path.join(tmpDir, 'nonexistent.jsonl');
    expect(readJsonl(missingPath)).toEqual([]);
  });

  it('readJsonl skips corrupt or blank lines without throwing', () => {
    const filePath = path.join(tmpDir, 'corrupt.jsonl');
    fs.writeFileSync(filePath, '{"valid":true}\nnot valid json\n   \n{"valid2":false}\n');

    const items = readJsonl(filePath);
    expect(items).toEqual([{ valid: true }, { valid2: false }]);
  });

  it('writeJson and readJson round-trip objects and handle missing/invalid files', () => {
    const filePath = path.join(tmpDir, 'data.json');
    const data = { foo: 'bar', n: 42 };

    writeJson(filePath, data);
    expect(readJson(filePath)).toEqual(data);

    const missingPath = path.join(tmpDir, 'missing.json');
    expect(readJson(missingPath, { fallback: true })).toEqual({ fallback: true });

    const badPath = path.join(tmpDir, 'bad.json');
    fs.writeFileSync(badPath, 'bad json content');
    expect(readJson(badPath, 'default-val')).toEqual('default-val');
  });

  it('createLogger logs records with correct fields and handles echo', () => {
    const logPath = path.join(tmpDir, 'log.jsonl');
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const logger = createLogger({ name: 'TestLogger', file: logPath, echo: true });

    logger.info('info msg', { extra: 1 });
    logger.warn('warn msg', { extra: 2 });
    logger.error('error msg', { extra: 3 });
    logger.event('event msg', { extra: 4 });
    logger.debug('debug msg', { extra: 5 });

    consoleLogSpy.mockRestore();

    const records = readJsonl(logPath);
    expect(records.length).toBe(5);

    expect(records[0]).toMatchObject({
      level: 'info',
      name: 'TestLogger',
      msg: 'info msg',
      extra: 1
    });
    expect(records[0].ts).toBeDefined();

    expect(records[1].level).toBe('warn');
    expect(records[2].level).toBe('error');
    expect(records[3].level).toBe('event');
    expect(records[4].level).toBe('debug');
  });
});
