// The morning report as a web page: a replay of the night in moving ASCII art, with the readable report below it.
// The crew draws it after every run from the same facts as the dashboard. GitHub Pages serves it.
import { readFileSync } from 'node:fs';
import { pickPuzzle, puzzle } from './dashboard-sabotage.mjs';
import { clock, headline, isIssue, localZone } from './dashboard-text.mjs';
import { colourText, mailText } from './morning-mail.mjs';
import { COLS } from './night-show.mjs';

const CAUGHT_SCENES = 4; // More would drag. The others still show up in the log below the stage.

const PLAYER = readFileSync(new URL('./night-show.mjs', import.meta.url), 'utf8').replace(/^export /gm, '');
const HTML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (char) => HTML[char]);

/** One character per column of the stage: '#' when a suite run in that slice of the night failed. */
function chart({ start, end, cycles }) {
  const from = Date.parse(start);
  const span = Math.max(1, Date.parse(end) - from);
  const marks = Array(COLS).fill(' ');
  for (const { ts, failed } of cycles) {
    const column = Math.min(COLS - 1, Math.max(0, Math.floor(((Date.parse(ts) - from) / span) * COLS)));
    if (failed) marks[column] = '#';
    else if (marks[column] === ' ') marks[column] = '.';
  }
  return marks.join('');
}

export function showData(facts, timeZone = localZone()) {
  const { start, end, fixes, refused, restarts, attacks = [] } = facts;
  const caught = attacks.filter((attack) => attack.outcome === 'caught').slice(0, CAUGHT_SCENES);
  const events = [
    ...fixes.map((fix) => ({ at: fix.mergedAt, kind: isIssue(fix) ? 'issue' : 'fix', text: fix.flake, scene: true })),
    ...refused.map((refusal) => ({ at: refusal.at, kind: 'refused', text: refusal.flake, scene: true })),
    ...restarts.map(({ startedAt, step, steps }) => ({ at: startedAt, kind: 'crash', text: step ? `step ${step} of ${steps}` : 'nothing was lost', scene: true })),
    ...attacks.map((attack) => ({ at: attack.ts, kind: attack.outcome, text: attack.lie ?? 'no usable answer', scene: attack.outcome === 'got_through' || caught.includes(attack) }))
  ];
  const [hour, minute] = clock(start, timeZone).split(':').map(Number);
  return {
    start, end, startMinute: hour * 60 + minute, headline: headline(facts), chart: chart(facts),
    events: events.map((event) => ({ ...event, clock: clock(event.at, timeZone), text: event.text.length > 58 ? `${event.text.slice(0, 55)}...` : event.text }))
  };
}

const STYLE = `
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:#0b0f1c;color:#ece9e0;font:15px/1.5 Menlo,Consolas,"DejaVu Sans Mono","Courier New",monospace}
main{max-width:860px;margin:0 auto;padding:16px 12px 64px}
pre{margin:0;font-family:inherit}
#stage{--dawn:0;font-size:min(16px,calc((100vw - 28px)/${COLS}/.61));line-height:1.18;padding:.6em .3em;overflow:hidden;border:1px solid #2a3350;width:max-content;max-width:100%;margin:0 auto;
background:linear-gradient(to top,color-mix(in srgb,#a5502f calc(var(--dawn)*70%),#0b0f1c),color-mix(in srgb,#33254f calc(var(--dawn)*100%),#0b0f1c) 75%)}
#stage i{font-style:normal}
.s{color:#6b7aa6}.w{color:#fff}.m{color:#f6e7b0}.y{color:#f2b63c}.g{color:#a6dcb3}.r{color:#ff8a75}.d{color:#8b93a8}.b{color:#5f73b5}.p{color:#d59bf0}
nav{display:flex;flex-wrap:wrap;gap:4px 16px;justify-content:center;margin:10px 0 28px}
button,nav a{font:inherit;color:#f2b63c;background:none;border:0;padding:8px 4px;cursor:pointer;text-decoration:none}
button:hover,nav a:hover{color:#fff}
:focus-visible{outline:2px solid #f2b63c;outline-offset:2px}
.report{font-size:min(15px,calc((100vw - 28px)/60/.61));line-height:1.4;width:max-content;max-width:100%;margin:0 auto;overflow-x:auto}
h3{color:#f2b63c;font-size:1.1em;margin:40px 0 4px}h4{margin:12px 0 4px;color:#f2b63c}
.versus{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px}.versus>div{min-width:0}
.diff{border:1px dashed #44507a;padding:10px;overflow-x:auto;font-size:12px}.diff span{display:block}
summary{cursor:pointer;color:#f2b63c;padding:12px 0}
footer{margin-top:40px;color:#8b93a8;font-size:13px}a{color:#f2b63c}
`;

const BOOT = `
const byId = (id) => document.getElementById(id);
play({
  stage: byId('stage'), buttons: { replay: byId('replay'), pause: byId('pause'), speed: byId('speed') },
  data: JSON.parse(byId('night').textContent), nextFrame: (tick) => requestAnimationFrame(tick),
  still: matchMedia('(prefers-reduced-motion: reduce)').matches
});`;

/** The page itself. Everything that comes from tests or from a model is escaped, in the report and in the data. */
export function morningPage(facts, { note = null, timeZone = localZone(), repoUrl, dashboard = true, drawnAt = new Date().toISOString() } = {}) {
  const data = JSON.stringify(showData(facts, timeZone)).replace(/</g, '\\u003c');
  const report = mailText(facts, { timeZone, note, art: false });
  const links = [`<a href="${repoUrl}">[ the code ]</a>`, ...(dashboard ? ['<a href="dashboard.html">[ full dashboard ]</a>'] : [])].join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Good morning. ${esc(headline(facts))}</title>
<meta name="description" content="A replay of the night the Flaky Hunter crew worked alone, drawn by the crew itself.">
<style>${STYLE}</style></head><body><main>
<pre id="stage" role="img" aria-label="Animated replay of the night in ASCII art. The report below says the same in words."></pre>
<nav><button id="replay">[ replay ]</button><button id="pause">[ pause ]</button><button id="speed">[ 1x ]</button>${links}</nav>
<pre class="report">${colourText(report, { art: false })}</pre>
${puzzle(pickPuzzle(facts.attacks ?? []), esc)}
<footer>Every event and number here comes from the crew's own logs. The crew's code drew this page on ${esc(drawnAt.slice(0, 10))}.</footer>
</main>
<script type="application/json" id="night">${data}</script>
<script type="module">${PLAYER}${BOOT}</script>
</body></html>
`;
}
