// Draws the crew's dashboard from the facts of one run. One self-contained page: no scripts, no requests.
import { STYLE } from './dashboard-style.mjs';
import { sabotageSection } from './dashboard-sabotage.mjs';
import { clock, count, day, headline, isIssue, localZone, refusalText, troubles } from './dashboard-text.mjs';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
const percent = (n) => `${Math.round(n * 1000) / 10}%`;
const list = (items) => `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
const links = (pairs) => `<p class="links">${pairs.map(([url, label]) => `<a href="${esc(url)}">${esc(label)}</a>`).join('')}</p>`;

const CAUSES = {
  'race-ordering': 'a race',
  'timing-budget': 'a tight time limit',
  'shared-state': 'state shared between tests',
  randomness: 'random values',
  'clock-date': 'the clock',
  'environment-port': 'the environment',
  'upstream-flake': 'an unreliable service'
};

function masthead(facts, { timeZone, repoUrl, note }) {
  const { start, end, hours } = facts;
  const quote = note
    ? `<blockquote><p>${esc(note)}</p><cite>Written by the Reporter agent. Every number in it was checked against the logs before printing.</cite></blockquote>`
    : '';
  return `<header>
  <p class="brand"><a href="${esc(repoUrl)}">Flaky Hunter</a><span>${esc(day(start, timeZone))}</span></p>
  <h1>${esc(headline(facts))}</h1>
  <p class="lede">The crew worked alone from <b>${clock(start, timeZone)}</b> to <b>${clock(end, timeZone)}</b> (${hours} hours). Omega ran it, Tirion wrote every fix, and SonarQube had the last word on each merge.</p>
  ${quote}
</header>`;
}

function cycleBar({ ts, failed }, { left, worst, timeZone }) {
  const height = failed ? 35 + Math.round((65 * failed) / worst) : 22;
  const label = `${clock(ts, timeZone)}: ${failed ? `${count(failed, 'test')} failed` : 'all passed'}`;
  return `<i class="${failed ? 'red' : 'ok'}" style="left:${left};height:${height}%" title="${esc(label)}"></i>`;
}

function strip(facts, { timeZone }) {
  const { cycles, fixes, restarts, greenAtEnd, testRuns } = facts;
  if (!cycles.length) return '';
  const start = Date.parse(facts.start);
  const span = Math.max(1, Date.parse(facts.end) - start);
  const left = (iso) => percent(Math.min(1, Math.max(0, (Date.parse(iso) - start) / span)));
  const worst = Math.max(1, ...cycles.map((cycle) => cycle.failed));
  const failed = cycles.filter((cycle) => cycle.failed).length;

  const bars = cycles.map((cycle) => cycleBar(cycle, { left: left(cycle.ts), worst, timeZone })).join('');
  const stops = restarts
    .map((r) => `<b class="stop" style="left:${left(r.startedAt)}" title="${esc(`${clock(r.startedAt, timeZone)}: restarted`)}"></b>`)
    .join('');
  const merges = fixes
    .map((f) => `<a class="merge" href="#pr-${esc(f.pr)}" style="left:${left(f.mergedAt)}" title="${esc(`${clock(f.mergedAt, timeZone)}: fixed ${f.flake}`)}" aria-label="${esc(`Fixed ${f.flake}`)}"></a>`)
    .join('');
  const key = [
    ['ok', 'all passed'],
    ['red', 'something failed'],
    ...(fixes.length ? [['mend', 'a fix was merged']] : []),
    ...(restarts.length ? [['halt', 'the crew restarted']] : [])
  ];
  const failures = failed ? `${count(failed, 'run')} had failures.` : 'Nothing failed.';
  const calm = greenAtEnd > 1 ? ` The last ${greenAtEnd} in a row were clean.` : '';
  return `<section>
  <h2>Every run of the test suite, in order</h2>
  <div class="strip" role="img" aria-label="${esc(`${cycles.length} suite runs, ${failed} with failures`)}">${bars}${stops}</div>
  <div class="marks">${merges}</div>
  <p class="axis"><span>${clock(facts.start, timeZone)}</span><span>${clock(facts.end, timeZone)}</span></p>
  <p>The crew ran the whole suite ${count(cycles.length, 'time')}, ${testRuns.toLocaleString('en-US')} test results in all. ${failures}${calm}</p>
  <p class="key">${key.map(([name, label]) => `<span class="k ${name}">${label}</span>`).join('')}</p>
</section>`;
}

const DIFF_NOISE = /^(?:diff --git|index |--- |\+\+\+ |new file|old mode|new mode|\\ No newline)/;
const DIFF_CLASS = { '+': 'add', '-': 'del', '@': 'hunk' };

function diff(patch) {
  const lines = String(patch ?? '').split('\n').filter((line) => line && !DIFF_NOISE.test(line));
  if (!lines.length) return '<p class="quiet">No diff was saved for this one.</p>';
  return `<pre class="diff">${lines.map((line) => `<span class="${DIFF_CLASS[line[0]] || ''}">${esc(line)}</span>`).join('')}</pre>`;
}

function nextTry(item, fixes) {
  const merged = item.mergedLater ? fixes.find((fix) => fix.flake === item.flake) : null;
  if (!merged) return '<div><h4>What happened next</h4><p>No later fix passed, so nothing was merged.</p></div>';
  const proof = merged.bugsTotal ? `This one caught ${merged.bugsCaught} of ${merged.bugsTotal} deliberate bugs.` : 'This one passed every check.';
  return `<div><h4>What it merged instead</h4>${diff(merged.patch)}<p>Tirion got the reason and tried again. ${proof}</p></div>`;
}

function refusals({ refused, fixes }) {
  if (!refused.length) return '';
  const cards = refused.map(
    (item) => `<article class="refusal">
  <h3>${esc(item.flake)}</h3>
  <div class="versus"><div><h4>What it refused</h4>${diff(item.patch)}<p>${esc(refusalText(item.reason))}</p></div>${nextTry(item, fixes)}</div>
