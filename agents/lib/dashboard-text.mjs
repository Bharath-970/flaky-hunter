// The dashboard's plain words, shared by the page and by the brief the Reporter agent writes from.
export const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const isIssue = (fix) => fix.kind === 'issue';

export function clock(iso, timeZone) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(iso));
}

export function day(iso, timeZone) {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone }).format(new Date(iso));
}

export function headline({ fixes, refused, cycles, stillFlaky = [] }) {
  const issues = fixes.filter(isIssue).length;
  const tests = fixes.length - issues;
  const parts = [];
  if (tests) parts.push(`${count(tests, 'flaky test')} fixed.`);
  if (issues) parts.push(`${count(issues, 'Sonar issue')} fixed.`);
  if (!fixes.length) parts.push(refused.length || stillFlaky.length ? 'Nothing merged.' : 'Nothing needed fixing.');
  if (refused.length) parts.push(`${count(refused.length, 'bad fix', 'bad fixes')} refused.`);
  if (!fixes.length && !refused.length) parts.push(`${count(cycles.length, 'suite run')} checked.`);
  return parts.join(' ');
}

const sentence = (text) => `${text.charAt(0).toUpperCase()}${text.slice(1)}${text.endsWith('.') ? '' : '.'}`;

/** Why a fix was refused, in words someone who never saw the crew can follow. */
export function refusalText(reason) {
  const missed = /^fix no longer catches: (.+)$/.exec(reason);
  const strayed = /^unrelated change: (.+)$/.exec(reason);
  if (strayed) return `It also changed a file that has nothing to do with the job (${strayed[1]}).`;
  if (!missed) return sentence(reason);
  return `The crew broke the code on purpose (${missed[1]}) and this version of the test still passed. It would have hidden a real bug.`;
}

export function restartText({ stoppedAt, startedAt, flake, step, steps }, timeZone) {
  const resumed = step ? ` It picked up "${flake}" at step ${step} of ${steps}, without redoing the earlier ones.` : '';
  return `The crew stopped at ${clock(stoppedAt, timeZone)} and was started again at ${clock(startedAt, timeZone)}.${resumed}`;
}

/** What stopped a fix, for someone who does not know the crew's parts. */
export const errorText = (reason) => (String(reason).startsWith('Model provider') ? 'the connection to the AI model dropped' : `an error stopped it (${reason})`);

export function troubles({ restarts, pauses, errors, retriedErrors = 0, unfinished = [], corrections = [] }, timeZone) {
  const items = restarts.map((restart) => restartText(restart, timeZone));
  if (pauses) items.push(`The model's usage limit paused fixing ${count(pauses, 'time')}.`);
  items.push(...unfinished.map(({ flake, reason }) => `The fix for "${flake}" was never finished: ${errorText(reason)}.`));
  if (retriedErrors) items.push(`${count(retriedErrors, 'step')} failed with an error and had to be done again.`);
  const others = errors - retriedErrors - unfinished.length;
  if (others > 0) items.push(`${count(others, 'step')} failed with an error and did not lead to a merge.`);
  items.push(...corrections.map((text) => `Corrected later: ${text}`));
  return items.length ? items : ['No crashes, no errors, no usage limits.'];
}

function fixLine(fix) {
  const repaired = fix.sentBack.length && !fix.sentBackFailed ? ' SonarQube objected to the first version, and Tirion repaired it.' : '';
  const what = isIssue(fix) ? 'the SonarQube issue' : 'the flaky test';
  const tries = fix.attempts > 1 ? ` on try ${fix.attempts}` : '';
  return `Fixed and merged${tries}: ${what} "${fix.flake}" (pull request ${fix.pr}).${repaired}`;
}

function refusalLine({ flake, reason, mergedLater }) {
  return `Refused a fix for "${flake}". ${refusalText(reason)} ${mergedLater ? 'A later version was good and was merged.' : 'Nothing was merged for it.'}`;
}

function sabotageLine(sabotage) {
  if (!sabotage?.tries) return '';
  const { tries, fooledReruns, gotThrough } = sabotage;
  const verdict = gotThrough ? `${gotThrough} of them also fooled the crew, which means our checks have a hole.` : 'None of them fooled the crew.';
  return `While there was nothing to fix, our own Saboteur agent wrote ${count(tries, 'test')} that tried to lie, as a drill. ${fooledReruns} of them passed every rerun. ${verdict} All of them were thrown away.`;
}

/** The night in plain sentences. The Reporter agent writes from this, and its numbers are checked against it. */
export function dashboardBrief(facts, { timeZone = localZone(), planted = [] } = {}) {
  const { start, end, hours, cycles, greenAtEnd, fixes, refused, stillFlaky } = facts;
  const onPurpose = fixes.filter((fix) => planted.includes(fix.flake)).length;
  const failing = cycles.filter((cycle) => cycle.failed).length;
  return [
    `The crew worked alone from ${clock(start, timeZone)} to ${clock(end, timeZone)}, ${hours} hours.`,
    `Summary: ${headline(facts)}`,
    planted.length ? `Before the run, ${count(planted.length, 'test')} had been made flaky on purpose to test the crew. The crew fixed ${onPurpose} of those ${planted.length}.` : '',
    `It ran the whole test suite ${count(cycles.length, 'time')}, and ${failing} of those runs had failures.${greenAtEnd > 1 ? ` The last ${greenAtEnd} in a row were clean.` : ''}`,
    ...fixes.map(fixLine),
    ...refused.map(refusalLine),
    sabotageLine(facts.sabotage),
    ...troubles(facts, timeZone),
    stillFlaky.length
      ? `A person should look at ${count(stillFlaky.length, 'test')} that still sometimes passes and sometimes fails. Test names: ${stillFlaky.map((test) => `"${test.id}"`).join(', ')}.`
      : 'Nothing is waiting for a person.'
  ]
    .filter(Boolean)
    .join('\n');
}
