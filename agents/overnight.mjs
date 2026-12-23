import { writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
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
  commitStaged,
  pushBranch,
  createPr,
  findPr,
  mergeSquashDelete,
  ensureOnBranch
} from './lib/gitgh.mjs';
import { resumeStage, needsCleanTree, stepOf, STEPS } from './lib/recovery.mjs';
import { runPrScan, pollGate, searchIssues, gateDecision, formatIssues } from './lib/sonar.mjs';
import { createMergeReceipt, openLedger, recordDecision, listLedger } from './lib/proof.mjs';
import { attemptName, nextAttemptState, setAsideEdits, shouldRetry, stoppedBeforeChecks } from './lib/attempts.mjs';
import { parseRateLimit } from './lib/tirion.mjs';
import { buildReport, verifyFailureReason, initialOrResumedState } from './lib/report.mjs';
import { needsSonarFix, sonarFindings, sonarReason, sonarRetryState } from './lib/sonar-feedback.mjs';
import { pickIssue, issueStillOpen } from './lib/sonar-jobs.mjs';
import { buildCrew, runOrResumeFix, checkpointSaver, runVerify, runTirionStep, tirionPidFile } from './crew.mjs';
import { buildSonarCrew } from './sonar-crew.mjs';
import { mailMorningReport, publishDashboard } from './report-crew.mjs';
import { runSabotage } from './saboteur.mjs';
import { stopLeftover } from './lib/leftover.mjs';

const runs = config.paths.runsDir;
const stateFile = config.paths.stateFile;
const stateDir = config.paths.stateDir;
mkdirSync(stateDir, { recursive: true });
const pipelineLog = join(runs, 'pipeline.jsonl');
const mergesLog = join(runs, 'merges.jsonl');
const refusalsLog = join(runs, 'refusals.jsonl');
const rejectedDir = join(runs, 'rejected');

const log = createLogger({ name: 'overnight', file: join(runs, 'overnight.log'), echo: true });
const ev = (event, meta = {}) => appendJsonl(pipelineLog, { ts: new Date().toISOString(), event, ...meta });

const isIssue = (job) => job?.kind === 'issue';

const slugFor = (flake) => {
  const fileBase = basename(flake.file || 'flake.test.mjs').replace(/(\.(test|spec))?\.(m?js|ts)$/, '');
  return `${isIssue(flake) ? 'sonar-' : ''}${fileBase}-${Date.now().toString(36)}`.toLowerCase();
};

const loadState = () =>
  initialOrResumedState(readJson(stateFile, null), new Date().toISOString());

const saveState = (s) => writeJson(stateFile, s);

const editPaths = (job) => (isIssue(job) ? ['tests', 'src', 'agents'] : ['tests', 'src']);

async function discardProductChanges() {
  try { await runCommand('git', ['checkout', '--', 'tests', 'src'], { cwd: config.repoRoot }); } catch {}
}