</article>`
  );
  return `<section><h2>What it refused to merge</h2>${cards.join('')}</section>`;
}

function proofItems(fix) {
  const reruns = String(fix.reruns ?? '?').replace('/', ' of ');
  if (isIssue(fix)) return [`full suite passed ${reruns} times`, 'no test touched, rule not silenced', `Sonar gate ${fix.gate}, issue gone`];
  const before = (fix.passes ?? 0) + (fix.failures ?? 0);
  return [
    `failed ${fix.failures ?? '?'} of ${before || '?'} runs before`,
    `passed ${reruns} after`,
    `caught ${fix.bugsCaught ?? '?'} of ${fix.bugsTotal ?? '?'} deliberate bugs`,
    `Sonar gate ${fix.gate}`
  ];
}

function heldText(fix) {
  const { held } = fix;
  if (isIssue(fix) || !held?.runs) return '';
  const text = held.failures
    ? `No. It failed ${held.failures} of ${held.runs} later runs, so look at this one.`
    : `Yes. The crew ran it ${count(held.runs, 'more time')} before the run ended, with no failures.`;
  return `<p><b>Did it hold?</b> ${text}</p>`;
}

function sentBackText({ sentBack, sentBackFailed }) {
  if (!sentBack.length) return '';
  const outcome = sentBackFailed
    ? `The repair did not pass (${esc(sentBackFailed)}), so the crew kept the first version.`
    : 'Tirion got these findings, and the merged version is the repaired one.';
  return `<p><b>SonarQube sent it back.</b> ${outcome}</p>${list(sentBack.map(esc))}`;
}

function fixSummary(fix, planted) {
  if (isIssue(fix)) return `${fix.message ?? ''} Found by SonarQube in the crew's own code.`;
  const cause = CAUSES[fix.cause] ? `Caused by ${CAUSES[fix.cause]}. ` : '';
  const tries = fix.attempts > 1 ? ` on try ${fix.attempts}` : '';
  return `${cause}Fixed${tries}.${planted.includes(fix.flake) ? ' Made flaky on purpose to test the crew.' : ''}`;
}

function fixRow(fix, { repoUrl, timeZone, planted }) {
  const spent = [fix.minutes === null ? '' : `${fix.minutes} min`, fix.usd ? `$${fix.usd.toFixed(3)}` : ''].filter(Boolean).join(', ');
  return `<details class="fix" id="pr-${esc(fix.pr)}">
  <summary><span class="when">${clock(fix.mergedAt, timeZone)}</span><span class="what"><b>${esc(fix.flake)}</b><span>${esc(fixSummary(fix, planted))}</span></span><span class="spent">${spent}</span></summary>
  <ul class="proof">${proofItems(fix).map((item) => `<li>${esc(item)}</li>`).join('')}</ul>
  ${heldText(fix)}${sentBackText(fix)}
  ${fix.evidence ? `<p><b>The Diagnoser agent's reading.</b> ${esc(fix.evidence)}</p>` : ''}
  ${diff(fix.patch)}
  ${links([
    [`${repoUrl}/pull/${fix.pr}`, `Pull request ${fix.pr}`],
    [`${repoUrl}/blob/main/runs/proofs/pr-${fix.pr}.json`, 'Omega proof'],
    [`${repoUrl}/blob/main/runs/gate/pr-${fix.pr}.json`, 'Sonar gate']
  ])}
</details>`;
}

function fixList(facts, options) {
  if (!facts.fixes.length) return '';
  return `<section><h2>What it fixed</h2>${facts.fixes.map((fix) => fixRow(fix, options)).join('')}</section>`;
}

function closing(facts, { timeZone }) {
  const needs = facts.stillFlaky.length
    ? facts.stillFlaky.map((t) => `<b>${esc(t.id)}</b> still fails at random (${t.failures} of the last ${t.passes + t.failures} runs).`)
    : ['Nothing. Every flaky test it found is fixed.'];
  return `<section class="pair">
  <div><h2>What went wrong</h2>${list(troubles(facts, timeZone).map(esc))}</div>
  <div><h2>What needs you</h2>${list(needs)}</div>
</section>`;
}

function footer(facts, { repoUrl, logFile }) {
  const logs = [
    ...(logFile ? [[logFile, 'console log']] : []),
    ['cycles.jsonl', 'every suite run'],
    ['pipeline.jsonl', 'every step'],
    ['merges.jsonl', 'merges'],
    ['refusals.jsonl', 'refusals'],
    ['sabotage.jsonl', 'attacks'],
    ['ledger.json', 'decision ledger']
  ];
  const cost = facts.usd === null ? '' : ` Tirion's model use came to about $${facts.usd.toFixed(2)} at list price.`;
  return `<footer>
  <p>The crew drew this page itself when the run ended, from the same logs you can open here.${cost}</p>
  ${links(logs.map(([name, label]) => [`${repoUrl}/blob/main/runs/${name}`, label]))}
</footer>`;
}

export function renderDashboard(facts, { repoUrl, timeZone = localZone(), note = null, planted = [], logFile = null } = {}) {
  const options = { repoUrl, timeZone, note, planted, logFile };
  const liar = () => sabotageSection(facts, { esc, clock: (iso) => clock(iso, timeZone) });
  const sections = [masthead, strip, refusals, liar, fixList, closing, footer].map((draw) => draw(facts, options));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(headline(facts))} Flaky Hunter</title>
<style>${STYLE}</style>
</head>
<body><main>
${sections.filter(Boolean).join('\n')}
</main></body>
</html>
`;
}
