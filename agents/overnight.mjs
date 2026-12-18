import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, basename, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './lib/env.mjs';
import { createLogger, appendJsonl, readJsonl, writeJson, readJson } from './lib/logger.mjs';
import { runSuite, classifyCycles } from './lib/vitest.mjs';
import { sleep, runCommand } from './lib/proc.mjs';
import {
  currentBranch,
  checkoutMainAndPull,
  checkoutNewBranch,
  addPaths,
  commitMessage,
  pushBranch,
  createPr,
  mergeSquashDelete
} from './lib/gitgh.mjs';
import { runPrScan, pollGate, searchIssues, gateDecision, formatIssues } from './lib/sonar.mjs';
import { createMergeReceipt, openLedger, recordDecision, listLedger } from './lib/proof.mjs';
import { buildCrew, runOrResumeFix, checkpointSaver, runVerify } from './crew.mjs';

const runs = config.paths.runsDir;
const stateFile = config.paths.stateFile;
const stateDir = config.paths.stateDir;
mkdirSync(stateDir, { recursive: true });
const pipelineLog = join(runs, 'pipeline.jsonl');
const mergesLog = join(runs, 'merges.jsonl');
const refusalsLog = join(runs, 'refusals.jsonl');

const log = createLogger({ name: 'overnight', file: join(runs, 'overnight.log'), echo: true });
const ev = (event, meta = {}) => appendJsonl(pipelineLog, { ts: new Date().toISOString(), event, ...meta });

const slugFor = (flake) => {
  const fileBase = basename(flake.file || 'flake.test.mjs').replace(/\.(test|spec)\.(m?js|ts)$/, '');
  return `${fileBase}-${Date.now().toString(36)}`.toLowerCase();
};

const loadState = () =>
  readJson(stateFile, {
    startedAt: new Date().toISOString(),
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
  });

const saveState = (s) => writeJson(stateFile, s);

async function discardProductChanges() {
  try { await runCommand('git', ['checkout', '--', 'tests', 'src'], { cwd: config.repoRoot }); } catch {}
}

async function commitRunsEvidence(message) {
  try {
    await addPaths(['runs'], config.repoRoot);
    await commitMessage(message, config.repoRoot);
    await pushBranch('main', config.repoRoot);
  } catch (e) {
    log.warn('evidence commit skipped', { error: String(e.message || e).slice(0, 160) });
  }
}

