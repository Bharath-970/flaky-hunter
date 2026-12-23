// Preloaded into the crew only. Fakes Google and Sonar, and SIGKILLs the crew once at KILL_AT.
import fs from 'node:fs';
import cp from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const { KILL_AT, SCENARIO, SC, ISSUE_FILE } = process.env;
const flag = `${SC}/killed`;
const calls = `${SC}/calls.log`;
const { writeFileSync, readFileSync, renameSync, appendFileSync } = fs;
const { spawn } = cp;

// When SonarQube sends a fix back, the interesting moments are those of the second round.
let armed = SCENARIO !== 'sendback';
function die(point) {
  if (!armed || KILL_AT !== point || fs.existsSync(flag)) return;
  writeFileSync(flag, new Date().toISOString());
  process.kill(process.pid, 'SIGKILL');
}

function saved(target) {
  const file = String(target);
  if (!file.endsWith('.json') || file.includes('checkpoint')) return;
  let state;
  try {
    state = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return;
  }
  if (file.endsWith('/runs/state.json')) {
    if (state.phase === 'detected') die('detected');
  } else if (/\/runs\/state\/[^/]+$/.test(file)) {
    if (state.phase === 'sonar_retry') armed = true;
    die(state.phase);
  }
}

fs.writeFileSync = (file, ...rest) => {
  writeFileSync(file, ...rest);
  saved(file);
};
fs.renameSync = (from, to) => {
  renameSync(from, to);
  saved(to);
};
fs.appendFileSync = (file, ...rest) => {
  appendFileSync(file, ...rest);
  if (String(file).endsWith('merges.jsonl')) die('merge_recorded');
};

let tirionDone = false;
let suites = 0;
cp.spawn = (command, args = [], options = undefined) => {
  const child = spawn(command, args, options);
  const line = [command, ...args].join(' ');
  const after = (point) => child.on('close', () => die(point));
  if (command === 'tirion' && args.includes('--prompt')) {
    setTimeout(() => die('tirion_running'), 700);
    child.on('close', () => {
      tirionDone = true;
    });
  }
  if (line.includes('vitest') && tirionDone) {
    suites += 1;
    if (suites === 5) setTimeout(() => die('verifying'), 100);
  }
  if (command === 'git' && args.includes('commit') && /fix\((?:test|sonar)\)/.test(line)) after('committed');
  if (command === 'git' && args.includes('push') && /(?:flaky|sonar)-fix\//.test(line)) after('pushed');
  if (command === 'gh' && line.includes('pr create')) after('pr_created');
  if (line.includes('@sonar/scan')) after('scanned');
  if (command === 'gh' && line.includes('pr merge')) after('merged');
  return child;
};
syncBuiltinESMExports();

const HEADERS = { 'content-type': 'application/json' };
const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: HEADERS });
const finishedFixes = () => (fs.existsSync(calls) ? readFileSync(calls, 'utf8').split('\n').filter((l) => l.startsWith('tirion-finished')).length : 0);
const smell = (file) => ({ key: 'drill', severity: 'MAJOR', type: 'CODE_SMELL', rule: 'javascript:S0000', component: `drill:${file}`, line: 1, message: 'Simplify this.' });

function sonarIssues(url) {
  const onPullRequest = url.includes('pullRequest=');
  if (SCENARIO === 'issue' && !onPullRequest) return [smell(ISSUE_FILE)];
  if (SCENARIO === 'sendback' && onPullRequest && finishedFixes() < 2) return [smell('tests/race.test.mjs')];
  return [];
}

const DIAGNOSIS = '{"cause":"race-ordering","evidence":"order","strategy":"injected seed","constraints":[],"confidence":0.9,"needsEvidence":false}';

function modelReply(body) {
  const isReporter = body.includes('opening note of a morning report');
  if (!isReporter) {
    appendFileSync(calls, 'agent\n');
    die('diagnosing');
  }
  const content = isReporter ? 'The crew was killed and finished the job anyway.' : DIAGNOSIS;
  const drop = !isReporter && SCENARIO === 'dropped' && readFileSync(calls, 'utf8').split('\n').filter((l) => l === 'agent').length === 1;
  const base = { id: 'x', created: 1, model: 'fake', usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
  if (!body.includes('"stream":true')) {
    return json({ ...base, object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] });
  }
  // Half an answer and then nothing, as in the night of Dec 22.
  if (drop) {
    const half = { ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', content: content.slice(0, 9) }, finish_reason: null }] };
    return new Response(`data: ${JSON.stringify(half)}\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }
  const chunk = { ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: 'stop' }] };
  return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

globalThis.fetch = async (target, options) => {
  const url = String(target?.url || target);
  if (url.includes('/api/qualitygates')) return json({ projectStatus: { status: 'OK', conditions: [] } });
  if (url.includes('/api/ce/task')) return json({ task: { status: 'SUCCESS' } });
  if (url.includes('/api/issues')) {
    const issues = sonarIssues(url);
    return json({ total: issues.length, issues });
  }
  if (url.includes('googleapis')) return modelReply(String(options?.body));
  throw new Error(`network blocked in test: ${url.slice(0, 80)}`);
};
