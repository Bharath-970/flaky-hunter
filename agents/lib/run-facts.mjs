export function tirionCost(jsonlText) {
  if (!jsonlText || typeof jsonlText !== 'string') return null;
  let lastUsage = null;
  for (const line of jsonlText.split('\n')) {
    if (!line.trim()) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && obj.type === 'session_usage' && obj.data && obj.data.cost) {
        lastUsage = obj.data.cost;
      }
    } catch {
      // skip invalid json
    }
  }
  if (!lastUsage) return null;
  return {
    usd: (lastUsage.estimated_usd_micros || 0) / 1e6,
    inputTokens: lastUsage.input_tokens || 0,
    outputTokens: lastUsage.output_tokens || 0
  };
}

/** The Diagnoser answers in JSON, but often wraps it in a code fence or a stray word. */
function readDiagnosis(text) {
  const source = String(text ?? '');
  try {
    const { cause, evidence } = JSON.parse(source.slice(source.indexOf('{'), source.lastIndexOf('}') + 1));
    return { cause: cause ?? null, evidence: evidence ?? null };
  } catch {
    return { cause: null, evidence: null };
  }
}

export function fixFacts(keptMerges, flakeStates, costs) {
  return keptMerges.map(m => {
    const slug = m.slug;
    const state = flakeStates[slug] || {};
    const flakeObj = state.flake || {};
    const foundAt = state.startedAt ?? state.foundAt ?? null;
    const mergedAt = m.ts;
    const minutes = (mergedAt && foundAt) ? Number(((new Date(mergedAt).getTime() - new Date(foundAt).getTime()) / 60000).toFixed(1)) : null;

    const { cause, evidence } = readDiagnosis(state.diagnosis);

    const bugCheck = state.bugCheck || {};
    const bugNames = bugCheck.required ?? null;
    const bugsTotal = bugNames ? bugNames.length : null;
    const missedCount = bugCheck.missed ? bugCheck.missed.length : 0;
    const bugsCaught = bugsTotal !== null ? Math.max(0, bugsTotal - missedCount) : null;

    const costObj = costs[slug];
    const usd = typeof costObj === 'number' ? costObj : (costObj?.usd ?? null);

    return {
      flake: m.flake ?? flakeObj.id ?? null,
      file: flakeObj.file ?? state.file ?? null,
      pr: m.pr ?? null,
      session: m.sessionId ?? m.session ?? null,
      gate: m.gate ?? null,
      reruns: m.reruns ?? null,
      passes: flakeObj.passes ?? state.passes ?? null,
      failures: flakeObj.failures ?? state.failures ?? null,
      cause,
      evidence,
      bugsCaught,
      bugsTotal,
      bugNames,
      patch: state.patch ?? null,
      foundAt,
      mergedAt,
      minutes,
      attempts: state.attempts ?? null,
      usd
    };
  });
}

/** Older logs list a fix that died on an error among the refusals. No session and no failed check means there was no fix. */
export const neverChecked = ({ sessionId, reason }) => sessionId === null && !String(reason).startsWith('verify failed');

export function unfinishedFacts(refusals, events) {
  return [...refusals.filter(neverChecked), ...events.filter((e) => e.event === 'fix_unfinished')].map(({ ts, flake, reason }) => ({ at: ts, flake, reason }));
}

export function refusalFacts(keptRefusals, keptMerges, flakeStates) {
  return keptRefusals.map(r => {
    const slug = r.slug;
    const state = flakeStates[slug] || {};
    const flakeObj = state.flake || {};
    let reason = r.reason || '';
    if (reason.startsWith('verify failed: ')) {
      reason = reason.substring('verify failed: '.length);
    }
    const patch = state.rejection?.patch ?? null;
    const flake = r.flake ?? flakeObj.id ?? null;
    const mergedLater = keptMerges.some(m => (m.flake === flake || m.slug === slug) && new Date(m.ts).getTime() > new Date(r.ts).getTime());
    return {
      at: r.ts,
      flake,
      reason,
      attempt: r.attempt ?? state.attempt ?? null,
      patch,
      mergedLater
    };
  });
}