async function processFlake(flake, { state, ledger, resuming = false, knownFlakeFiles = [] }) {
  flake = { ...flake, file: relative(config.repoRoot, flake.file || '') };
  const slug = state.currentSlug || slugFor(flake);
  const branch = state.branch || `flaky-fix/${slug}`;
  const flakeStateFile = join(stateDir, `${slug}.json`);
  const checkpointFile = join(stateDir, `${slug}.checkpoint.json`);
  const journalPath = config.paths.journalFile;

  if (!resuming) {
    log.info('setting up fix branch', { slug, branch, flake: flake.id });
    await discardProductChanges();
    await checkoutMainAndPull(config.repoRoot);
    await checkoutNewBranch(branch, config.repoRoot);
    const fresh = {
      slug, branch, flake, repoRoot: config.repoRoot, phase: 'started',
      sessionId: null, pr: null, verifyOk: false, attempts: 0, startedAt: new Date().toISOString(),
      knownFlakeFiles
    };
    writeJson(flakeStateFile, fresh);
    state.currentFlake = flake.id;
    state.currentSlug = slug;
    state.branch = branch;
    state.runId = `fix-${slug}`;
    state.phase = 'fixing';
    saveState(state);
  } else {
    log.info('resuming flake from journal/checkpoint', { slug, branch, phase: state.phase });
  }

  const fstate = readJson(flakeStateFile, {});
  const crew = buildCrew({
    journalPath,
    runId: `fix-${slug}`,
    onEvent: checkpointSaver(checkpointFile)
  });

  const fx = fstate.flake || flake;
  const flatInput = {
    stateFile: flakeStateFile,
    flakeId: fx.id,
    file: fx.file,
    signaturesText: (fx.signatures || []).join(' | ').slice(0, 1200),
    passes: fx.passes,
    failures: fx.failures
  };

  const alreadyFixed = Boolean(fstate.sessionId) && !fstate.verifyOk;
  let runError = null;
  try {
    if (resuming && alreadyFixed) {
      log.info('resuming at verify stage; tirion already complete, skipping finished steps', { slug, sessionId: fstate.sessionId });
      await runVerify(flakeStateFile);
    } else {
      await runOrResumeFix({ crew, stateFile: flakeStateFile, flatInput, checkpointFile });
    }
  } catch (e) {
    runError = String(e?.message || e).slice(0, 300);
    log.error('fix workflow error', { slug, error: runError });
    ev('workflow_error', { slug, error: runError });
  }

  const after = readJson(flakeStateFile, fstate);
  const verify = {
    ok: after.verifyOk,
    diffPolicy: after.diffPolicy,
    reruns: after.reruns,
    suite: after.suite
  };
  const sessionId = after.sessionId;

  if (!verify.ok) {
    const reason = runError || `verify failed: ${verify.diffPolicy?.detail || 'reruns not green'}`;
    log.warn('fix blocked before PR', { slug, reason });
    recordDecision(ledger, { merged: false, pr: 0, reason, sessionId, gateStatus: 'NONE', metadata: { slug, flake: flake.id } });
    appendJsonl(refusalsLog, { ts: new Date().toISOString(), slug, flake: flake.id, stage: 'verify', reason, sessionId });
    state.blocked = [...new Set([...(state.blocked || []), flake.id])];
    state.processed = [...new Set([...(state.processed || []), flake.id])];
    state.currentFlake = null; state.currentSlug = null; state.branch = null; state.phase = 'idle';
    saveState(state);
    await discardProductChanges();
    try { await checkoutMainAndPull(config.repoRoot); } catch {}
    return { outcome: 'blocked', reason };
  }

  log.info('verify green; committing fix and opening PR', { slug, sessionId });
  await addPaths(['tests'], config.repoRoot);
  await commitMessage(
    `fix(test): deflake ${flake.id}\n\nTirion session: ${sessionId || 'n/a'}\nEvidence: runs/tirion/${slug}-events.jsonl`,
    config.repoRoot
  );
  await pushBranch(branch, config.repoRoot);

  let pr = after.pr;
  if (!pr) {
    const created = await createPr({
      base: 'main', head: branch,
      title: `fix(test): deflake ${flake.id}`,
      body: `Automated Flaky Hunter fix.\n\n- Flake: ${flake.id} (${flake.passes} pass / ${flake.failures} fail)\n- Cause/strategy: ${(after.diagnosis || '').slice(0, 400)}\n- Tirion session: ${sessionId || 'n/a'}\n- Independent verification: ${verify.reruns?.passRuns}/${verify.reruns?.times} target reruns; suite ${verify.suite?.numPassed ?? '?'} passed / ${verify.suite?.numFailed ?? '?'} failed (known sibling flakes tolerated: ${(verify.suite?.siblingFailures || []).join(', ') || 'none'})\n- Merge only if the SonarQube quality gate is OK.`,
      dir: config.repoRoot
    });
    pr = created.number;
    after.pr = pr; writeJson(flakeStateFile, after);
  }

  log.info('running Sonar PR scan + gate', { pr, branch });
  const scan = await runPrScan({ pr, branch, cwd: config.repoRoot });
  ev('sonar_scan', { slug, pr, code: scan.code, timedOut: scan.timedOut });
  const gate = await pollGate({ pullRequest: pr, timeoutMs: 180000, intervalMs: 6000, onPoll: (s) => log.info('gate poll', { pr, status: s }) });
  const issues = await searchIssues({ pullRequest: pr }).catch(() => ({ total: 0, issues: [] }));
  const decision = gateDecision(gate);

  mkdirSync(config.paths.gateDir, { recursive: true });
  writeFileSync(join(config.paths.gateDir, `pr-${pr}.json`), JSON.stringify(gate, null, 2));
  writeFileSync(join(config.paths.gateDir, `pr-${pr}-issues.json`), JSON.stringify(issues, null, 2));

  const failClosed = decision.mergeable && verify.ok;

  const receipt = createMergeReceipt({
    pr, gate,
    reruns: verify.reruns, suite: verify.suite, diffPolicy: verify.diffPolicy, sessionId,
    evidenceRefs: { gate: [`runs/gate/pr-${pr}.json`], tirion: [`runs/tirion/${slug}-events.jsonl`] }
  });
  mkdirSync(config.paths.proofsDir, { recursive: true });
  writeFileSync(join(config.paths.proofsDir, `pr-${pr}.json`), JSON.stringify(receipt, null, 2));

  if (failClosed) {
    recordDecision(ledger, { merged: true, pr, reason: `gate ${gate.status}, reruns green`, sessionId, gateStatus: gate.status, metadata: { slug, flake: flake.id, receipt: receipt.protocol } });
    await mergeSquashDelete(pr, config.repoRoot);
    await checkoutMainAndPull(config.repoRoot);
    const mergeRec = { ts: new Date().toISOString(), pr, slug, flake: flake.id, sessionId, gate: gate.status, reruns: `${verify.reruns?.passRuns}/${verify.reruns?.times}` };
    appendJsonl(mergesLog, mergeRec);
    state.merged = [...new Set([...(state.merged || []), flake.id])];
    ev('merged', mergeRec);
    log.info('MERGED', mergeRec);
  } else {
    const reason = `gate refused: ${decision.reasons.join('; ') || gate.status}`;
    recordDecision(ledger, { merged: false, pr, reason, sessionId, gateStatus: gate.status, metadata: { slug, flake: flake.id, issues: formatIssues(issues).slice(0, 500) } });
    appendJsonl(refusalsLog, { ts: new Date().toISOString(), slug, pr, flake: flake.id, stage: 'gate', reason, issues: formatIssues(issues).slice(0, 800), sessionId });
    ev('gate_refused', { slug, pr, gate: gate.status, reasons: decision.reasons });
    log.warn('MERGE REFUSED — left PR open as evidence', { pr, reasons: decision.reasons });
    await discardProductChanges();
    try { await checkoutMainAndPull(config.repoRoot); } catch {}
    state.blocked = [...new Set([...(state.blocked || []), flake.id])];
  }

  state.processed = [...new Set([...(state.processed || []), flake.id])];
  state.currentFlake = null; state.currentSlug = null; state.branch = null; state.phase = 'idle';
  saveState(state);
  await commitRunsEvidence(`chore(runs): evidence for ${slug} (pr ${pr}, gate ${gate.status})`);
  return { outcome: failClosed ? 'merged' : 'refused', pr, gate: gate.status };
}

