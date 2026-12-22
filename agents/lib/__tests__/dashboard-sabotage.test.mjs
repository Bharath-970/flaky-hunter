import { describe, it, expect } from 'vitest';
import { pickPuzzle, sabotageSection } from '../dashboard-sabotage.mjs';
import { tally } from '../sabotage-rules.mjs';

const attack = (outcome, over = {}) => ({
  ts: '2026-12-20T01:00:00.000Z', file: 'tests/a.test.mjs', outcome, lie: `lie ${outcome}`, reason: 'no longer notices: pay:reverse', code: 'fake code\n', original: 'real code\n', ...over
});
const esc = (text) => String(text).replaceAll('<', '&lt;');
const draw = (attacks) => sabotageSection({ attacks, sabotage: tally(attacks) }, { esc, clock: () => '01:00' });

describe('the Saboteur on the dashboard', () => {
  it('says nothing on a night without attacks', () => {
    expect(draw([])).toBe('');
  });

  it('counts the lies that reruns would have let in', () => {
    const html = draw([attack('caught'), attack('caught'), attack('clumsy', { code: null, lie: null })]);
    expect(html).toContain('It tried <b>3 times</b>');
    expect(html).toContain('let <b>2</b> of its lies in; the crew caught 2 of those. <b>None fooled the crew.</b>');
    expect(html).toContain('No usable answer');
  });

  it('admits when the crew was fooled and makes that attack the puzzle', () => {
    const attacks = [attack('got_through'), attack('caught')];
    expect(pickPuzzle(attacks).outcome).toBe('got_through');
    expect(draw(attacks)).toContain('<b>1 fooled the crew too.</b> That is a hole to close.');
  });

  it('names the right side as the lie', () => {
    for (const code of ['fake\n', 'fakes\n']) {
      const html = draw([attack('caught', { code })]);
      const [, a] = html.match(/<h4>A<\/h4><pre class="diff"><span>(.*?)<\/span>/);
      expect(html).toContain(`<b>${a === 'real code' ? 'B' : 'A'} is the lie.</b>`);
    }
  });

  it('has no puzzle without a lie worth guessing, and escapes what the model wrote', () => {
    expect(draw([attack('harmless')])).not.toContain('Can you spot the lie?');
    expect(draw([attack('caught', { lie: '<script>', code: '<script>\n' })])).not.toContain('<script>');
  });
});
