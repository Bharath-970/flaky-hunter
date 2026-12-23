// Gathers what the dashboard needs from the crew's own logs. Reads files, changes nothing.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readJsonl, readJson } from './logger.mjs';
import { classifyCycles } from './vitest.mjs';
import { collectFacts, tirionCost } from './run-facts.mjs';
import { heldUp } from './after-fix.mjs';
import { tally } from './sabotage-rules.mjs';

/** Dollars Tirion's sessions for one job cost at list price, over all its tries. Null when none was recorded. */
function jobCost(tirionDir, slug) {
  if (!existsSync(tirionDir)) return null;
  const known = readdirSync(tirionDir)
    .filter((name) => name === `${slug}-events.jsonl` || (name.startsWith(`${slug}-a`) && name.endsWith('-events.jsonl')))
    .map((name) => tirionCost(readFileSync(join(tirionDir, name), 'utf8')))
    .filter(Boolean);
  return known.length ? known.reduce((sum, cost) => sum + cost.usd, 0) : null;
}

const recent = (cycles) => cycles.slice(-12).map(({ ts, tests }) => ({ ts, tests: tests || [] }));

export function dashboardFacts({ runsDir, startedAt, now, until }) {
  const read = (name) => readJsonl(join(runsDir, name)).filter((row) => row.ts >= startedAt && (!until || row.ts <= until));
  const [cycles, merges, refusals, events] = ['cycles.jsonl', 'merges.jsonl', 'refusals.jsonl', 'pipeline.jsonl'].map(read);
  const attacks = read('sabotage.jsonl');
  const corrections = readJsonl(join(runsDir, 'corrections.jsonl')).filter((row) => row.run === startedAt).map((row) => row.text);

  const flakeStates = {};
  const costs = {};
  for (const slug of new Set([...merges, ...refusals].map((row) => row.slug).filter(Boolean))) {
    flakeStates[slug] = readJson(join(runsDir, 'state', `${slug}.json`), null) || {};
    const cost = jobCost(join(runsDir, 'tirion'), slug);
    if (cost !== null) costs[slug] = cost;
  }

  const facts = collectFacts({ startedAt, cycles, merges, refusals, events, flakeStates, costs, now });
  merges.forEach((merge, i) => {
    const job = flakeStates[merge.slug];
    Object.assign(facts.fixes[i], {
      kind: merge.kind || 'flake',
      message: job.flake?.message ?? null,
      held: heldUp({ cycles, flake: merge.flake, mergedAt: merge.ts, until: facts.end }),
      sentBack: job.sonarRounds ? job.sonarFindings || [] : [],
      sentBackFailed: job.sonarRoundFailed ?? null
    });
  });
  const fixed = new Set(merges.map((merge) => merge.flake));
  const stillFlaky = classifyCycles(recent(cycles)).flaky.filter((test) => !fixed.has(test.id));
  return { ...facts, stillFlaky, attacks, corrections, sabotage: tally(attacks), testRuns: cycles.reduce((sum, c) => sum + (c.tests || []).length, 0) };
}
