import { test, describe, expect } from 'vitest';
import { numbersIn, checkNote } from '../note-check.mjs';

describe('numbersIn', () => {
  test('extracts digits and spelled out numbers', () => {
    const s = numbersIn('We have 20 items, 6.2 percent, and 1,204 total. Time 11:36. Score 20/20. two to twelve often');
    expect(s.has(20)).toBe(true);
    expect(s.has(6.2)).toBe(true);
    expect(s.has(1204)).toBe(true);
    expect(s.has(11)).toBe(true);
    expect(s.has(36)).toBe(true);
    expect(s.has(2)).toBe(true);
    expect(s.has(12)).toBe(true);
    expect(s.has('often')).toBe(false);
  });

  test('handles null/undefined/empty input gracefully', () => {
    expect(numbersIn(null).size).toBe(0);
    expect(numbersIn(undefined).size).toBe(0);
    expect(numbersIn('').size).toBe(0);
  });
});

describe('checkNote', () => {
  const brief = 'Logs show 1,204 requests, 6 errors, and two warnings at 11:36. six occurs too.';

  test('handles valid note', () => {
    const res = checkNote({ note: 'Had 1,204 requests and two warnings.', brief });
    expect(res.ok).toBe(true);
    expect(res.note).toBe('Had 1,204 requests and two warnings.');
  });

  test('cleans markdown characters and whitespace', () => {
    const res = checkNote({ note: '   *Hello* #world`!_   ', brief });
    expect(res.ok).toBe(true);
    expect(res.note).toBe('Hello world!');
  });

  test('rejects empty note', () => {
    expect(checkNote({ note: '   ', brief })).toEqual({
      ok: false,
      note: null,
      reason: 'the note is empty'
    });
    expect(checkNote({ brief })).toEqual({
      ok: false,
      note: null,
      reason: 'the note is empty'
    });
    expect(checkNote()).toEqual({
      ok: false,
      note: null,
      reason: 'the note is empty'
    });
  });

  test('rejects note that is too long', () => {
    const longNote = 'a'.repeat(701);
    expect(checkNote({ note: longNote, brief })).toEqual({
      ok: false,
      note: null,
      reason: 'the note is too long'
    });
  });

  test('rejects note with links', () => {
    expect(checkNote({ note: 'Check https://example.com', brief })).toEqual({
      ok: false,
      note: null,
      reason: 'the note contains a link'
    });
    expect(checkNote({ note: 'Check www.example.com', brief })).toEqual({
      ok: false,
      note: null,
      reason: 'the note contains a link'
    });
    expect(checkNote({ note: 'Check http://example.com', brief })).toEqual({
      ok: false,
      note: null,
      reason: 'the note contains a link'
    });
  });

  test('rejects numbers not in brief', () => {
    const res = checkNote({ note: 'We found seven errors.', brief });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('not in the logs: 7');
  });

  test('handles 1,204 matching 1204', () => {
    const res = checkNote({ note: 'Processed 1,204 items.', brief: 'Total 1204 processed.' });
    expect(res.ok).toBe(true);
  });

  test('handles word case insensitivity for numbers like six', () => {
    const res = checkNote({ note: 'SIX errors occurred.', brief: 'six errors' });
    expect(res.ok).toBe(true);
  });
});

describe('numbers glued to letters', () => {
  test('finds them, so a made-up 9h cannot slip through', () => {
    expect(checkNote({ note: 'It ran for 9h.', brief: 'It ran for 6h.' }).reason).toBe('not in the logs: 9');
    expect(checkNote({ note: 'It ran for 6h, 20x.', brief: '6 hours, 20 times' }).ok).toBe(true);
  });
});
