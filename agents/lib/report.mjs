import { classifyCycles } from './vitest.mjs';
import { morningSummary } from './morning.mjs';
import { errorText } from './dashboard-text.mjs';
import { neverChecked, unfinishedFacts } from './run-facts.mjs';

export function verifyFailureReason(state) {
  if (!state?.diffPolicy) {
    return 'verification did not run';
  }
  if (!state.diffPolicy.ok) {
    return state.diffPolicy.detail || 'verification failed';
  }
  const reruns = state.reruns;
  if (!reruns?.allPassed) {
    const pass = reruns?.passRuns ?? 0;
    const times = reruns?.times ?? 0;
    return `reruns not green (${pass}/${times})`;
  }
  const unexp = Array.isArray(state.unexpectedFailures) ? state.unexpectedFailures : [];
  if (unexp.length > 0) {
    return `unexpected suite failures: ${unexp.join(', ')}`;
  }
  if (!state.bugCheck) {
    return 'bug check did not run';
  }
  if (!state.bugCheck.ok) {
    return state.bugCheck.reason || 'bug check failed';
  }
  return 'verify failed for an unknown reason';
}

export function initialOrResumedState(saved, nowIso) {
  if (!saved || saved.phase === 'done') {
    return {
      startedAt: nowIso,
      phase: 'init',
      currentFlake: null,
      currentSlug: null,
      branch: null,
      runId: null,
      processed: [],
      merged: [],
      blocked: [],
      cycles: 0,
      lastCycleAt: null
    };
  }
  return saved;
}

