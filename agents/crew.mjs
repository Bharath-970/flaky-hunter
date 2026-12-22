import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import {
  AgentWorkflowRunner,
  agent,
  agentStep,
  createOmega,
  createProviderFromModel,
  defineWorkflow,
  FileOmegaDurableTaskJournalStore,
  inputStep,
  outputStep,
  tool,
  toolStep,
  workflowEdge
} from '@future-agi/omega-core';
import { config } from './lib/env.mjs';
import { appendJsonl } from './lib/logger.mjs';
import { runTirionFix, exportTirionSession } from './lib/tirion.mjs';
import { rerunFileTimes, runSuite } from './lib/vitest.mjs';
import { attemptName } from './lib/attempts.mjs';
import { failingWithoutFix } from './lib/baseline.mjs';
import { checkStillCatchesBugs } from './lib/mutation.mjs';
import { issueDiffPolicy } from './lib/sonar-jobs.mjs';
import { runCommand } from './lib/proc.mjs';

const readState = (stateFile) => JSON.parse(readFileSync(stateFile, 'utf8'));
const writeState = (stateFile, state) => {
  mkdirSync(dirname(stateFile), { recursive: true });
  writeFileSync(stateFile, JSON.stringify(state, null, 2));
};

const readFlakeSource = tool({
  name: 'read_flake_source',
  description: 'Read the flaky test file (and optional source) for diagnosis.',
  inputSchema: { stateFile: 'string' },
  execute: async ({ stateFile }) => {
    const state = readState(stateFile);
    const file = state.flake?.file;
    if (!file) return { ok: false, error: 'no flake.file in state' };
    const abs = join(config.repoRoot, file);
    let testSource = '';
    try {
      testSource = readFileSync(abs, 'utf8');
    } catch (e) {
      testSource = `(could not read ${file}: ${e.message})`;
    }
    return { ok: true, file, testSource: testSource.slice(0, 6000) };
  }
});

const prepareFixRequest = tool({
  name: 'prepare_fix_request',
  description: 'Write the Tirion fix request file from the flake, diagnosis and skill rules.',
  inputSchema: { stateFile: 'string', diagnosis: 'string' },
  execute: async ({ stateFile, diagnosis }) => {
    const state = readState(stateFile);
    const f = state.flake;
    const slug = attemptName(state.slug, state.attempts);
    const requestFile = join(config.paths.tirionDir, `${slug}-request.md`);
    mkdirSync(dirname(requestFile), { recursive: true });
    const rejection = state.rejection
      ? `YOUR PREVIOUS FIX WAS REJECTED: ${state.rejection.reason}
It was undone. Do not repeat it. This was the rejected diff:
${state.rejection.patch}

`
      : '';
    const sig = (f.signatures || []).slice(0, 3).join('\n');
    const body = `Fix ONE flaky test in the Flaky Hunter repo.

TEST: ${f.id}
FILE: ${f.file}
OBSERVED: ${f.passes} passes / ${f.failures} failures across reruns
FAILURE SIGNATURES:
${sig || '(none captured)'}

DIAGNOSIS (Omega diagnoser agent):
${diagnosis || '(no diagnosis provided)'}

RULES (flaky-hunter skill):
- Edit ONLY files under tests/. Never edit src/ unless the task explicitly says it is a real product bug.
- Never delete a test, never add .skip/.only/.todo, never weaken assertions or remove original intent.
- Prefer: isolate shared state in beforeEach, fake timers, inject/seed randomness, explicit ordering, justified timing budgets.
- Smallest deterministic diff. One test file.
- Verify: the target file 20/20 and the full suite once.
- The gatekeeper breaks src/ on purpose and reruns your test. Every breakage the original test caught must still make your test fail. So keep calling the same code, keep the original assertion and its limits, and control the randomness or time instead (for example vi.spyOn(Math, "random") with fixed values, restored afterwards).
- Do NOT commit, push, branch or merge. The orchestrator handles git.

${rejection}Reply with one JSON object: {"files_changed":[],"rationale":"...","reruns":{"passes":20,"failures":0},"suite":"green|red","residual_risk":"..."}.`;
    writeFileSync(requestFile, body);
    state.requestFile = requestFile;
    state.diagnosis = diagnosis || '';
    state.phase = 'request_ready';
    writeState(stateFile, state);
    appendJsonl(config.paths.cyclesFile.replace('cycles.jsonl', 'pipeline.jsonl'), {
      ts: new Date().toISOString(), event: 'request_prepared', slug, requestFile
    });
    return { ok: true, requestFile };
  }
});