export function restartFacts(keptEvents) {
  const restarts = [];
  const sortedEvents = [...keptEvents].sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
  let firstStartFound = false;
  for (let i = 0; i < sortedEvents.length; i++) {
    const ev = sortedEvents[i];
    if (ev.event === 'overnight_start') {
      if (!firstStartFound) {
        firstStartFound = true;
        continue;
      }
      const stoppedAt = i > 0 ? sortedEvents[i - 1].ts : ev.ts;
      let resumeEv = null;
      for (let j = i + 1; j < sortedEvents.length; j++) {
        if (sortedEvents[j].event === 'overnight_start') break;
        if (sortedEvents[j].event === 'resumed') {
          resumeEv = sortedEvents[j];
          break;
        }
      }
      restarts.push({
        stoppedAt,
        startedAt: ev.ts,
        flake: resumeEv?.flake ?? null,
        step: resumeEv?.step ?? null,
        steps: resumeEv?.steps ?? null
      });
    }
  }
  return restarts;
}

export function greenStreak(cycleList) {
  let greenAtEnd = 0;
  for (let i = cycleList.length - 1; i >= 0; i--) {
    if (cycleList[i].failed === 0) {
      greenAtEnd++;
    } else {
      break;
    }
  }
  return greenAtEnd;
}

export function collectFacts({ startedAt, cycles = [], merges = [], refusals = [], events = [], flakeStates = {}, costs = {}, now }) {
  const keptCycles = cycles.filter(c => new Date(c.ts).getTime() >= new Date(startedAt).getTime());
  const keptEvents = events.filter(e => new Date(e.ts).getTime() >= new Date(startedAt).getTime());
  const keptMerges = merges.filter(m => new Date(m.ts).getTime() >= new Date(startedAt).getTime());
  const keptRefusals = refusals.filter(r => new Date(r.ts).getTime() >= new Date(startedAt).getTime());

  let latestTs = new Date(startedAt).getTime();
  for (const c of keptCycles) {
    const t = new Date(c.ts).getTime();
    if (t > latestTs) latestTs = t;
  }
  for (const e of keptEvents) {
    const t = new Date(e.ts).getTime();
    if (t > latestTs) latestTs = t;
  }
  for (const m of keptMerges) {
    const t = new Date(m.ts).getTime();
    if (t > latestTs) latestTs = t;
  }
  for (const r of keptRefusals) {
    const t = new Date(r.ts).getTime();
    if (t > latestTs) latestTs = t;
  }

  const endMs = Math.max(new Date(startedAt).getTime(), latestTs || new Date(now).getTime());
  const end = new Date(endMs).toISOString();
  const hours = Number(((endMs - new Date(startedAt).getTime()) / 3600000).toFixed(1));

  const cycleList = keptCycles.map(c => ({
    ts: c.ts,
    failed: c.numFailed ?? 0
  }));

  const fixes = fixFacts(keptMerges, flakeStates, costs);
  const refused = refusalFacts(keptRefusals.filter((r) => !neverChecked(r)), keptMerges, flakeStates);
  const unfinished = unfinishedFacts(keptRefusals, keptEvents);
  const restarts = restartFacts(keptEvents);
  const greenAtEnd = greenStreak(cycleList);

  let pauses = 0;
  let errors = 0;
  let retriedErrors = 0;
  for (const ev of keptEvents) {
    if (ev.event === 'fix_deferred') pauses++;
    if (ev.event === 'fix_restarted') retriedErrors++;
    if (ev.event === 'workflow_error' || ev.event === 'process_error') errors++;
  }

  let totalUsd = 0;
  let hasCost = false;
  for (const slug of Object.keys(costs)) {
    const c = costs[slug];
    const val = typeof c === 'number' ? c : (c?.usd ?? null);
    if (val !== null && !Number.isNaN(val)) {
      totalUsd += val;
      hasCost = true;
    }
  }
  const usd = hasCost ? Number(totalUsd.toFixed(4)) : null;

  return {
    start: startedAt,
    end,
    hours,
    cycles: cycleList,
    greenAtEnd,
    fixes,
    refused,
    unfinished,
    restarts,
    pauses,
    errors,
    retriedErrors,
    usd
  };
}
