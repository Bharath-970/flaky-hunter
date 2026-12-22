const NUMBER_WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

/** Every number in the text, written in digits or as a word from two to twelve. */
export function numbersIn(text) {
  const source = String(text ?? '');
  const digits = (source.match(/\d[\d,]*(?:\.\d+)?/g) || []).map((token) => Number(token.replaceAll(',', '')));
  const words = (source.toLowerCase().match(/[a-z]+/g) || []).filter((word) => Object.hasOwn(NUMBER_WORDS, word));
  return new Set([...digits, ...words.map((word) => NUMBER_WORDS[word])]);
}

const refuse = (reason) => ({ ok: false, note: null, reason });

/** Decides whether the agent's note may be printed. A number that is not in the brief means it was made up. */
export function checkNote({ note, brief } = {}) {
  const cleaned = String(note ?? '')
    .replace(/[*#`_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return refuse('the note is empty');
  if (cleaned.length > 700) return refuse('the note is too long');
  if (/https?:\/\/|www\./i.test(cleaned)) return refuse('the note contains a link');
  const known = numbersIn(brief);
  const madeUp = [...numbersIn(cleaned)].filter((n) => !known.has(n));
  return madeUp.length ? refuse(`not in the logs: ${madeUp.join(', ')}`) : { ok: true, note: cleaned, reason: null };
}
