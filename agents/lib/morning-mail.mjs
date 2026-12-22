// The morning email: the night in ASCII, 60 characters wide, readable as plain text and in a dark HTML version.
// Everything in it comes from the same facts as the dashboard.
import { spawn } from 'node:child_process';
import { clock, count, day, headline, isIssue, localZone, refusalText, troubles } from './dashboard-text.mjs';

const WIDTH = 60;
const BANNER = [
  ' ___ _      _   _  ____   __  _  _ _   _ _  _ _____ ___ ___ ',
  '| __| |    /_\\ | |/ /\\ \\ / / | || | | | | \\| |_   _| __| _ \\',
  '| _|| |__ / _ \\| \' <  \\ V /  | __ | |_| | .` | | | | _||   /',
  '|_| |____/_/ \\_\\_|\\_\\  |_|   |_||_|\\___/|_|\\_| |_| |___|_|_\\'
];
const SKY = [
  '      .          *            .                  _..._      ',
  '  *          .          .            *         .\'::.  `.    ',
  '        .          *           .              :::::.    :   ',
  '   .        .              *         .        \'::::\'   .\'   ',
  '       *          .   .          .       *      `\'...-\'     '
];

const rule = (title) => `--[ ${title} ]${'-'.repeat(Math.max(0, WIDTH - title.length - 6))}`;

/** Wraps text at the width, with an indent for every line and an optional bullet on the first. */
export function wrap(text, indent = '  ', bullet = indent) {
  const lines = [];
  let line = bullet;
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    if (line.length + word.length > WIDTH && line.trim() && line !== bullet) {
      lines.push(line.trimEnd());
      line = indent;
    }
    line += `${word} `;
  }
  return [...lines, line.trimEnd()];
}

/** The night as a bar chart: each column is a slice of the night, its height the worst suite run in it. */
export function nightChart({ start, end, cycles, fixes }, columns = WIDTH - 4) {
  const from = Date.parse(start);
  const span = Math.max(1, Date.parse(end) - from);
  const column = (iso) => Math.min(columns - 1, Math.max(0, Math.floor(((Date.parse(iso) - from) / span) * columns)));
  const failed = Array(columns).fill(null);
  for (const cycle of cycles) failed[column(cycle.ts)] = Math.max(failed[column(cycle.ts)] ?? 0, cycle.failed);
  const height = Math.min(4, Math.max(1, ...failed.map((n) => n ?? 0)));
  const rows = [];
  for (let level = height; level >= 1; level--) rows.push(failed.map((n) => ((n ?? 0) >= level ? '#' : ' ')).join(''));
  const merged = Array(columns).fill(' ');
  for (const fix of fixes) merged[column(fix.mergedAt)] = '^';
  return [...rows, failed.map((n) => (n === null ? ' ' : n ? '#' : '.')).join(''), merged.join('')].map((row) => `  ${row}`.trimEnd());
}

function sabotageLines(tally) {
  if (!tally?.tries) return [];
  const { tries, fooledReruns, gotThrough } = tally;
  const verdict = gotThrough ? `${gotThrough} fooled the crew too. The dashboard shows how.` : 'None fooled the crew.';
  return ['', rule('THE LIAR ON OUR TEAM'), ...wrap(`Our Saboteur agent wrote ${count(tries, 'test')} that tried to lie. ${fooledReruns} passed 20 of 20 reruns. ${verdict}`)];
}