export function buildReport({ state, cycles, merges, refusals, events, ledgerEntries, mainGate, corrections = [], now }) {
  const startedAt = state?.startedAt || cycles?.[0]?.ts || now;
  const startMs = Date.parse(startedAt);

  const inWindowCycles = (cycles || []).filter((c) => {
    const ts = c?.ts;
    return ts && Date.parse(ts) >= startMs;
  });

  const inWindowMerges = (merges || []).filter((m) => {
    const ts = m?.ts;
    return ts && Date.parse(ts) >= startMs;
  });
  const earlierMergesCount = (merges || []).length - inWindowMerges.length;

  const refusalRows = (refusals || []).filter((r) => {
    const ts = r?.ts;
    return ts && Date.parse(ts) >= startMs;
  });
  const earlierRefusalsCount = (refusals || []).length - refusalRows.length;
  const inWindowRefusals = refusalRows.filter((r) => !neverChecked(r));

  const inWindowEvents = (events || []).filter((e) => {
    const ts = e?.ts;
    return ts && Date.parse(ts) >= startMs;
  });

  const lastCycleTs = inWindowCycles[inWindowCycles.length - 1]?.ts;
  const lastEventTs = inWindowEvents[inWindowEvents.length - 1]?.ts;
  const endIso = lastCycleTs && lastEventTs
    ? (Date.parse(lastCycleTs) > Date.parse(lastEventTs) ? lastCycleTs : lastEventTs)
    : (lastCycleTs || lastEventTs || now);
  const endMs = Date.parse(endIso);
  const hours = Number(((Math.max(0, endMs - startMs)) / 36e5).toFixed(1));

  const unfinished = unfinishedFacts(refusalRows, inWindowEvents);

  const inWindowLedger = (ledgerEntries || []).filter((l) => {
    const ts = l?.recordedAt || l?.ts;
    return ts && Date.parse(ts) >= startMs;
  });

  const restarts = Math.max(0, inWindowEvents.filter((e) => e.event === 'overnight_start').length - 1);

  let longestGapMinutes = 0;
  if (inWindowCycles.length >= 2) {
    let maxGap = 0;
    for (let i = 1; i < inWindowCycles.length; i++) {
      const prev = Date.parse(inWindowCycles[i - 1].ts);
      const curr = Date.parse(inWindowCycles[i].ts);
      const diff = curr - prev;
      if (diff > maxGap) maxGap = diff;
    }
    longestGapMinutes = Number((maxGap / 60000).toFixed(1));
  }

  const cyclesWithFailures = inWindowCycles.filter((c) => (c.numFailed || 0) > 0).length;

  const mergedFlakes = new Set(inWindowMerges.map((m) => m.flake));
  const distinctFlakesHandled = new Set([
    ...inWindowMerges.map((m) => m.flake),
    ...inWindowRefusals.map((r) => r.flake),
    ...unfinished.map((r) => r.flake)
  ]).size;

  const lastWindow = inWindowCycles.slice(-12).map((c) => ({ ts: c.ts, tests: c.tests || [] }));
  const cls = classifyCycles(lastWindow);
  const stillFlaky = (cls.flaky || []).filter((f) => !mergedFlakes.has(f.id));

  const workflowErrors = inWindowEvents.filter((e) => e.event === 'workflow_error' || e.event === 'process_error').length;

  const deferred = inWindowEvents.filter((e) => e.event === 'fix_deferred').length;
  const retries = inWindowEvents.filter((e) => e.event === 'fix_retry').length;

  const lines = [];
  lines.push('# Flaky Hunter: morning report');
  lines.push('');
  const summaryLines = morningSummary({
    startedAt,
    endIso,
    hours,
    cycles: inWindowCycles,
    merges: inWindowMerges,
    refusals: inWindowRefusals,
    deferred,
    stillFlaky,
    events: inWindowEvents
  });
  lines.push(...summaryLines);
  unfinished.forEach(({ flake, reason }) => lines.push(`- Not finished: the fix for "${flake}": ${errorText(reason)}.`));
  corrections.filter(({ run }) => run === startedAt).forEach(({ text }) => lines.push(`- Corrected later: ${text}`));
  lines.push('');
  lines.push('## Details');
  lines.push('');
  lines.push(`Window: ${startedAt} → ${endIso} (${hours}h)`);
  lines.push(`Suite cycles: ${inWindowCycles.length} (${cyclesWithFailures} with failures). Restarts: ${restarts}. Longest gap between cycles: ${longestGapMinutes}min.`);
  lines.push('');
  lines.push('## Flakes handled in this run');
  if (!inWindowMerges.length && !inWindowRefusals.length && !unfinished.length) {
    lines.push(
      deferred
        ? "- None finished. Fixes were paused by the model's usage limit."
        : '- None. This run found nothing to fix.'
    );
  } else {
    inWindowMerges.forEach((m) => {
      lines.push(`- ${m.flake}: MERGED in PR #${m.pr} (reruns ${m.reruns}, gate ${m.gate}, Tirion session ${m.sessionId || 'n/a'})`);
    });
    inWindowRefusals.forEach((r) => {
      lines.push(`- ${r.flake}: REFUSED at ${r.stage || 'stage'}${r.attempt ? ` (attempt ${r.attempt})` : ''}: ${r.reason}`);
    });
    unfinished.forEach((r) => {
      lines.push(`- ${r.flake}: NOT FINISHED: ${r.reason}`);
    });
  }

  if (earlierMergesCount > 0 || earlierRefusalsCount > 0) {
    lines.push('');
    lines.push('## Before this run');
    lines.push(`Earlier merges: ${earlierMergesCount}, earlier refusals: ${earlierRefusalsCount}. These are not results of this run.`);
  }

  if (stillFlaky.length > 0) {
    lines.push('');
    lines.push('## Still flaky');
    stillFlaky.forEach((f) => {
      lines.push(`- ${f.id} (${f.file}) — ${f.passes} pass / ${f.failures} fail`);
    });
  }

  lines.push('');
  lines.push('## Reliability');
  lines.push(`- Ledger entries: ${inWindowLedger.length}. Workflow/process errors: ${workflowErrors}. Main gate: ${mainGate || 'n/a'}.`);

  lines.push(`- Fixes paused by the model's usage limit: ${deferred}. Second tries: ${retries}.`);

  lines.push('');
  lines.push('## Cost');
  lines.push('- SonarQube Cloud: free plan ($0). Tirion: free Google tier. Omega orchestration: local.');

  lines.push('');
  lines.push('## Evidence index');
  lines.push('- runs/dashboard.html — the same night as a page, drawn by the Reporter agent workflow');
  lines.push('- runs/cycles.jsonl — timestamped suite cycles');
  lines.push('- runs/pipeline.jsonl — detect/fix/verify/gate/merge events');
  lines.push('- runs/tirion/ — Tirion JSONL streams + session exports (redacted)');
  lines.push('- runs/gate/ — SonarQube gate + issues JSON per PR; runs/gate-main.json');
  lines.push('- runs/proofs/ — Omega proof receipts; runs/ledger.json — promotion ledger; runs/merges.jsonl, runs/refusals.jsonl');
  lines.push('- runs/crash-test.md — pull-the-plug proof');
  lines.push('');

  const markdown = lines.join('\n');

  const json = {
    generatedAt: now,
    window: {
      first: startedAt,
      last: endIso,
      hours
    },
    cycles: inWindowCycles.length,
    cyclesWithFailures,
    restarts,
    longestGapMinutes,
    deferred,
    retries,
    flakesHandled: distinctFlakesHandled,
    merges: inWindowMerges,
    refusals: inWindowRefusals,
    unfinished,
    earlier: {
      merges: earlierMergesCount,
      refusals: earlierRefusalsCount
    },
    ledgerEntries: inWindowLedger.length,
    mainGate: mainGate || 'n/a'
  };

  return { markdown, json };
}
