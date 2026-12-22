// The night as moving ASCII art. Pure functions turn the facts and a moment into a grid of characters, and play()
// puts them on the page. The browser gets this same file, so it must not import anything.
export const COLS = 76;
export const ROWS = 31;
const FLOW_MS = 16000; // The whole night passes in this time, plus one scene for each important event.
const SCENE_MS = 2400;
const DAWN_MS = 3500;
const STREET = 18;
const GROUND = 24;

const MOON = [' _..._ ', '.::\'  `.', ':::    :', '`::.  .\'', ' `\'\'\'\' '];
const SUN = ['    \\  |  /    ', '  `. .---. .\'  ', ' -- /     \\ -- ', ' --|       |-- '];
const CITY = [
  '                                                        ____________',
  '          _                                 ___        | []  []  [] |',
  '   ______|_|___       ____________         | []|_____  |     []  [] |',
  '  | []  []  [] |     |  FLAKY     |  ____  |   | [] [] | []  []     |',
  '  |     []     |     |    HUNTER  | | [] | | []|    [] | []      [] |',
  '__| []      [] |_____|____[__]____|_|    |_|___|_______|_____[]_____|_____'
];
const FONT = {
  G: ['  ___ ', ' / __|', '| (_ |', ' \\___|'], O: ['  ___  ', ' / _ \\ ', '| (_) |', ' \\___/ '], D: [' ___  ', '|   \\ ', '| |) |', '|___/ '],
  M: [' __  __ ', '|  \\/  |', '| |\\/| |', '|_|  |_|'], R: [' ___ ', '| _ \\', '|   /', '|_|_\\'], N: [' _  _ ', '| \\| |', '| .` |', '|_|\\_|'],
  I: [' ___ ', '|_ _|', ' | | ', '|___|'], ' ': ['  ', '  ', '  ', '  ']
};
const LOOK = {
  fix: ['[x]', 'g', 'fixed'], issue: ['[x]', 'g', 'fixed'], refused: ['[!]', 'r', 'refused'], caught: ['(!)', 'y', 'lie caught'],
  got_through: ['(X)', 'r', 'lie got through'], clumsy: ['( )', 'd', 'clumsy lie'], harmless: ['( )', 'd', 'no lie found'], crash: ['/!\\', 'r', 'stopped']
};

/** Lays the night out on a time line: it flows evenly and stands still for each scene. */
export function plan({ start, end, events }) {
  const from = Date.parse(start);
  const span = Math.max(1, Date.parse(end) - from);
  const placed = events
    .map((event) => ({ ...event, part: Math.min(1, Math.max(0, (Date.parse(event.at) - from) / span)) }))
    .sort((a, b) => a.part - b.part);
  let scenes = 0;
  for (const event of placed) {
    event.startsAt = event.part * FLOW_MS + scenes * SCENE_MS;
    if (event.scene) scenes += 1;
  }
  const nightMs = FLOW_MS + scenes * SCENE_MS;
  return { from, span, events: placed, nightMs, totalMs: nightMs + DAWN_MS };
}

/** How far the night is, from 0 to 1, and the scene on stage, if any. */
export function momentAt(show, elapsed) {
  let stood = 0;
  for (const event of show.events) {
    if (!event.scene || elapsed < event.startsAt) continue;
    const into = elapsed - event.startsAt;
    if (into < SCENE_MS) return { part: event.part, scene: event, t: into / SCENE_MS };
    stood += SCENE_MS;
  }
  return { part: Math.min(1, (elapsed - stood) / FLOW_MS), scene: null, t: 0 };
}

function canvas() {
  const chars = Array.from({ length: ROWS }, () => Array(COLS).fill(' '));
  const colours = Array.from({ length: ROWS }, () => Array(COLS).fill(''));
  /** Writes text at a place. Spaces are see-through unless solid is set. */
  const put = (x, y, text, colour = '', solid = false) => {
    [...text].forEach((char, i) => {
      const column = Math.round(x) + i;
      if ((char === ' ' && !solid) || !chars[y] || column < 0 || column >= COLS) return;
      chars[y][column] = char;
      colours[y][column] = colour;
    });
  };
  const art = (x, y, lines, colour, solid) => lines.forEach((line, i) => put(x, Math.round(y) + i, line, colour, solid));
  const middle = (y, text, colour, solid) => put((COLS - text.length) / 2, y, text, colour, solid);
  return { chars, colours, put, art, middle };
}

/** A number from 0 to 1 that looks random but is the same every time. */
const scatter = (n) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;