export function mailText(facts, { timeZone = localZone(), note = null, link, art = true } = {}) {
  const { start, end, hours, cycles, fixes, refused, stillFlaky, sabotage } = facts;
  const bullets = (items, bullet) => items.flatMap((item) => wrap(item, ' '.repeat(bullet.length + 3), `  ${bullet} `));
  const needs = stillFlaky.length ? stillFlaky.map((test) => `${test.id} still fails at random.`) : ['Nothing. Go get your coffee.'];
  return [
    ...(art ? [...SKY, ...BANNER, ''] : []),
    `  ${day(start, timeZone)}`, `  ${clock(start, timeZone)} to ${clock(end, timeZone)}, ${hours} hours, nobody at the keyboard`, '',
    ...wrap(headline(facts).toUpperCase()), '',
    ...(note ? [...wrap(`"${note}"`), '    -- the Reporter agent', ''] : []),
    rule('THE NIGHT'), ...nightChart(facts), '', '  # tests failed   . all passed   ^ fix merged',
    `  ${count(cycles.length, 'full run')} of the test suite`,
    ...(fixes.length ? ['', rule('FIXED'), ...bullets(fixes.map((f) => `${f.flake} (${isIssue(f) ? 'Sonar issue, ' : ''}PR ${f.pr})`), '[x]')] : []),
    ...(refused.length ? ['', rule('REFUSED'), ...bullets(refused.map((r) => `${r.flake}: ${refusalText(r.reason)}`), '[!]')] : []),
    ...sabotageLines(sabotage),
    '', rule('WHAT WENT WRONG'), ...bullets(troubles(facts, timeZone), '-'),
    '', rule('NEEDS YOU'), ...bullets(needs, '-'),
    '', '='.repeat(WIDTH), '  Written by the crew itself.', ...(link ? [`  ${link}`] : []), ''
  ].join('\n');
}

const HTML = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const COLOURS = [
  [/^--\[.*$/, '#f2b63c'], [/^ {2}\[x\].*$/, '#a6dcb3'], [/^ {2}\[!\].*$/, '#f5b3a5'], [/^ {2}[# ]+$/, '#f0745c']
];

/** The text as HTML with inline colours, because mail clients drop style sheets. */
export function colourText(text, { art = true } = {}) {
  const colourOf = (line, i) => {
    if (art && i < SKY.length) return '#8fa0c8';
    if (art && i < SKY.length + BANNER.length) return '#f2b63c';
    return COLOURS.find(([pattern]) => pattern.test(line))?.[1];
  };
  return text.split('\n').map((line, i) => {
    const safe = line.replace(/[&<>]/g, (c) => HTML[c]);
    const colour = colourOf(line, i);
    return colour ? `<span style="color:${colour}">${safe}</span>` : safe;
  }).join('\n');
}

/** The mail on a night sky. */
export function mailHtml(text) {
  return `<!doctype html><html><body style="margin:0;background:#10141f"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#10141f"><tr><td align="center" style="padding:24px 8px"><pre style="display:inline-block;text-align:left;margin:0;color:#ece9e0;background:#10141f;font:13px/1.35 Menlo,Consolas,'Courier New',monospace">${colourText(text)}</pre></td></tr></table></body></html>\n`;
}

const base64 = (text) => Buffer.from(text, 'utf8').toString('base64').replace(/.{76}/g, '$&\r\n');

export function mailMessage({ address, subject, text, html, date = new Date() }) {
  const boundary = 'flaky-hunter-morning';
  const part = (type, body) => [`--${boundary}`, `Content-Type: ${type}; charset=utf-8`, 'Content-Transfer-Encoding: base64', '', base64(body)];
  return [
    `From: Flaky Hunter <${address}>`, `To: <${address}>`, `Subject: =?utf-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
    `Date: ${date.toUTCString()}`, 'MIME-Version: 1.0', `Content-Type: multipart/alternative; boundary="${boundary}"`, '',
    ...part('text/plain', text), ...part('text/html', html), `--${boundary}--`, ''
  ].join('\r\n');
}

/**
 * Sends the mail from the owner's Gmail account to that same address, and to nobody else.
 * The password goes to curl through its standard input, so it never shows up in the process list or a log.
 */
export function sendToOwner({ messageFile, address, password, run = spawn }) {
  if (!/^[^\s@"\\<>]+@[^\s@"\\<>]+$/.test(address || '') || !/^\w+$/.test(password || '')) return Promise.resolve({ sent: false, reason: 'no mail account is set up' });
  const settings = [
    'url = "smtps://smtp.gmail.com:465"', `mail-from = "${address}"`, `mail-rcpt = "${address}"`, `user = "${address}:${password}"`,
    `upload-file = ${JSON.stringify(messageFile)}`, 'silent', 'show-error', 'max-time = 60'
  ].join('\n');
  return new Promise((done) => {
    const child = run('curl', ['--config', '-'], { stdio: ['pipe', 'ignore', 'ignore'] });
    child.on('error', () => done({ sent: false, reason: 'curl could not start' }));
    child.on('close', (code) => done(code === 0 ? { sent: true } : { sent: false, reason: `the mail server refused it (curl ${code})` }));
    child.stdin.end(settings);
  });
}