export const tirionPidFile = join(config.paths.stateDir, 'tirion-pid.tmp');

export async function runTirionStep(stateFile) {
  const state = readState(stateFile);
  const slug = attemptName(state.slug, state.attempts);
  const jsonlPath = join(config.paths.tirionDir, `${slug}-events.jsonl`);
  const errPath = join(config.paths.tirionDir, `${slug}-events.err`);
  const result = await runTirionFix({
    requestFile: state.requestFile,
    cwd: config.repoRoot,
    jsonlPath,
    errPath,
    secrets: [config.sonar.token, config.googleApiKey],
    pidFile: tirionPidFile
  });
  if (result.sessionId) {
    const outPath = join(config.paths.tirionDir, `${slug}-session.json`);
    await exportTirionSession(result.sessionId, { cwd: config.repoRoot, outPath });
  }
  state.sessionId = result.sessionId;
  state.tirionExit = result.exitCode;
  state.timedOut = result.timedOut;
  state.answerText = (result.answerText || '').slice(0, 2000);
  state.tirionRetries = result.retries;
  state.tirionToolCalls = result.toolCalls;
  state.phase = result.timedOut ? 'tirion_timeout' : 'tirion_done';
  state.rateLimit = result.rateLimit || null;
  if (state.rateLimit) {
    state.phase = 'rate_limited';
    state.sessionId = null;
  }
  writeState(stateFile, state);
  return {
    ok: result.exitCode === 0 && !result.timedOut,
    sessionId: result.sessionId,
    exitCode: result.exitCode,
    timedOut: result.timedOut,
    retries: result.retries
  };
}

const runTirionFixTool = tool({
  name: 'run_tirion_fix',
  description: 'Hand the prepared request to Tirion headlessly and capture the JSONL stream + session.',
  inputSchema: { stateFile: 'string' },
  execute: async ({ stateFile }) => runTirionStep(stateFile)
});

/** Changed files, without the crew's own logs. */
async function changedProductFiles() {
  const { stdout } = await runCommand('git', ['status', '--porcelain'], { cwd: config.repoRoot });
  return (stdout || '')
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => line.slice(3).trim().replace(/^"|"$/g, '').split(' -> ').pop().trim())
    .filter((p) => !['runs/', 'coverage/', '.scannerwork/'].some((dir) => p.startsWith(dir)));
}

/** Runs the whole suite several times. Known flaky files, and files that also fail without the fix, do not count. */
async function rerunSuite(knownFlakeFiles) {
  const times = config.tirion.suiteRerunTimes;
  const tolerated = new Set(knownFlakeFiles || []);
  const unexpected = new Set();
  let passRuns = 0;
  let last = null;
  for (let i = 0; i < times; i++) {
    last = await runSuite({ cwd: config.repoRoot });
    const failed = (last.tests || []).filter((t) => t.status === 'failed').map((t) => relative(config.repoRoot, t.file));
    const suspects = [...new Set(failed)].filter((file) => !tolerated.has(file));
    const alreadyFlaky = await failingWithoutFix({ repoRoot: config.repoRoot, files: suspects });
    alreadyFlaky.forEach((file) => tolerated.add(file));
    const broken = suspects.filter((file) => !alreadyFlaky.includes(file));
    broken.forEach((file) => unexpected.add(file));
    if (!broken.length && last.numPassed > 0) passRuns += 1;
  }
  const unexpectedFailures = [...unexpected];
  return {
    reruns: { file: 'full suite', times, passRuns, failRuns: times - passRuns, allPassed: passRuns === times },
    suite: { ran: true, success: last.success, numPassed: last.numPassed, numFailed: last.numFailed, siblingFailures: [...tolerated], unexpectedFailures }
  };
}