function sky({ put, art }, part, elapsed) {
  if (part < 0.94) {
    for (let i = 0; i < 48; i++) {
      const twinkle = (Math.floor(elapsed / 350) + i * 7) % 11;
      put(Math.floor(scatter(i + 1) * COLS), 1 + Math.floor(scatter(i + 99) * 11), twinkle === 0 ? '*' : twinkle < 4 ? '+' : '.', twinkle === 0 ? 'w' : 's');
    }
    art(part * (COLS + 4) - 6, 7 - Math.sin(Math.PI * part) * 6, MOON, 'm', true);
  } else {
    art(COLS - 22, 13 - ((part - 0.94) / 0.06) * 5, SUN, 'y');
  }
  if (Math.floor(elapsed / 9000) % 2 === 1) {
    const fall = (elapsed % 9000) / 60;
    if (fall < 20) put(50 - fall * 2, 1 + fall / 3 > 11 ? 99 : Math.floor(1 + fall / 3), '--*', 'w');
  }
}

const hunter = (step, tool = '--(_)') => ['  _=_', ' (o_o)', ` /|#|${tool}`, step % 2 ? '  / \\' : '  | |'];
const bug = (step) => ['', '', step % 2 ? ' \\_/_' : ' _\\_/', '>(oo)<'];
const liar = (step) => ['  .-.', ' (-_-)', ' /|~|\\', step % 2 ? '  / \\' : '  | |'];

function fixScene({ art, put, middle }, { text }, t, step) {
  const caughtAt = 0.55;
  const x = 4 + Math.min(1, t / caughtAt) * 32;
  art(x, GROUND - 4, hunter(t < caughtAt ? step : 0), 'w');
  if (t < caughtAt) art(68 - (t / caughtAt) * 24 + (step % 3), GROUND - 4, bug(step), 'r');
  else {
    put(x + 7, GROUND - 2, '(@)', 'g');
    middle(11, `*  GOT IT: ${text}  *`, 'g', true);
  }
}

function refusedScene({ art, middle, put }, { text }, t) {
  art(20, GROUND - 4, hunter(0, '--[STOP]'), 'w');
  art(Math.max(36, 70 - t * 90), GROUND - 4, ['.---------.', '| all     |', '|   green!|', '\'---------\''], t > 0.45 ? 'd' : 'g', true);
  if (t > 0.45) {
    put(37, GROUND - 3, '#REFUSED#', 'r', true);
    middle(11, `!  BAD FIX REFUSED: ${text}  !`, 'r', true);
  }
}

function liarScene({ art, middle, put }, { kind, text }, t, step) {
  const fooled = kind === 'got_through';
  const x = 70 - Math.min(fooled ? 1.6 : 0.5, t) * 62;
  if (!fooled && t > 0.5) {
    for (let y = 18; y < GROUND; y++) put(x + 2 - (y - 17), y, `/${' '.repeat((y - 17) * 2)}\\`, 'y');
    middle(11, '!  BUSTED. THE CREW CAUGHT THE LIE  !', 'y', true);
  }
  if (fooled && t > 0.5) middle(11, 'x  THIS LIE FOOLED THE CREW  x', 'r', true);
  art(x, GROUND - 4, liar(t > 0.5 && !fooled ? 0 : step), fooled || t < 0.5 ? 'p' : 'y');
  art(6, GROUND - 4, fooled ? ['  _=_   z', ' (-_-) z', ' /|#|\\', '  | |'] : hunter(0, t > 0.5 ? '-->>' : '\\'), 'w');
  middle(9, t > 0.5 ? `"${text}"` : '...psst. this test is fine. trust me...', 'd', true);
}

function crashScene({ put, middle }, { text }, t, step) {
  if (t < 0.55) {
    for (let y = 1; y < GROUND; y++) for (let x = (y * 3 + step) % 5; x < COLS; x += 5 + ((x + y + step) % 4)) put(x, y, '#%/=~'[(x + y + step) % 5], 'd');
    middle(10, '   SOMEBODY PULLED THE PLUG   ', 'r', true);
  } else {
    middle(10, '   BACK. PICKING UP WHERE WE STOPPED   ', 'g', true);
    middle(12, text, 'w', true);
  }
}

const SCENES = { fix: fixScene, issue: fixScene, refused: refusedScene, caught: liarScene, got_through: liarScene, crash: crashScene };

