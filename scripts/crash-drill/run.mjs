// Crash drill: kill -9 the crew at different moments, restart it, and check that it finishes the job
// without repeating work, losing the fix or merging a half-written edit.
//   node scripts/crash-drill/run.mjs                  all kill points (several minutes)
//   node scripts/crash-drill/run.mjs committed        one kill point
//   node scripts/crash-drill/run.mjs sendback:scanned one kill point of another kind of job
//   npm run demo                                      the same, told step by step
// Four kinds of job are covered: a flaky test, a flaky test whose first fix SonarQube sends back,
// a flaky test during which the connection to the model drops, and an open SonarQube issue in the crew's own code.
// The crew, git and Vitest are real. Tirion, GitHub, Sonar, the model and the mail server are local fakes in bin/ and
// hook.mjs, and everything runs in a temporary clone, so no account or quota is touched.
// It tests the committed code (HEAD). A failed point keeps its folder and prints the path.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { narrate } from './narrate.mjs';

const POINTS = {
  flake: ['detected', 'diagnosing', 'request_ready', 'tirion_running', 'tirion_done', 'verifying', 'verified', 'committed', 'pushed', 'pr_created', 'scanned', 'merged', 'merge_recorded'],
  sendback: ['sonar_retry', 'diagnosing', 'tirion_running', 'tirion_done', 'verified', 'committed', 'scanned', 'merged'],
  dropped: ['verified'],
  issue: ['detected', 'diagnosing', 'tirion_running', 'tirion_done', 'verified', 'committed', 'merged']
};
const nameOf = (kind, point) => (kind === 'flake' ? point : `${kind}:${point}`);
const ALL = Object.entries(POINTS).flatMap(([kind, points]) => points.map((point) => nameOf(kind, point)));

const FLAKY = { id: 'payment queue keeps submission order', file: 'tests/race.test.mjs', flakyVersion: '8262271' };
const ISSUE_FILE = 'agents/lib/morning.mjs';
const RUN_LIMIT_MS = 400000;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const here = import.meta.dirname;
const source = path.join(here, '../..');

function runAll() {
  let failed = 0;
  for (const name of ALL) {
    try {
      execFileSync(process.execPath, [import.meta.filename, name], { stdio: 'inherit' });
    } catch {
      failed += 1;
    }
  }
  console.log(`${ALL.length - failed}/${ALL.length} kill points recovered`);
  return failed ? 1 : 0;
}

const lines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : []);