function generateReport(state, cycles, ledger) {
  const merges = readJsonl(mergesLog);
  const refusals = readJsonl(refusalsLog);
  const entries = listLedger(ledger);
  const runCycles = cycles.filter((c) => !state.startedAt || c.ts >= state.startedAt);
  const first = state.startedAt || runCycles[0]?.ts || cycles[0]?.ts;
  const last = runCycles[runCycles.length - 1]?.ts || new Date().toISOString();
  const hrs = ((Date.parse(last) - Date.parse(first)) / 36e5).toFixed(1);
  const mergedIds = new Set(merges.map((m) => m.flake));
  const refusedIds = new Set(refusals.map((r) => r.flake));
  const lastWindow = runCycles.slice(-12).map((c) => ({ ts: c.ts, tests: c.tests || [] }));
  const cls = classifyCycles(lastWindow);
  const stillFlaky = (cls.flaky || []).filter((f) => !mergedIds.has(f.id) && !refusedIds.has(f.id));
  const lines = [];
  lines.push('# Flaky Hunter — overnight report');
  lines.push('');
  lines.push(`Window: ${first} → ${last} (${hrs}h)`);
  lines.push(`Suite cycles logged: ${state.cycles}. Merged fixes: ${merges.length}; blocked/refused: ${refusals.length}.`);
  lines.push('');
  lines.push('## Flakes handled');
  if (!merges.length && !refusals.length) lines.push('- none');
  merges.forEach((m) => lines.push(`- ${m.flake} → MERGED (PR #${m.pr}, gate ${m.gate})`));
  refusals.forEach((r) => { if (!mergedIds.has(r.flake)) lines.push(`- ${r.flake} → blocked: ${r.reason}`); });
  if (stillFlaky.length) {
    lines.push('');
    lines.push('Still flaky in the last cycle window (not yet fixed):');
    stillFlaky.forEach((f) => lines.push(`- ${f.id} (${f.file}) — ${f.passes} pass / ${f.failures} fail`));
  }
  lines.push('');
  lines.push('## Merged (Tirion fix → 20× rerun → Sonar gate OK → squash merge)');
  if (!merges.length) lines.push('- none');
  merges.forEach((m) => lines.push(`- ${m.flake} — PR #${m.pr}, gate ${m.gate}, Tirion session ${m.sessionId || 'n/a'}, reruns ${m.reruns} @ ${m.ts}`));
  lines.push('');
  lines.push('## Refusals / blocked (fail-closed — NOT merged)');
  if (!refusals.length) lines.push('- none');
  refusals.forEach((r) => lines.push(`- ${r.flake}${r.pr ? ` PR #${r.pr}` : ''} @ ${r.ts}: ${r.reason}`));
  lines.push('');
  lines.push('## Cost');
  lines.push('- SonarQube Cloud: free plan ($0). Tirion: free Google tier. Omega orchestration: local.');
  lines.push('');
  lines.push('## Reliability / what broke (honest)');
  const retries = readJsonl(pipelineLog).filter((e) => /retry|timeout|error|refus/i.test(JSON.stringify(e))).length;
  lines.push(`- Provider retries/timeouts/errors logged: ${retries}. Free-tier Gemini throttling caused long Tirion runs; backoff + journal resume used.`);
  lines.push(`- Ledger entries: ${entries.length} (hash-chained); merged=${entries.filter((e) => e.decision?.metadata?.decision === 'merged').length}, blocked=${entries.filter((e) => e.decision?.metadata?.decision === 'blocked').length}.`);
  lines.push(`- Crash resume: see runs/crash-test.md; journal ${config.paths.journalFile} + checkpoints under runs/state/.`);
  let mainGate = 'n/a';
  try { mainGate = JSON.parse(readFileSync(join(config.paths.runsDir, 'gate-main.json'), 'utf8'))?.projectStatus?.status || 'n/a'; } catch {}
  lines.push(`- main quality gate: ${mainGate} (runs/gate-main.json).`);
  lines.push('');
  lines.push('## Evidence index');
  lines.push('- runs/cycles.jsonl — timestamped suite cycles');
  lines.push('- runs/pipeline.jsonl — detect/fix/verify/gate/merge events');
  lines.push('- runs/tirion/ — Tirion JSONL streams + session exports (redacted)');
  lines.push('- runs/gate/ — SonarQube gate + issues JSON per PR; runs/gate-main.json');
  lines.push('- runs/proofs/ — Omega proof receipts; runs/ledger.json — promotion ledger; runs/merges.jsonl, runs/refusals.jsonl');
  lines.push('- runs/crash-test.md — pull-the-plug proof');
  lines.push('');
  const md = lines.join('\n');
  writeFileSync(config.paths.reportFile, md);
  writeJson(join(runs, 'report.json'), { generatedAt: new Date().toISOString(), window: { first, last, hours: Number(hrs) }, cycles: state.cycles, flakesHandled: merges.length + refusals.length, merges, refusals, ledgerEntries: entries.length, mainGate });
  log.info('report written', { path: config.paths.reportFile, merges: merges.length, refusals: refusals.length });
}

async function main() {
  const args = process.argv.slice(2);
  const get = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=').slice(1).join('=') : d; };
  const detectOnly = args.includes('--detect-only');
  const once = args.includes('--once');
  const hours = Number(get('hours', config.tirion.runWindowHours));
  const maxFlakes = Number(get('max-flakes', config.tirion.maxFlakesPerNight));
  const intervalMs = Number(get('interval-ms', 120000));

  const ledger = openLedger(config.paths.ledgerFile);

  if (detectOnly) {
    log.info('detect-only smoke: running 4 suite cycles');
    const window = [];
    for (let i = 0; i < 4; i++) {
      const r = await runSuite({ cwd: config.repoRoot });
      const cycle = { ts: r.ts, success: r.success, numPassed: r.numPassed, numFailed: r.numFailed, tests: r.tests };
      window.push(cycle);
      appendJsonl(config.paths.cyclesFile, { cycle: i, ...cycle });
      log.info('cycle', { i, pass: r.numPassed, fail: r.numFailed, fatal: r.fatal || null });
    }
    const cls = classifyCycles(window);
    console.log(JSON.stringify({ cycles: cls.cycles, flaky: cls.flaky.map((f) => ({ id: f.id, file: f.file, p: f.passes, f: f.failures })), broken: cls.broken.length, stable: cls.stableCount, insufficient: cls.insufficient }, null, 2));
    return;
  }

  let state = loadState();
  const start = Date.now();
  const deadline = start + hours * 3600 * 1000;
  log.info('overnight start', { hours, maxFlakes, intervalMs, startedAt: state.startedAt });
  ev('overnight_start', { hours, maxFlakes, intervalMs });

  const branch = await currentBranch(config.repoRoot).catch(() => 'main');
  const resuming = !!(state.currentFlake && state.branch && branch === state.branch);
  if (!resuming && branch !== 'main') {
    log.warn('not on main and no resumable flake state; returning to main', { branch });
    await checkoutMainAndPull(config.repoRoot).catch(() => {});
  } else if (!resuming) {
    await checkoutMainAndPull(config.repoRoot).catch(() => {});
  }

  const window = readJsonl(config.paths.cyclesFile)
    .filter((c) => !state.startedAt || c.ts >= state.startedAt)
    .slice(-12)
    .map((c) => ({ ts: c.ts, tests: c.tests || [] }));
  let cycleIndex = state.cycles || 0;

  while (Date.now() < deadline && (!once || cycleIndex < 15)) {
    if (!state.currentFlake) {
      const r = await runSuite({ cwd: config.repoRoot });
      cycleIndex += 1;
      const cycle = { ts: r.ts, success: r.success, numPassed: r.numPassed, numFailed: r.numFailed, tests: r.tests };
      window.push(cycle);
      if (window.length > 12) window.shift();
      appendJsonl(config.paths.cyclesFile, { cycle: cycleIndex, ...cycle });
      state.cycles = cycleIndex;
      state.lastCycleAt = r.ts;
      saveState(state);

      const cls = classifyCycles(window);
      const known = new Set([...(state.processed || []), ...(state.blocked || []), ...(state.merged || [])]);
      const next = cls.flaky.find((f) => !known.has(f.id));
      const processedCount = (state.merged?.length || 0) + (state.blocked?.length || 0);

      log.info('cycle', { cycle: cycleIndex, pass: r.numPassed, fail: r.numFailed, flaky: cls.flaky.length, broken: cls.broken.length, next: next?.id || null });
      ev('cycle', { cycle: cycleIndex, pass: r.numPassed, fail: r.numFailed, flaky: cls.flaky.length, broken: cls.broken.length });

      if (next && processedCount < maxFlakes) {
        state.currentFlake = next.id;
        state.phase = 'detected';
        saveState(state);
        try {
          const allFlakeFiles = cls.flaky.map((x) => relative(config.repoRoot, x.file));
          await processFlake(next, { state, ledger, resuming: false, knownFlakeFiles: allFlakeFiles });
        } catch (e) {
          log.error('processFlake threw', { error: String(e?.message || e).slice(0, 300), flake: next.id });
          ev('process_error', { flake: next.id, error: String(e?.message || e).slice(0, 300) });
          state.currentFlake = null; state.currentSlug = null; state.branch = null; state.phase = 'idle';
          saveState(state);
          await checkoutMainAndPull(config.repoRoot).catch(() => {});
        }
        await commitRunsEvidence(`chore(runs): overnight evidence cycle ${cycleIndex}`);
        if (once) {
          log.info('--once: one flake processed; rehearsal complete, stopping');
          ev('once_done', { flake: next.id });
          break;
        }
      } else {
        await sleep(intervalMs);
      }
    } else {
      const flake = { id: state.currentFlake, file: state.resumeFile || '', signatures: [], passes: 0, failures: 0 };
      log.info('resuming interrupted flake', { flake: state.currentFlake, slug: state.currentSlug });
      try {
        await processFlake(flake, { state, ledger, resuming: true });
      } catch (e) {
        log.error('resume failed', { error: String(e?.message || e).slice(0, 300) });
      }
      if (once) { log.info('--once: resumed flake handled; stopping'); ev('once_done', { resumed: true }); break; }
      state.currentFlake = null; state.currentSlug = null; state.branch = null; state.phase = 'idle';
      saveState(state);
      await checkoutMainAndPull(config.repoRoot).catch(() => {});
    }
  }

  state.phase = 'done';
  saveState(state);
  ev('overnight_done', { cycles: state.cycles, merged: state.merged?.length, blocked: state.blocked?.length });
  generateReport(state, readJsonl(config.paths.cyclesFile), ledger);
  log.info('overnight window complete');
}

const isMain = (() => {
  try {
    return !!process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();
if (isMain) {
  main().catch((e) => {
    console.error('overnight fatal:', e);
    process.exit(1);
  });
}

export { processFlake, generateReport, slugFor };