function recordRefusal({ slug, flake, reason, after, ledger }) {
  const { sessionId, attempts: attempt = 1 } = after;
  recordDecision(ledger, { merged: false, pr: 0, reason, sessionId, gateStatus: 'NONE', metadata: { slug, flake: flake.id, attempt } });
  appendJsonl(refusalsLog, { ts: new Date().toISOString(), slug, flake: flake.id, stage: 'verify', attempt, reason, sessionId });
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

// Safe to call twice for one PR: a crash can land between the merge and its record.
function finishMerge({ state, pr, slug, flake, fstate, gateStatus }) {
  const { sessionId, reruns } = fstate;
  const record = {
    ts: new Date().toISOString(), pr, slug, flake: flake.id, kind: flake.kind || 'flake', sessionId, gate: gateStatus,
    reruns: `${reruns?.passRuns}/${reruns?.times}`
  };
  if (!readJsonl(mergesLog).some((m) => m.pr === pr)) {
    appendJsonl(mergesLog, record);
    ev('merged', record);
  }
  state.merged = [...new Set([...(state.merged || []), flake.id])];
  log.info('MERGED', record);
}

const RESTARTS_AFTER_ERROR = 2;

/** Runs Tirion and the checks until a fix passes, the tries are used up, or the model's limit is reached. */
async function fixUntilVerified({ flake, slug, flakeStateFile, state, ledger, resuming }) {
  const journalPath = config.paths.journalFile;
  const paths = editPaths(flake);
  let after;
  let runError;
  let resumingAttempt = resuming;
  let restarts = 0;
  for (;;) {
    const fstate = readJson(flakeStateFile, {});
    const name = attemptName(slug, fstate.attempts);
    const checkpointFile = join(stateDir, `${name}.checkpoint.json`);
    const fx = fstate.flake || flake;
    const flatInput = {
      stateFile: flakeStateFile,
      flakeId: fx.id,
      file: fx.file,
      signaturesText: (fx.signatures || []).join(' | ').slice(0, 1200),
      passes: fx.passes,
      failures: fx.failures,
      findingsText: (fstate.sonarFindings || []).join('\n')
    };

    const stage = resumingAttempt ? resumeStage(state, fstate) : null;
    runError = null;
    let limitFromError = null;
    try {
      if (stage === 'verify') {
        await runVerify(flakeStateFile);
      } else if (stage === 'tirion') {
        await runTirionStep(flakeStateFile);
        await runVerify(flakeStateFile);
      } else if (stage !== 'ship' && stage !== 'decide') {
        // A killed diagnosis starts again: its checkpoint and journal entries are half-written.
        if (stage === 'diagnose') rmSync(checkpointFile, { force: true });
        const runId = stage === 'diagnose' ? `fix-${name}-r${Date.now()}` : `fix-${name}`;
        const build = fstate.sonarFindings ? buildSonarCrew : buildCrew;
        const crew = build({ journalPath, runId, onEvent: checkpointSaver(checkpointFile) });
        await runOrResumeFix({ crew, stateFile: flakeStateFile, flatInput, checkpointFile });
      }
    } catch (e) {
      const message = String(e?.message || e);
      limitFromError = parseRateLimit(message);
      runError = message.slice(0, 300);
      log.error('fix workflow error', { slug, error: runError });
      ev('workflow_error', { slug, error: runError });
    }
    resumingAttempt = false;
    after = readJson(flakeStateFile, fstate);

    // A model limit says nothing about the fix: pause, and leave the flake open for later.
    const limit = after.rateLimit || limitFromError;
    if (limit) {
      await setAsideEdits({ repoRoot: config.repoRoot, outDir: rejectedDir, name: `${name}-unfinished`, paths });
      state.pausedUntil = new Date(Date.now() + limit.waitMs + 60000).toISOString();
      log.warn('model limit reached; fix deferred', { slug, daily: limit.daily, until: state.pausedUntil });
      ev('fix_deferred', { slug, flake: flake.id, daily: limit.daily, until: state.pausedUntil });
      // The first version of this fix already passed every check, so it can still be shipped.
      if (after.sonarBefore) return { after: { ...after, verifyOk: false }, runError };
      state.currentFlake = null; state.currentSlug = null; state.branch = null; state.phase = 'idle';
      saveState(state);
      try { await checkoutMainAndPull(config.repoRoot); } catch {}
      return { deferred: { outcome: 'deferred', until: state.pausedUntil } };
    }

    // Nor does an error before the checks, like a dropped connection: go on from the last finished step.
    if (stoppedBeforeChecks({ after, runError }) && restarts < RESTARTS_AFTER_ERROR) {
      restarts += 1;
      if (needsCleanTree(resumeStage(state, after))) await setAsideEdits({ repoRoot: config.repoRoot, outDir: rejectedDir, name: `${name}-unfinished`, paths });
      log.warn('the fix stopped on an error; going on from the last finished step', { slug, restart: restarts });
      ev('fix_restarted', { slug, flake: flake.id, reason: runError });
      await sleep(restarts * config.tirion.errorPauseMs);
      resumingAttempt = true;
      continue;
    }

    if (after.sonarBefore || !shouldRetry(after, config.tirion.maxFixAttempts)) return { after, runError };
    const reason = `verify failed: ${verifyFailureReason(after)}`;
    log.warn('fix rejected; giving Tirion another try', { slug, attempt: after.attempts, reason });
    recordRefusal({ slug, flake, reason, after, ledger });
    ev('fix_retry', { slug, flake: flake.id, reason });
    const patch = await setAsideEdits({ repoRoot: config.repoRoot, outDir: rejectedDir, name, paths });
    writeJson(flakeStateFile, nextAttemptState(after, reason, patch));
  }
}

/** Tirion's fix after SonarQube's objections did not work out: go back to the version that passed our own checks. */
async function backToFirstVersion({ after, slug, flake, flakeStateFile }) {
  const reason = after.rateLimit ? 'the model limit was reached' : verifyFailureReason(after);
  log.warn('second round failed; keeping the first version', { slug, reason });
  ev('sonar_round_failed', { slug, flake: flake.id, reason });
  await setAsideEdits({ repoRoot: config.repoRoot, outDir: rejectedDir, name: attemptName(slug, after.attempts), paths: editPaths(flake) });
  const restored = { ...after, ...after.sonarBefore, rateLimit: null, sonarBefore: null, sonarRoundFailed: reason };
  writeJson(flakeStateFile, restored);
  return restored;
}

function prText(flake, after) {
  const { reruns, suite, bugCheck, sessionId } = after;
  const caught = (bugCheck?.required?.length ?? 0) - (bugCheck?.missed?.length ?? 0);
  if (isIssue(flake)) {
    return {
      title: `fix(sonar): ${flake.id}`,
      body: `Automated Flaky Hunter fix for an open SonarQube issue in the crew's own code.\n\n- Issue: ${flake.message} (\`${flake.file}:${flake.line}\`, \`${flake.rule}\`)\n- Tirion session: ${sessionId || 'n/a'}\n- Independent verification: the full suite passed ${reruns?.passRuns}/${reruns?.times} times with no test touched\n- Merge only if the SonarQube quality gate is OK and the issue is gone.`
    };
  }
  return {
    title: `fix(test): deflake ${flake.id}`,
    body: `Automated Flaky Hunter fix.\n\n- Flake: ${flake.id} (${flake.passes} pass / ${flake.failures} fail)\n- Cause/strategy: ${(after.diagnosis || '').slice(0, 400)}\n- Tirion session: ${sessionId || 'n/a'}\n- Independent verification: ${reruns?.passRuns}/${reruns?.times} target reruns; suite ${suite?.numPassed ?? '?'} passed / ${suite?.numFailed ?? '?'} failed (known sibling flakes tolerated: ${(suite?.siblingFailures || []).join(', ') || 'none'})\n- Bug check: caught ${caught}/${bugCheck?.required?.length ?? 0} deliberate breakages the original test caught\n- Merge only if the SonarQube quality gate is OK.`
  };
}

function commitText({ flake, slug, after }) {
  const first = isIssue(flake) ? `fix(sonar): ${flake.id}` : `fix(test): deflake ${flake.id}`;
  const subject = after.sonarBefore ? `${first} (after SonarQube's findings)` : first;
  return `${subject}\n\nTirion session: ${after.sessionId || 'n/a'}\nEvidence: runs/tirion/${attemptName(slug, after.attempts)}-events.jsonl`;
}

/** Commits and pushes the verified fix. Opens the pull request, or reuses the one it already has. */
async function shipFix({ flake, slug, branch, after, flakeStateFile }) {
  log.info('verify green; committing fix and opening PR', { slug, sessionId: after.sessionId });
  await addPaths(isIssue(flake) ? [flake.file] : ['tests'], config.repoRoot);
  await commitStaged(commitText({ flake, slug, after }), config.repoRoot);
  await pushBranch(branch, config.repoRoot);
  const { stdout } = await runCommand('git', ['diff', 'main', '--', flake.file], { cwd: config.repoRoot });
  after.patch = (stdout || '').slice(0, 6000);
  if (!after.pr) {
    const existing = await findPr(branch, config.repoRoot);
    const { number } = existing || (await createPr({ base: 'main', head: branch, ...prText(flake, after), dir: config.repoRoot }));
    after.pr = number;
  }
  writeJson(flakeStateFile, after);
  return after.pr;
}

/** Scans the pull request. A gate result counts only if SonarQube analysed this very commit. */
async function scanPr({ pr, branch, slug }) {
  log.info('running Sonar PR scan + gate', { pr, branch });
  let scan = await runPrScan({ pr, branch, cwd: config.repoRoot });
  if (!scan.analysed) scan = await runPrScan({ pr, branch, cwd: config.repoRoot });
  ev('sonar_scan', { slug, pr, code: scan.code, timedOut: scan.timedOut, analysed: scan.analysed });
  const gate = scan.analysed
    ? await pollGate({ pullRequest: pr, timeoutMs: 180000, intervalMs: 6000, onPoll: (s) => log.info('gate poll', { pr, status: s }) })
    : { status: 'NONE', conditions: [], lastError: 'the scan of this commit did not finish' };
  const issues = await searchIssues({ pullRequest: pr }).catch(() => null);

  mkdirSync(config.paths.gateDir, { recursive: true });
  writeFileSync(join(config.paths.gateDir, `pr-${pr}.json`), JSON.stringify(gate, null, 2));
  writeFileSync(join(config.paths.gateDir, `pr-${pr}-issues.json`), JSON.stringify(issues || { error: 'could not read the issues' }, null, 2));
  return { gate, issues };
}

function mergeDecision({ flake, gate, issues }) {
  const decision = gateDecision(gate);
  if (!isIssue(flake) || !decision.mergeable) return decision;
  if (!issues) return { ...decision, mergeable: false, reasons: ['could not check that the issue is gone'] };
  const open = issueStillOpen({ issues: issues.issues || [], job: flake });
  return open ? { ...decision, mergeable: false, reasons: ['SonarQube still reports the issue'] } : decision;
}

async function processFlake(flake, { state, ledger, resuming = false, knownFlakeFiles = [] }) {
  flake = { ...flake, file: relative(config.repoRoot, flake.file || '') };
  const slug = state.currentSlug || slugFor(flake);
  const branch = state.branch || `${isIssue(flake) ? 'sonar-fix' : 'flaky-fix'}/${slug}`;
  const flakeStateFile = join(stateDir, `${slug}.json`);

  if (!resuming) {
    log.info('setting up fix branch', { slug, branch, flake: flake.id });
    await discardProductChanges();
    await checkoutMainAndPull(config.repoRoot);
    await checkoutNewBranch(branch, config.repoRoot);
    const fresh = {
      slug, branch, flake, repoRoot: config.repoRoot, phase: 'started',
      sessionId: null, pr: null, verifyOk: false, attempts: 1, startedAt: new Date().toISOString(),
      knownFlakeFiles,
      ...(isIssue(flake) ? { sonarFindings: [`${flake.file}:${flake.line} ${flake.rule}: ${flake.message}`] } : {})
    };
    writeJson(flakeStateFile, fresh);
    state.currentFlake = flake.id;
    state.currentSlug = slug;
    state.branch = branch;
    state.runId = `fix-${slug}`;
    if (isIssue(flake)) state.sonarJobs = [...new Set([...(state.sonarJobs || []), flake.id])];
    state.phase = 'fixing';
    saveState(state);
  } else {
    const fstate = readJson(flakeStateFile, null) || {};
    const stage = resumeStage(state, fstate);
    const sessionId = fstate.sessionId || null;
    log.info(`resuming at ${stage} stage; skipping finished steps`, {
      slug,
      stage,
      sessionId,
      step: stepOf(stage)
    });
    ev('resumed', { slug, flake: flake.id, stage, step: stepOf(stage), steps: STEPS.length });
    const prInfo = await findPr(branch, config.repoRoot);
    if (prInfo && prInfo.state === 'MERGED') {
      log.info('PR already merged, skipping to record merge', { pr: prInfo.number });
      await checkoutMainAndPull(config.repoRoot);
      const gateStatus = readJson(join(config.paths.gateDir, `pr-${prInfo.number}.json`), {})?.status || 'UNKNOWN';
      finishMerge({ state, pr: prInfo.number, slug, flake: { ...flake, ...fstate.flake }, fstate, gateStatus });
      state.processed = [...new Set([...(state.processed || []), flake.id])];
      state.currentFlake = null; state.currentSlug = null; state.branch = null; state.phase = 'idle';
      saveState(state);
      await commitRunsEvidence(`chore(runs): evidence for ${slug} (pr ${prInfo.number}, gate ${gateStatus})`);
      return { outcome: 'merged', pr: prInfo.number };
    }
    flake = { ...flake, ...fstate.flake };
    await ensureOnBranch(branch, config.repoRoot);
    if (needsCleanTree(stage)) {
      await setAsideEdits({ repoRoot: config.repoRoot, outDir: rejectedDir, name: `${attemptName(slug, fstate.attempts)}-interrupted`, paths: editPaths(flake) });
    }
  }

  let after;
  let pr;
  let scan;
  for (let resumingNow = resuming; ; resumingNow = false) {
    const result = await fixUntilVerified({ flake, slug, flakeStateFile, state, ledger, resuming: resumingNow });
    if (result.deferred) return result.deferred;
    after = result.after;
    const { runError } = result;
    if (!after.verifyOk && after.sonarBefore) after = await backToFirstVersion({ after, slug, flake, flakeStateFile });

    if (!after.verifyOk) {
      const reason = runError || `verify failed: ${verifyFailureReason(after)}`;
      log.warn('fix blocked before PR', { slug, reason });
      // Without a checked fix there was nothing to refuse.
      if (stoppedBeforeChecks({ after, runError })) ev('fix_unfinished', { slug, flake: flake.id, reason });
      else recordRefusal({ slug, flake, reason, after, ledger });
      state.blocked = [...new Set([...(state.blocked || []), flake.id])];
      state.processed = [...new Set([...(state.processed || []), flake.id])];
      state.currentFlake = null; state.currentSlug = null; state.branch = null; state.phase = 'idle';
      saveState(state);
      await setAsideEdits({ repoRoot: config.repoRoot, outDir: rejectedDir, name: attemptName(slug, after.attempts), paths: editPaths(flake) });
      try { await checkoutMainAndPull(config.repoRoot); } catch {}
      return { outcome: 'blocked', reason };
    }

    pr = await shipFix({ flake, slug, branch, after, flakeStateFile });
    scan = await scanPr({ pr, branch, slug });
    if (!needsSonarFix({ ...scan, rounds: after.sonarRounds })) break;

    // SonarQube objects: its findings go to the triager agent and back to Tirion, once.
    const findings = sonarFindings(scan);
    const { sessionId, attempts, diffPolicy, reruns, suite, bugCheck, requestFile, unexpectedFailures } = after;
    log.warn('SonarQube has findings; sending them back to Tirion', { slug, pr, findings });
    writeJson(flakeStateFile, {
      ...sonarRetryState(after, findings),
      baseRef: 'main',
      sonarBefore: { sessionId, attempts, diffPolicy, reruns, suite, bugCheck, requestFile, unexpectedFailures, verifyOk: true, phase: 'verified' }
    });
    ev('sonar_feedback', { slug, pr, flake: flake.id, reason: sonarReason(findings) });
  }

  const { gate } = scan;
  const issues = scan.issues || { total: 0, issues: [] };
  const decision = mergeDecision({ flake, ...scan });
  const { sessionId } = after;
  const verify = { ok: after.verifyOk, diffPolicy: after.diffPolicy, reruns: after.reruns, suite: after.suite };
  const failClosed = decision.mergeable && verify.ok;

  const receipt = createMergeReceipt({
    pr, gate,
    reruns: verify.reruns, suite: verify.suite, diffPolicy: verify.diffPolicy, bugCheck: after.bugCheck, sessionId,
    evidenceRefs: { gate: [`runs/gate/pr-${pr}.json`], tirion: [`runs/tirion/${attemptName(slug, after.attempts)}-events.jsonl`] }
  });
  mkdirSync(config.paths.proofsDir, { recursive: true });
  writeFileSync(join(config.paths.proofsDir, `pr-${pr}.json`), JSON.stringify(receipt, null, 2));

  if (failClosed) {
    recordDecision(ledger, { merged: true, pr, reason: `gate ${gate.status}, reruns green`, sessionId, gateStatus: gate.status, metadata: { slug, flake: flake.id, receipt: receipt.protocol } });
    await mergeSquashDelete(pr, config.repoRoot);
    await checkoutMainAndPull(config.repoRoot);
    finishMerge({ state, pr, slug, flake, fstate: { sessionId, reruns: verify.reruns }, gateStatus: gate.status });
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

async function generateReport(state, cycles, ledger, { mail: sendMail = true } = {}) {
  const merges = readJsonl(mergesLog);
  const refusals = readJsonl(refusalsLog);
  const entries = listLedger(ledger);
  const events = readJsonl(pipelineLog);
  const mainGate = (() => {
    try {
      return JSON.parse(readFileSync(join(config.paths.runsDir, 'gate-main.json'), 'utf8'))?.projectStatus?.status || 'n/a';
    } catch {
      return 'n/a';
    }
  })();
  const now = new Date().toISOString();
  const { markdown, json } = buildReport({
    state,
    cycles,
    merges,
    refusals,
    events,
    ledgerEntries: entries,
    mainGate,
    corrections: readJsonl(join(runs, 'corrections.jsonl')),
    now
  });
  writeFileSync(config.paths.reportFile, markdown);
  writeJson(join(runs, 'report.json'), json);
  const planted = Object.values(readJson(join(config.repoRoot, 'tests', 'planted.json'), {}).tests || {});
  const logFile = process.env.CONSOLE_LOG ? basename(process.env.CONSOLE_LOG) : null;
  const dashboard = await publishDashboard({ startedAt: state.startedAt, now, planted, logFile }).catch((e) => ({ error: String(e?.message || e).slice(0, 300) }));
  if (dashboard.error) log.error('dashboard failed', dashboard);
  else log.info('dashboard written', dashboard);
  const note = dashboard.note === 'printed' ? dashboard.text : null;
  const send = sendMail ? undefined : async () => ({ sent: false, reason: 'only redrawn' });
  const mail = await mailMorningReport({ startedAt: state.startedAt, now, note, send }).catch((e) => ({ sent: false, reason: String(e?.message || e).slice(0, 200) }));
  log.info('morning email', mail);
  log.info('report written', { path: config.paths.reportFile, merges: merges.length, refusals: refusals.length });
}

const PATROL_EVERY_MS = 30 * 60 * 1000;

/** With no flaky test waiting, the crew takes an open SonarQube issue from its own code. */
async function nextSonarJob({ state, maxIssues }) {
  const taken = state.sonarJobs || [];
  if (taken.length >= maxIssues) return null;
  if (state.lastPatrolAt && Date.now() - Date.parse(state.lastPatrolAt) < PATROL_EVERY_MS) return null;
  state.lastPatrolAt = new Date().toISOString();
  let open;
  try {
    open = (await searchIssues({})).issues || [];
  } catch (e) {
    log.warn('could not read SonarQube issues', { error: String(e?.message || e).slice(0, 200) });
    return null;
  }
  const job = pickIssue({ issues: open, known: state.processed || [] });
  ev('sonar_patrol', { open: open.length, picked: job?.id || null });
  saveState(state);
  return job;
}

/** With nothing to fix, an agent tries to get a lying test past the crew. Returns true if it tried. */
async function sabotageDrill({ state, maxSabotage }) {
  if ((state.sabotages || 0) >= maxSabotage) return false;
  const { minutesBetweenSabotages } = config.tirion;
  if (state.lastSabotageAt && Date.now() - Date.parse(state.lastSabotageAt) < minutesBetweenSabotages * 60000) return false;
  state.lastSabotageAt = new Date().toISOString();
  saveState(state);
  try {
    const result = await runSabotage();
    if (!result) return false;
    const { file, lie, outcome, reason, reruns } = result;
    state.sabotages = (state.sabotages || 0) + 1;
    saveState(state);
    ev('sabotage', { file, lie, outcome, reason, reruns });
    log.info('sabotage drill', { file, lie, outcome, reason });
  } catch (e) {
    const message = String(e?.message || e);
    const limit = parseRateLimit(message);
    // The drill must not eat into the fixes: after a model limit it waits, and nothing else is paused.
    if (limit) state.lastSabotageAt = new Date(Date.now() + limit.waitMs).toISOString();
    saveState(state);
    log.warn('sabotage drill did not run', { error: message.slice(0, 200) });
    ev('sabotage_skipped', { reason: limit ? 'model limit' : message.slice(0, 200) });
  }
  return true;
}

async function main() {
  const args = process.argv.slice(2);
  const get = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=').slice(1).join('=') : d; };
  const detectOnly = args.includes('--detect-only');
  const once = args.includes('--once');
  const hours = Number(get('hours', config.tirion.runWindowHours));
  const maxFlakes = Number(get('max-flakes', config.tirion.maxFlakesPerNight));
  const intervalMs = Number(get('interval-ms', 120000));
  const maxIssues = Number(get('max-issues', once ? 0 : config.tirion.maxIssuesPerNight));
  const maxSabotage = Number(get('max-sabotage', once ? 0 : config.tirion.maxSabotagesPerNight));

  const ledger = openLedger(config.paths.ledgerFile);

  // Draws the last night again from its logs, for example after a mistake in the report was fixed.
  if (args.includes('--redraw')) {
    await generateReport(readJson(stateFile, {}), readJsonl(config.paths.cyclesFile), ledger, { mail: false });
    return;
  }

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
  if (await stopLeftover({ pidFile: tirionPidFile })) {
    log.warn('stopped a Tirion left behind by a killed run');
  }
  if (state.currentFlake) {
    const fstate = state.currentSlug ? readJson(join(stateDir, `${state.currentSlug}.json`), null) : null;
    const stage = resumeStage(state, fstate);
    if (stage === 'redetect') {
      log.info('killed before the fix started; looking for the flake again', { flake: state.currentFlake });
      await discardProductChanges();
      state.currentFlake = null;
      state.currentSlug = null;
      state.branch = null;
      state.phase = 'idle';
      state.lastPatrolAt = null;
      saveState(state);
    }
  }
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
      const sonarJobs = new Set(state.sonarJobs || []);
      const processedCount = [...(state.merged || []), ...(state.blocked || [])].filter((id) => !sonarJobs.has(id)).length;
      const paused = state.pausedUntil && Date.now() < Date.parse(state.pausedUntil);
      const flaky = cls.flaky.find((f) => !known.has(f.id));
      let next = !paused && processedCount < maxFlakes ? flaky : null;
      if (!next && !paused && window.length >= 4) next = await nextSonarJob({ state, maxIssues });

      log.info('cycle', { cycle: cycleIndex, pass: r.numPassed, fail: r.numFailed, flaky: cls.flaky.length, broken: cls.broken.length, next: next?.id || null });
      ev('cycle', { cycle: cycleIndex, pass: r.numPassed, fail: r.numFailed, flaky: cls.flaky.length, broken: cls.broken.length });

      if (next) {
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
        const drilled = !paused && window.length >= 4 && (await sabotageDrill({ state, maxSabotage }));
        if (drilled && once) {
          log.info('--once: one sabotage drill done; stopping');
          ev('once_done', { sabotage: true });
          break;
        }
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
  // A short run by hand must not replace the report of the last night.
  if (args.includes('--no-report')) {
    await commitRunsEvidence('chore(runs): evidence of a short run');
  } else {
    await generateReport(state, readJsonl(config.paths.cyclesFile), ledger);
    await commitRunsEvidence('chore(runs): morning report');
  }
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