const NO_RUNS = { reruns: { file: 'full suite', times: 0, passRuns: 0, failRuns: 0, allPassed: false }, suite: { ran: false, unexpectedFailures: [] } };

/** Judges Tirion's fix for a SonarQube issue in the crew's own code. */
async function verifyIssueFix(stateFile, state) {
  const { file } = state.flake;
  const changedFiles = await changedProductFiles();
  const { stdout: diff } = await runCommand('git', ['diff', state.baseRef || 'HEAD', '--', file], { cwd: config.repoRoot });
  const diffPolicy = issueDiffPolicy({ changedFiles, file, diff: diff || '' });
  const { reruns, suite } = diffPolicy.ok ? await rerunSuite(state.knownFlakeFiles) : NO_RUNS;
  const bugCheck = { ok: diffPolicy.ok, reason: 'no test was touched, so the tests catch what they caught before', required: [], missed: [] };
  const verifyOk = diffPolicy.ok && reruns.allPassed;
  writeState(stateFile, {
    ...state, diffPolicy, reruns, suite, unexpectedFailures: suite.unexpectedFailures, bugCheck, verifyOk, phase: 'verified'
  });
  appendJsonl(join(config.paths.runsDir, 'pipeline.jsonl'), {
    ts: new Date().toISOString(), event: 'verified', slug: state.slug, verifyOk, target: file,
    reruns: `${reruns.passRuns}/${reruns.times}`, unexpectedFailures: suite.unexpectedFailures, diffPolicy: diffPolicy.detail
  });
  return { ok: verifyOk, diffPolicy, reruns, suite };
}