/** A temporary clone with its own local remote, and saved history that makes the crew start the job at once. */
function prepare(kind, point) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `crash-drill-${kind}-${point}-`)));
  const repo = path.join(home, 'repo');
  const remote = path.join(home, 'remote.git');
  const git = (...args) => execFileSync('git', args, { cwd: fs.existsSync(repo) ? repo : home, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('clone', '-q', '--bare', source, remote);
  git('-C', remote, 'update-ref', 'refs/heads/main', 'HEAD');
  git('-C', remote, 'symbolic-ref', 'HEAD', 'refs/heads/main');
  git('clone', '-q', remote, repo);
  fs.cpSync(path.join(source, 'node_modules'), path.join(repo, 'node_modules'), { recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE });
  git('config', 'user.name', 'drill');
  git('config', 'user.email', 'drill@example.invalid');

  const runs = path.join(repo, 'runs');
  const results = kind === 'issue' ? ['passed', 'passed', 'passed', 'passed'] : ['passed', 'failed'];
  // Other flaky tests would compete with the one this drill is about.
  const { tests: planted } = JSON.parse(fs.readFileSync(path.join(repo, 'tests/planted.json'), 'utf8'));
  for (const file of Object.keys(planted)) fs.rmSync(path.join(repo, file), { force: true });
  // The crew's own tests are slow and the crew runs the suite dozens of times. The drill does not need them.
  fs.rmSync(path.join(repo, 'agents/lib/__tests__'), { recursive: true, force: true });
  if (kind !== 'issue') git('checkout', FLAKY.flakyVersion, '--', FLAKY.file);
  const startedAt = new Date(Date.now() - 60000).toISOString();
  fs.writeFileSync(path.join(runs, 'state.json'), JSON.stringify({ startedAt, phase: 'idle', currentFlake: null, currentSlug: null, branch: null, processed: [], merged: [], blocked: [], cycles: 0 }));
  for (const status of results) {
    const test = { id: FLAKY.id, file: path.join(repo, FLAKY.file), status, failureMessages: status === 'failed' ? ['AssertionError: expected [1,3,2]'] : [] };
    fs.appendFileSync(path.join(runs, 'cycles.jsonl'), `${JSON.stringify({ cycle: 0, ts: new Date().toISOString(), tests: [test] })}\n`);
  }
  git('add', '-A');
  git('commit', '-qm', 'setup');
  git('push', '-q', 'origin', 'main');
  const before = { merges: lines(path.join(runs, 'merges.jsonl')).length, refusals: lines(path.join(runs, 'refusals.jsonl')).length };
  fs.writeFileSync(path.join(home, 'creds.env'), 'MAIL_USER=drill@example.invalid\nMAIL_APP_PASSWORD=fake\n');
  return { home, repo, runs, git, before };
}

function startCrew({ home, repo }, { kind, point, run }) {
  const env = {
    ...process.env,
    SC: home, SCENARIO: kind, KILL_AT: point, ISSUE_FILE,
    PATH: `${path.join(here, 'bin')}:${process.env.PATH}`,
    VITEST_MAX_WORKERS: process.env.VITEST_MAX_WORKERS || '2',
    NIGHTSHIFT_CREDS: path.join(home, 'creds.env'),
    SONAR_TOKEN: 'fake', GOOGLE_API_KEY: 'fake', GEMINI_API_KEY: 'fake'
  };
  const args = ['--import', path.join(here, 'hook.mjs'), 'agents/overnight.mjs', '--once', '--interval-ms=300', `--max-issues=${kind === 'issue' ? 1 : 0}`];
  return new Promise((done) => {
    const log = fs.openSync(path.join(home, `run${run}.log`), 'w');
    const child = spawn(process.execPath, args, { cwd: repo, env, stdio: ['ignore', log, log] });
    const timer = setTimeout(() => child.kill('SIGKILL'), RUN_LIMIT_MS);
    child.on('exit', (code, signal) => {
      clearTimeout(timer);
      done(signal || code);
    });
  });
}

/** What must be true of the merged file for each kind of job. */
const MERGED_OK = {
  flake: (text) => text.includes('mockReturnValue(0)') && text.split('vi.spyOn').length === 2,
  dropped: (text) => MERGED_OK.flake(text),
  sendback: (text) => text.includes('mockReturnValue(0)') && text.split('// repaired').length === 2,
  issue: (text) => text.split('// simplified').length === 2
};

function problems({ home, repo, runs, git, before }, { kind, point, first, second }) {
  const calls = lines(path.join(home, 'calls.log'));
  const called = (name) => calls.filter((line) => line === name).length;
  const merges = lines(path.join(runs, 'merges.jsonl')).length - before.merges;
  const refusals = lines(path.join(runs, 'refusals.jsonl')).length - before.refusals;
  const prs = fs.existsSync(path.join(home, 'prs.json')) ? JSON.parse(fs.readFileSync(path.join(home, 'prs.json'), 'utf8')) : [];
  const state = JSON.parse(fs.readFileSync(path.join(runs, 'state.json'), 'utf8'));
  git('fetch', '-q');
  const merged = git('show', `origin/main:${kind === 'issue' ? ISSUE_FILE : FLAKY.file}`);
  const rounds = kind === 'sendback' ? 2 : 1;
  const tirionLimit = rounds + (point === 'tirion_running' ? 1 : 0);
  const agentLimit = rounds + (point === 'diagnosing' || kind === 'dropped' ? 1 : 0);
  const checks = [
    [first === 'SIGKILL' && second !== 'not killed', 'kill did not happen'],
    [second === 0, `restart exit ${second}`],
    [MERGED_OK[kind](merged), 'fix not on main'],
    [!merged.includes('PARTIAL'), 'half-written edit on main'],
    [prs.length === 1 && prs[0].state === 'MERGED', `prs ${JSON.stringify(prs.map((pr) => pr.state))}`],
    [merges === 1, `merge records ${merges}`],
    [refusals === 0, `refusals ${refusals}`],
    [git('branch', '--show-current').trim() === 'main', 'not on main'],
    [!git('status', '--porcelain', '--', 'tests', 'src', 'agents').trim(), 'leftover edits'],
    [!state.currentFlake, 'job still open'],
    [fs.existsSync(path.join(repo, 'runs/dashboard.html')), 'no dashboard'],
    [called('tirion') <= tirionLimit, `Tirion ran ${called('tirion')}x`],
    [kind !== 'dropped' || lines(path.join(runs, 'pipeline.jsonl')).some((line) => line.includes('"fix_restarted"')), 'the connection never dropped'],
    [called('mail') === 1, `morning mails ${called('mail')}`],
    [called('agent') <= agentLimit, `agent ran ${called('agent')}x`]
  ];
  return checks.filter(([ok]) => !ok).map(([, message]) => message);
}

async function drill(name, { show = false } = {}) {
  const [kind, point] = name.includes(':') ? name.split(':') : ['flake', name];
  const place = prepare(kind, point);
  const say = show ? console.log : () => {};
  const stop = show ? narrate(path.join(place.runs, 'pipeline.jsonl')) : () => {};
  say('Real crew, real git, real tests. Tirion, SonarQube, GitHub and the model are local stand-ins.\n');
  const first = await startCrew(place, { kind, point, run: 1 });
  await sleep(1000);
  say(`\n   kill -9 (moment: ${point}). Starting the same command again.\n`);
  const second = fs.existsSync(path.join(place.home, 'killed')) ? await startCrew(place, { kind, point, run: 2 }) : 'not killed';
  // A Tirion that outlived the crash would write now. Give it the time to do harm.
  await sleep(4500);
  stop();
  const bad = problems(place, { kind, point, first, second });
  if (show && !bad.length) say('\nOne pull request, one merge, no step done twice, no half-written edit on main.');
  console.log(bad.length ? 'FAIL' : 'ok  ', name.padEnd(24), bad.join('; '), bad.length ? place.home : '');
  if (!bad.length) fs.rmSync(place.home, { recursive: true, force: true });
  return bad.length ? 1 : 0;
}

const args = process.argv.slice(2);
const name = args.find((arg) => !arg.startsWith('--'));
if (!name) {
  process.exitCode = runAll();
} else if (ALL.includes(name)) {
  process.exitCode = await drill(name, { show: args.includes('--show') });
} else {
  console.error(`unknown kill point; use one of: ${ALL.join(', ')}`);
  process.exitCode = 2;
}
