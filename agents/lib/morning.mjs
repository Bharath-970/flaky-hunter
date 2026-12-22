function formatTime(isoStr, timeZone) {
  if (!isoStr) return '';
  try {
    const tz = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const date = new Date(isoStr);
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: tz,
      hour12: false
    }).format(date);
  } catch {
    return '';
  }
}

const plural = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

const named = (list) => list.map((m) => `${m.flake || m.test || 'unknown'}${m.pr ? ` (#${m.pr})` : ''}`).join(', ');

function mergeLines({ merges }) {
  const all = Array.isArray(merges) ? merges : [];
  const issues = all.filter((m) => m.kind === 'issue');
  const tests = all.filter((m) => m.kind !== 'issue');
  const lines = [
    tests.length
      ? `- ${plural(tests.length, 'flaky test fixed and merged', 'flaky tests fixed and merged')}: ${named(tests)}.`
      : '- No flaky tests fixed.'
  ];
  if (issues.length) {
    lines.push(`- ${plural(issues.length, "SonarQube issue in the crew's own code fixed and merged", "SonarQube issues in the crew's own code fixed and merged")}: ${named(issues)}.`);
  }
  return lines;
}

function refusalLines({ refusals, merges }) {
  const rList = Array.isArray(refusals) ? refusals : [];
  if (rList.length === 0) return [];
  const mList = Array.isArray(merges) ? merges : [];
  const mergedFlakes = new Set(mList.map((m) => m.flake || m.test));
  const lines = [`- ${plural(rList.length, 'bad fix refused before merging', 'bad fixes refused before merging')}:`];
  for (const r of rList) {
    const flake = r.flake || r.test || 'unknown';
    let reason = r.reason || '';
    if (reason.startsWith('verify failed: ')) {
      reason = reason.slice('verify failed: '.length);
    }
    if (!reason.endsWith('.')) {
      reason += '.';
    }
    let line = `  - ${flake}: ${reason}`;
    if (mergedFlakes.has(flake)) {
      line += ' A later try was merged.';
    }
    lines.push(line);
  }
  return lines;
}

function restartLines({ events, timeZone }) {
  const evList = Array.isArray(events) ? events : [];
  const lines = [];
  const overnightStarts = evList.filter((e) => e.event === 'overnight_start');
  if (overnightStarts.length > 1) {
    for (let i = 1; i < overnightStarts.length; i++) {
      const currEvent = overnightStarts[i];
      const idx = evList.findIndex((e) => e === currEvent);
      const prevEvent = overnightStarts[i - 1];
      let stopTs = prevEvent.ts;
      if (idx > 0) {
        stopTs = evList[idx - 1].ts;
      }
      const stopFmt = formatTime(stopTs, timeZone);
      const startFmt2 = formatTime(currEvent.ts, timeZone);

      const slice = evList.slice(idx + 1);
      const nextStartRelIdx = slice.findIndex((e) => e.event === 'overnight_start');
      const searchWindow = nextStartRelIdx !== -1 ? slice.slice(0, nextStartRelIdx) : slice;
      const resumedEvent = searchWindow.find((e) => e.event === 'resumed');

      if (resumedEvent && resumedEvent.step !== undefined && resumedEvent.steps !== undefined) {
        lines.push(`- ${stopFmt}: the process stopped. ${startFmt2}: started again and picked up ${resumedEvent.flake || resumedEvent.test || 'flake'} from step ${resumedEvent.step} of ${resumedEvent.steps}.`);
      } else {
        lines.push(`- ${stopFmt}: the process stopped. ${startFmt2}: started again.`);
      }
    }
  }
  return lines;
}

function limitLines({ deferred }) {
  const defCount = typeof deferred === 'number' ? deferred : (deferred ? 1 : 0);
  if (defCount > 0) {
    return [`- The model's usage limit paused fixing ${plural(defCount, 'time', 'times')}.`];
  }
  return [];
}

function gateLines({ merges }) {
  const mList = Array.isArray(merges) ? merges : [];
  if (mList.length > 0 && mList.every((m) => m.gate === 'OK')) {
    if (mList.length === 1) {
      return ['- SonarQube quality gate: passed on the merged PR.'];
    }
    return [`- SonarQube quality gate: passed on all ${mList.length} merged PRs.`];
  }
  return [];
}

function needsYouLines({ stillFlaky }) {
  const flakyList = Array.isArray(stillFlaky) ? stillFlaky : [];
  if (flakyList.length > 0) {
    const ids = flakyList.map((f) => f.id || f.test || f).join(', ');
    return [`- Needs you: ${plural(flakyList.length, 'test still flaky', 'tests still flaky')}: ${ids}.`];
  }
  return ['- Needs you: nothing.'];
}

function cycleLines({ cycles }) {
  const cyclesCount = typeof cycles === 'number' ? cycles : (Array.isArray(cycles) ? cycles.length : 0);
  return [`- Test suite checked ${plural(cyclesCount, 'time', 'times')}.`];
}

export function morningSummary({ startedAt, endIso, hours, cycles, merges, refusals, deferred, stillFlaky, events, timeZone }) {
  const startFmt = formatTime(startedAt, timeZone);
  const endFmt = formatTime(endIso, timeZone);
  const hNum = typeof hours === 'number' ? hours : 0;

  const lines = [
    `Good morning. Here is what happened while you were away (${startFmt} to ${endFmt}, ${hNum}h).`,
    '',
    ...mergeLines({ merges }),
    ...refusalLines({ refusals, merges }),
    ...restartLines({ events, timeZone }),
    ...limitLines({ deferred }),
    ...gateLines({ merges }),
    ...cycleLines({ cycles }),
    ...needsYouLines({ stillFlaky })
  ];

  return lines;
}
