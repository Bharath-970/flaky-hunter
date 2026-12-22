import { Script } from 'node:vm';
import { describe, it, expect } from 'vitest';
import { morningPage, showData } from '../morning-page.mjs';

const bad = '</script><img src=x onerror=alert(1)>';
const caught = (n) => ({ ts: `2026-12-20T0${n}:30:00.000Z`, file: 'tests/a.test.mjs', outcome: 'caught', lie: `${bad} ${n}`, reason: bad, code: `${bad}\n`, original: 'real\n' });
const facts = {
  start: '2026-12-20T00:00:00.000Z', end: '2026-12-20T08:00:00.000Z', hours: 8, pauses: 0, errors: 0, stillFlaky: [],
  cycles: [{ ts: '2026-12-20T00:01:00.000Z', failed: 2 }, { ts: '2026-12-20T08:00:00.000Z', failed: 0 }],
  fixes: [{ kind: 'flake', flake: bad, pr: 1, mergedAt: '2026-12-20T00:40:00.000Z' }],
  refused: [{ at: '2026-12-20T00:30:00.000Z', flake: 'x'.repeat(90), reason: 'fix no longer catches: a:b' }],
  restarts: [{ stoppedAt: '2026-12-20T02:00:00.000Z', startedAt: '2026-12-20T02:01:00.000Z', flake: 'x', step: 4, steps: 6 }],
  attacks: [1, 2, 3, 4, 5, 6].map(caught), sabotage: { tries: 6, fooledReruns: 6, gotThrough: 0 }
};
const html = morningPage(facts, { timeZone: 'UTC', repoUrl: 'https://example.test/repo', note: 'A calm night.', drawnAt: '2026-12-20T08:01:00.000Z' });

describe('morning page', () => {
  it('puts every event in the show, but gives only the first lies a scene', () => {
    const { events, chart, startMinute } = showData(facts, 'UTC');
    expect(events).toHaveLength(9);
    expect(events.filter((e) => e.kind === 'caught' && e.scene)).toHaveLength(4);
    expect(events.find((e) => e.kind === 'refused').text).toHaveLength(58);
    expect(events.find((e) => e.kind === 'crash')).toMatchObject({ clock: '02:01', text: 'step 4 of 6' });
    expect([startMinute, chart[0], chart.at(-1)]).toEqual([0, '#', '.']);
  });

  it('lets nothing from a test or a model become markup', () => {
    expect(html).not.toContain('<img');
    expect(html.match(/<\/script>/g)).toHaveLength(2);
  });

  it('carries its data and a player that parses', () => {
    const [, json] = html.match(/id="night">(.*?)<\/script>/s);
    expect(JSON.parse(json).events[0].text).toContain('</script>');
    const [, player] = html.match(/<script type="module">(.*?)<\/script>/s);
    expect(() => new Script(player)).not.toThrow();
  });

  it('says the same in words, with the puzzle', () => {
    for (const part of ['"A calm night."', 'THE LIAR ON OUR TEAM', 'Can you spot the lie?', 'drew this page on 2026-12-20']) expect(html).toContain(part);
  });
});