function dawn({ put, middle }, headline, since) {
  let x = 3;
  for (const letter of 'GOOD MORNING') {
    if (since > (x / COLS) * 1200) FONT[letter].forEach((line, i) => put(x, 1 + i, line, 'y'));
    x += FONT[letter][0].length;
  }
  if (since > 1400) middle(6, headline.toUpperCase(), 'w', true);
}

function log({ put }, show, data, elapsed) {
  const past = show.events.filter((event) => event.startsAt <= elapsed).slice(-4);
  past.forEach((event, i) => {
    const [mark, colour, word] = LOOK[event.kind];
    const line = `${event.clock} ${mark} ${word}: ${event.text}`.slice(0, COLS - 2);
    const typed = i === past.length - 1 ? Math.ceil((elapsed - event.startsAt) / 12) : COLS;
    put(1, 27 + i, line.slice(0, typed), i === past.length - 1 ? colour : 'd');
  });
}

function clockText(show, data, part) {
  const minutes = (data.startMinute + Math.round((part * show.span) / 60000)) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** One picture of the show: the characters and the colour of each. */
export function frame(show, data, elapsed) {
  const { part, scene, t } = momentAt(show, elapsed);
  const board = canvas();
  const { put, art } = board;
  const step = Math.floor(elapsed / 160);
  sky(board, part, elapsed);
  art(0, STREET - 6, CITY, 'b');
  put(0, GROUND, '='.repeat(COLS), 'b');

  const seen = (kinds) => show.events.filter((event) => kinds.includes(event.kind) && event.startsAt <= elapsed).length;
  put(1, 0, `${clockText(show, data, part)}   FIXED ${seen(['fix', 'issue'])}   REFUSED ${seen(['refused'])}   LIES CAUGHT ${seen(['caught'])}   LIES THAT FOOLED US ${seen(['got_through'])}`, 'w', true);

  if (scene) {
    SCENES[scene.kind](board, scene, t, step);
  } else if (part < 1) {
    const walk = 34 + Math.sin(elapsed / 1500) * 26;
    art(walk, GROUND - 4, hunter(step, ' c[_]'), 'w');
  } else {
    dawn(board, data.headline, elapsed - show.nightMs);
    art(36, GROUND - 4, [step % 4 < 2 ? '  _=_    )' : '  _=_   (', ' (^_^)', ' /|#|\\c[_]', '  | |'], 'w');
  }

  const upTo = Math.floor(part * COLS);
  [...data.chart].slice(0, upTo + 1).forEach((mark, x) => put(x, 25, mark, mark === '#' ? 'r' : 'g'));
  put(Math.min(COLS - 1, upTo), 26, '^', 'y');
  log(board, show, data, elapsed);
  return board;
}

const SAFE = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

/** The picture as HTML, with one span for each stretch of the same colour. */
export function paint({ chars, colours }) {
  return chars.map((row, y) => {
    let html = '';
    for (let x = 0; x < row.length; ) {
      let to = x;
      while (to < row.length && colours[y][to] === colours[y][x]) to += 1;
      const text = row.slice(x, to).join('').replace(/[&<>]/g, (char) => SAFE[char]);
      html += colours[y][x] ? `<i class="${colours[y][x]}">${text}</i>` : text;
      x = to;
    }
    return html;
  }).join('\n');
}

/** Runs the show in the page. Without motion, for people who ask for that, it shows the morning at once. */
export function play({ stage, buttons, data, nextFrame, still }) {
  const show = plan(data);
  const state = { elapsed: still ? show.totalMs : 0, speed: 1, running: !still, last: null };
  const render = () => {
    stage.innerHTML = paint(frame(show, data, state.elapsed));
    stage.style.setProperty('--dawn', String(Math.max(0, (momentAt(show, state.elapsed).part - 0.85) / 0.15)));
    buttons.pause.textContent = state.running ? '[ pause ]' : '[ play ]';
    buttons.speed.textContent = `[ ${state.speed}x ]`;
  };
  const tick = (now) => {
    const passed = state.last === null ? 0 : Math.min(200, now - state.last);
    state.last = now;
    if (state.running) {
      state.elapsed += passed * state.speed;
      render();
    }
    nextFrame(tick);
  };
  buttons.replay.addEventListener('click', () => { Object.assign(state, { elapsed: 0, running: true }); render(); });
  buttons.pause.addEventListener('click', () => { state.running = !state.running; render(); });
  buttons.speed.addEventListener('click', () => { state.speed = state.speed === 4 ? 1 : state.speed * 2; render(); });
  render();
  nextFrame(tick);
  return state;
}
