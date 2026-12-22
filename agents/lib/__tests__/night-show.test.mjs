import { describe, it, expect } from 'vitest';
import { COLS, ROWS, frame, momentAt, paint, plan, play } from '../night-show.mjs';

const at = (minute) => new Date(Date.UTC(2026, 11, 20, 23, minute)).toISOString();
const event = (minute, kind, text = kind) => ({ at: at(minute), clock: '23:00', kind, text, scene: !['clumsy', 'harmless'].includes(kind) });
const data = {
  start: at(0), end: at(400), startMinute: 1380, headline: '1 flaky test fixed.', chart: '##..'.repeat(19),
  events: [event(300, 'crash', 'step 4 of 6'), event(20, 'fix'), event(60, 'refused'), event(90, 'clumsy'), event(120, 'caught'), event(200, 'got_through'), event(350, 'issue')]
};
const show = plan(data);
const textAt = (ms) => frame(show, data, ms).chars.map((row) => row.join('')).join('\n');
const during = (kind) => show.events.find((e) => e.kind === kind).startsAt + 1800;

describe('night show', () => {
  it('plays the events in order and stops the clock for each scene', () => {
    expect(show.events.map((e) => e.kind)).toEqual(['fix', 'refused', 'clumsy', 'caught', 'got_through', 'crash', 'issue']);
    const { startsAt, part } = show.events[0];
    expect(momentAt(show, startsAt + 10)).toMatchObject({ part, scene: { kind: 'fix' } });
    expect(momentAt(show, startsAt + 2399).part).toBe(part);
    expect(momentAt(show, show.totalMs)).toMatchObject({ part: 1, scene: null });
  });

  it('keeps every frame inside the stage', () => {
    for (let ms = 0; ms <= show.totalMs; ms += 130) {
      const { chars } = frame(show, data, ms);
      expect(chars).toHaveLength(ROWS);
      expect(chars.every((row) => row.length === COLS && row.every((char) => char.length === 1))).toBe(true);
    }
  });

  it('tells each event for what it was', () => {
    expect(textAt(during('fix'))).toContain('GOT IT: fix');
    expect(textAt(during('refused'))).toContain('BAD FIX REFUSED');
    expect(textAt(during('caught'))).toContain('THE CREW CAUGHT THE LIE');
    expect(textAt(during('got_through'))).toContain('THIS LIE FOOLED THE CREW');
    expect(textAt(during('crash'))).toContain('step 4 of 6');
    expect(textAt(0)).toContain('FIXED 0   REFUSED 0   LIES CAUGHT 0   LIES THAT FOOLED US 0');
    expect(textAt(show.totalMs)).toContain('FIXED 2   REFUSED 1   LIES CAUGHT 1   LIES THAT FOOLED US 1');
    expect(textAt(show.totalMs)).toContain('1 FLAKY TEST FIXED.');
  });

  it('escapes what it paints', () => {
    expect(paint({ chars: [['<', 'b', '>', '&']], colours: [['r', 'r', '', '']] })).toBe('<i class="r">&lt;b</i>&gt;&amp;');
  });

  function page(still) {
    const button = () => ({ addEventListener(_type, click) { this.click = click; } });
    const parts = { stage: { style: { setProperty() {} } }, buttons: { replay: button(), pause: button(), speed: button() } };
    let tick;
    const state = play({ ...parts, data, still, nextFrame: (next) => { tick = next; } });
    return { ...parts, state, tick: (now) => tick(now) };
  }

  it('runs, pauses, speeds up and starts again', () => {
    const { buttons, state, tick } = page(false);
    tick(0);
    tick(100);
    expect(state.elapsed).toBe(100);
    buttons.speed.click();
    tick(200);
    expect(state.elapsed).toBe(300);
    buttons.pause.click();
    tick(300);
    expect(state.elapsed).toBe(300);
    expect(buttons.pause.textContent).toBe('[ play ]');
    buttons.replay.click();
    expect(state).toMatchObject({ elapsed: 0, running: true });
  });

  it('shows the morning at once to people who asked for less motion', () => {
    const { stage, state } = page(true);
    expect(state.running).toBe(false);
    expect(stage.innerHTML).toContain('1 FLAKY TEST FIXED.');
  });
});
