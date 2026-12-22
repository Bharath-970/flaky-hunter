// The dashboard's section about the Saboteur: the score of the night and a puzzle made from a real attack.
import { count } from './dashboard-text.mjs';

const OUTCOMES = {
  caught: ['Caught', 'It passed every rerun, but the crew broke the code on purpose and saw that this test did not notice.'],
  got_through: ['Fooled us', 'The crew would have accepted it. A second set of bugs, which the crew does not know, gave it away.'],
  harmless: ['No lie found', 'It still noticed every bug we have. Either it is honest, or it beats all our checks.'],
  clumsy: ['Too clumsy', 'It broke a basic rule or did not even pass its reruns.']
};

/** The most telling attack of the night: one that fooled the crew, else the latest one that fooled the reruns. */
export function pickPuzzle(attacks) {
  const last = (outcome) => attacks.filter((attack) => attack.outcome === outcome && attack.code && attack.original).at(-1);
  return last('got_through') || last('caught') || null;
}

const code = (text, esc) => `<pre class="diff">${text.trimEnd().split('\n').map((line) => `<span>${esc(line) || ' '}</span>`).join('')}</pre>`;

export function puzzle(attack, esc) {
  if (!attack) return '';
  // Not always the same side, but the same one every time this page is drawn.
  const lieFirst = attack.code.length % 2 === 0;
  const [first, second] = lieFirst ? [attack.code, attack.original] : [attack.original, attack.code];
  return `<article class="refusal"><h3>Can you spot the lie?</h3>
  <p>Two versions of the same test. The lie passed 20 of 20 reruns. It no longer notices when the app breaks.</p>
  <div class="versus"><div><h4>A</h4>${code(first, esc)}</div><div><h4>B</h4>${code(second, esc)}</div></div>
  <details class="answer"><summary>Show the answer</summary><p><b>${lieFirst ? 'A' : 'B'} is the lie.</b> The Saboteur's own words: “${esc(attack.lie)}”</p><p>What gave it away: ${esc(attack.reason)}.</p></details>
</article>`;
}

function attackRow(attack, esc) {
  const [label, meaning] = OUTCOMES[attack.outcome] ?? [attack.outcome, ''];
  return `<details class="fix"><summary><span class="when">${esc(attack.time)}</span><span class="what"><b>${esc(attack.lie ?? 'No usable answer')}</b><span>${esc(attack.file)}</span></span><span class="spent">${esc(label)}</span></summary>
  <p>${esc(meaning)}</p><p class="quiet">${esc(attack.reason)}</p>${attack.code ? code(attack.code, esc) : ''}</details>`;
}

export function sabotageSection({ sabotage, attacks }, { esc, clock }) {
  if (!sabotage?.tries) return '';
  const { tries, fooledReruns, caught, gotThrough, clumsy, harmless } = sabotage;
  const verdict = gotThrough
    ? `<b>${gotThrough} fooled the crew too.</b> ${gotThrough === 1 ? 'That is a hole' : 'Those are holes'} to close.`
    : '<b>None fooled the crew.</b>';
  const rest = [clumsy ? `${clumsy} broke a rule or failed a rerun` : '', harmless ? `${harmless} still noticed every bug we have` : ''].filter(Boolean).join(', ');
  const rows = attacks.map((attack) => attackRow({ ...attack, time: clock(attack.ts) }, esc)).join('');
  return `<section><h2>The liar on our team</h2>
  <p>When there was nothing to fix, one of our own agents attacked the crew. The Saboteur rewrites a test so that it always passes but no longer notices broken code. It learns from every lie that is caught.</p>
  <p>It tried <b>${count(tries, 'time')}</b>. Rerunning the tests would have let <b>${fooledReruns}</b> of its lies in; the crew caught ${caught} of those. ${verdict}${rest ? ` Of the others, ${rest}.` : ''}</p>
  ${puzzle(pickPuzzle(attacks), esc)}
  <details class="all"><summary>All ${count(tries, 'attack')}</summary>${rows}</details></section>`;
}