export async function runVerify(stateFile) {
  const state = readState(stateFile);
    // Tirion never finished, so there is no fix to judge.
    if (state.rateLimit) return { ok: false, rateLimited: true };
    if (state.flake.kind === 'issue') return verifyIssueFix(stateFile, state);
    const f = state.flake;
    // A second round, after SonarQube objected, builds on a commit. Judge the whole fix against the original.
    const baseRef = state.baseRef || 'HEAD';
    const productChanges = await changedProductFiles();
    const onlyTests = productChanges.length > 0 && productChanges.every((p) => p.startsWith('tests/'));
    const nonTestChanges = productChanges.filter((p) => !p.startsWith('tests/'));
    const diffText = await runCommand('git', ['diff', baseRef, '--', 'tests/'], { cwd: config.repoRoot });
    const d = diffText.stdout || '';
    const weakened = /^\+.*(\.skip\(|\.only\(|\.todo\(|expect\(true\))/m.test(d);
    const deletedTest = /^-.*(test|it)\(/.test(d) && !/^\+.*(test|it)\(/.test(d);

    const nonTestDetail = nonTestChanges.length > 0 ? `non-test change: ${nonTestChanges.join(',')}` : null;
    const unrelatedDetail = productChanges.some((p) => p !== f.file) ? `unrelated change: ${productChanges.filter((p) => p !== f.file).join(',')}` : null;

    let detail = 'tests-only diff, no skips/deletions';
    let ok = onlyTests && !weakened && !deletedTest;

    if (nonTestDetail) {
      detail = nonTestDetail;
      ok = false;
    } else if (unrelatedDetail) {
      detail = unrelatedDetail;
      ok = false;
    } else if (!onlyTests) {
      detail = productChanges.length === 0
        ? 'no product change (only orchestration files under runs/ were modified)'
        : `non-test change: ${nonTestChanges.join(',')}`;
      ok = false;
    } else if (weakened) {
      detail = 'weakened/skipped test';
      ok = false;
    } else if (deletedTest) {
      detail = 'deleted test';
      ok = false;
    }

    const diffPolicy = {
      ok,
      onlyTests,
      weakened,
      deletedTest,
      changedFiles: productChanges,
      detail
    };
    const targetRel = f.file;
    const reruns = await rerunFileTimes({ file: targetRel, times: config.tirion.rerunTimes, cwd: config.repoRoot });
    const allowedSiblings = new Set((state.knownFlakeFiles || []).filter((x) => x && x !== targetRel));
    let suite = { ran: false, allPassed: false };
    let unexpectedFailures = [];
    if (reruns.allPassed) {
      const one = await runSuite({ cwd: config.repoRoot });
      const failedFiles = [...new Set((one.tests || []).filter((t) => t.status === 'failed').map((t) => relative(config.repoRoot, t.file)).filter(Boolean))];
      const siblingFailures = [];
      for (const ff of failedFiles) {
        if (ff === targetRel) unexpectedFailures.push(`${ff}: target still failing in full suite`);
        else if (allowedSiblings.has(ff)) siblingFailures.push(ff);
        else unexpectedFailures.push(ff);
      }
      // Early in a run few flakes are known yet. A file that also fails without the fix is not a regression.
      if (diffPolicy.ok) {
        const suspects = unexpectedFailures.filter((x) => failedFiles.includes(x));
        const alreadyFlaky = await failingWithoutFix({ repoRoot: config.repoRoot, files: suspects });
        siblingFailures.push(...alreadyFlaky);
        unexpectedFailures = unexpectedFailures.filter((x) => !alreadyFlaky.includes(x));
      }
      suite = { ran: true, success: one.success, numPassed: one.numPassed, numFailed: one.numFailed, failedFiles, siblingFailures, unexpectedFailures };
    }
    const suiteOk = reruns.allPassed && unexpectedFailures.length === 0;

    let bugCheck = null;
    if (diffPolicy.ok && suiteOk) {
      const originalTest = await runCommand('git', ['show', `${baseRef}:${targetRel}`], { cwd: config.repoRoot });
      const fixedTestText = readFileSync(join(config.repoRoot, targetRel), 'utf8');
      bugCheck = await checkStillCatchesBugs({
        repoRoot: config.repoRoot,
        file: targetRel,
        originalTest: originalTest.stdout || '',
        fixedTest: fixedTestText
      });
    }

    const verifyOk = diffPolicy.ok && suiteOk && (bugCheck ? bugCheck.ok : false);
    state.diffPolicy = diffPolicy;
    state.reruns = reruns;
    state.suite = suite;
    state.unexpectedFailures = unexpectedFailures;
    state.bugCheck = bugCheck;
    state.verifyOk = verifyOk;
    state.phase = 'verified';
    writeState(stateFile, state);
    appendJsonl(join(config.paths.runsDir, 'pipeline.jsonl'), {
      ts: new Date().toISOString(), event: 'verified', slug: state.slug, verifyOk,
      reruns: `${reruns.passRuns}/${reruns.times}`, target: targetRel,
      siblingFailures: suite.siblingFailures || [], unexpectedFailures, diffPolicy: diffPolicy.detail,
      bugCheck
    });
    return { ok: verifyOk, diffPolicy, reruns, suite, unexpectedFailures, bugCheck };
}

const verifyFixTool = tool({
  name: 'verify_fix',
  description: 'Checks diff policy, reruns target test 20x, runs full suite, and runs mutation check (checkStillCatchesBugs) to ensure the test still catches bugs in src/.',
  inputSchema: { stateFile: 'string' },
  execute: async ({ stateFile }) => runVerify(stateFile)
});

export const crewTools = [readFlakeSource, prepareFixRequest, runTirionFixTool, verifyFixTool];

export function buildCrew({ journalPath, runId, onEvent } = {}) {
  const model = createProviderFromModel(`google:${config.tirion.baseModel}`);
  const diagnoser = agent({
    id: 'diagnoser',
    name: 'Diagnoser',
    model: model.id,
    tools: [readFlakeSource],
    instructions:
      'You diagnose ONE flaky JavaScript test. You do not edit code. Classify the root cause as one of: ' +
      'race-ordering, timing-budget, shared-state, randomness, clock-date, environment-port, upstream-flake, unknown. ' +
      'Use read_flake_source if the signatures are not enough. Return ONLY compact JSON: ' +
      '{"cause":"...","evidence":"...","strategy":"fake timers | injected seed | beforeEach reset | explicit sort/await | justified budget | retry upstream","constraints":["..."],"confidence":0.0,"needsEvidence":false}. ' +
      'If confidence < 0.5 or cause unknown, set needsEvidence true. Never invent counts.'
  });

  const app = createOmega({ providers: [model], tools: crewTools, maxTurns: 6 });

  const workflow = defineWorkflow({
    id: 'flaky-fix',
    name: 'Flaky Hunter fix workflow',
    outputNodeId: 'final',
    steps: [
      inputStep(),
      agentStep('diagnose', diagnoser, {
        input:
          'Diagnose flaky test {{input.flakeId}} in {{input.file}}. ' +
          'Observed {{input.passes}} passes / {{input.failures}} failures. ' +
          'Signatures: {{input.signaturesText}}. ' +
          'Call read_flake_source with stateFile={{input.stateFile}} if needed, then return the JSON diagnosis.'
      }),
      toolStep('prepare', 'prepare_fix_request', {
        arguments: { stateFile: '{{input.stateFile}}', diagnosis: '{{nodes.diagnose.content}}' }
      }),
      toolStep('tirion', 'run_tirion_fix', { arguments: { stateFile: '{{input.stateFile}}' } }),
      toolStep('verify', 'verify_fix', { arguments: { stateFile: '{{input.stateFile}}' } }),
      outputStep('final', { inputFrom: 'nodes.verify.content' })
    ],
    edges: [
      workflowEdge('input', 'diagnose'),
      workflowEdge('diagnose', 'prepare'),
      workflowEdge('prepare', 'tirion'),
      workflowEdge('tirion', 'verify'),
      workflowEdge('verify', 'final')
    ]
  }).workflow;

  const journal = journalPath
    ? { store: new FileOmegaDurableTaskJournalStore(journalPath), runId: runId || 'flaky-fix' }
    : undefined;
  const runner = new AgentWorkflowRunner({
    runtime: app.runtime,
    agents: [diagnoser.spec],
    ...(journal ? { journal } : {}),
    ...(onEvent ? { onEvent } : {})
  });

  return { model, diagnoser, app, runner, workflow };
}

export function checkpointSaver(checkpointFile) {
  return (event) => {
    if (event.kind !== 'workflow.checkpointed') return;
    const tmp = `${checkpointFile}.tmp`;
    const payload = JSON.stringify({ workflowRunId: event.workflowRunId, checkpoint: event.checkpoint });
    writeFileSync(tmp, payload);
    try {
      renameSync(tmp, checkpointFile);
    } catch {
      writeFileSync(checkpointFile, payload);
    }
    appendJsonl(join(config.paths.runsDir, 'checkpoints.jsonl'), {
      ts: new Date().toISOString(),
      phase: event.checkpoint?.phase,
      superstep: event.checkpoint?.superstep,
      next: event.checkpoint?.nextNodeIds
    });
  };
}

export async function runOrResumeFix({ crew, stateFile, flatInput, checkpointFile }) {
  const { runner, workflow } = crew;
  let result;
  if (existsSync(checkpointFile)) {
    const saved = JSON.parse(readFileSync(checkpointFile, 'utf8'));
    const checkpoint = saved.checkpoint;
    result = await runner.resume(workflow, { input: checkpoint.state?.input || flatInput }, { checkpoint });
  } else {
    result = await runner.run(workflow, { input: flatInput });
  }
  if (result.status === 'failed') {
    throw new Error(result.output?.error || 'workflow failed');
  }
  return result;
}

