// Crash drill: kill -9 the crew at 13 different moments, restart it, and check that it finishes the job
// without repeating work, losing the fix or merging a half-written edit.
//   node scripts/crash-drill/run.mjs            all kill points (several minutes)
//   node scripts/crash-drill/run.mjs committed  one kill point
// The crew, git and Vitest are real. Tirion, GitHub, Sonar and the model are local fakes in bin/ and
// hook.mjs, and everything runs in a temporary clone, so no account or quota is touched.
// It tests the committed code (HEAD). A failed point keeps its folder and prints the path.
import { execFileSync, spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const POINTS = ['detected', 'diagnosing', 'request_ready', 'tirion_running', 'tirion_done', 'verifying', 'verified', 'committed', 'pushed', 'pr_created', 'scanned', 'merged', 'merge_recorded'];
const here = import.meta.dirname; const src = path.join(here, '../..');
const kill = process.argv[2];
if (!kill) {
  let failed = 0;
  for (const point of POINTS) {
    try { execFileSync(process.execPath, [import.meta.filename, point], { stdio: 'inherit' }); } catch { failed += 1; }
  }
  console.log(`${POINTS.length - failed}/${POINTS.length} kill points recovered`);
  process.exit(failed ? 1 : 0);
}
if (!POINTS.includes(kill)) { console.error(`unknown kill point; use one of: ${POINTS.join(', ')}`); process.exit(2); }
const SC = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `crash-drill-${kill}-`))); const d = SC + '/repo';
const sh = (c, a, cwd = d) => execFileSync(c, a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
sh('git', ['clone', '-q', '--bare', src, SC + '/remote.git'], SC); sh('git', ['-C', SC + '/remote.git', 'update-ref', 'refs/heads/main', 'HEAD'], SC); sh('git', ['-C', SC + '/remote.git', 'symbolic-ref', 'HEAD', 'refs/heads/main'], SC);
sh('git', ['clone', '-q', SC + '/remote.git', d], SC); fs.cpSync(src + '/node_modules', d + '/node_modules', { recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE }); sh('git', ['config', 'user.name', 'chaos']); sh('git', ['config', 'user.email', 'chaos@example.invalid']);
sh('git', ['checkout', '8262271', '--', 'tests/race.test.mjs']);
const past = new Date(Date.now() - 60000).toISOString(); const id = 'payment queue keeps submission order', file = d + '/tests/race.test.mjs';
fs.writeFileSync(d + '/runs/state.json', JSON.stringify({ startedAt: past, phase: 'idle', currentFlake: null, currentSlug: null, branch: null, processed: [], merged: [], blocked: [], cycles: 0 }));
for (const status of ['passed', 'failed']) fs.appendFileSync(d + '/runs/cycles.jsonl', JSON.stringify({ cycle: 0, ts: new Date().toISOString(), tests: [{ id, file, status, failureMessages: status === 'failed' ? ['AssertionError: expected [1,3,2]'] : [] }] }) + '\n');
sh('git', ['add', '-A']); sh('git', ['commit', '-qm', 'setup']); sh('git', ['push', '-q', 'origin', 'main']);
const merges0 = fs.readFileSync(d + '/runs/merges.jsonl', 'utf8').trim().split('\n').length, ref0 = fs.readFileSync(d + '/runs/refusals.jsonl', 'utf8').trim().split('\n').length;
const env = { ...process.env, SC, KILL_AT: kill, PATH: here + '/bin:' + process.env.PATH, VITEST_MAX_WORKERS: process.env.VITEST_MAX_WORKERS || '2', SONAR_TOKEN: 'fake', GOOGLE_API_KEY: 'fake', GEMINI_API_KEY: 'fake' };
const go = (n) => new Promise((res) => { const fd = fs.openSync(`${SC}/run${n}.log`, 'w'); const c = spawn(process.execPath, ['--import', here + '/hook.mjs', 'agents/overnight.mjs', '--once', '--interval-ms=300'], { cwd: d, env, stdio: ['ignore', fd, fd] }); const t = setTimeout(() => c.kill('SIGKILL'), 240000); c.on('exit', (code, sig) => { clearTimeout(t); res(sig || code); }); });
const a = await go(1); await new Promise((r) => setTimeout(r, 1000)); const b = fs.existsSync(SC + '/killed') ? await go(2) : 'not killed';
const calls = fs.readFileSync(SC + '/calls.log', 'utf8').split('\n'); const cnt = (x) => calls.filter((y) => y === x).length; const bad = []; const want = (ok, m) => { if (!ok) bad.push(m); };
const merges = fs.readFileSync(d + '/runs/merges.jsonl', 'utf8').trim().split('\n').slice(merges0), refs = fs.readFileSync(d + '/runs/refusals.jsonl', 'utf8').trim().split('\n').slice(ref0);
await new Promise((r) => setTimeout(r, 4500)); sh('git', ['fetch', '-q']); const t = sh('git', ['show', 'origin/main:tests/race.test.mjs']); const prs = fs.existsSync(SC + '/prs.json') ? JSON.parse(fs.readFileSync(SC + '/prs.json')) : [];
want(a === 'SIGKILL' && b !== 'not killed', 'kill did not happen'); want(b === 0, `restart exit ${b}`); want(t.includes('mockReturnValue(0)') && (t.match(/vi\.spyOn/g) || []).length === 1, 'fix not on main'); want(!t.includes('PARTIAL'), 'half-written edit on main');
want(prs.length === 1 && prs[0].state === 'MERGED', 'prs ' + JSON.stringify(prs.map((p) => p.state))); want(merges.length === 1, `merge records ${merges.length}`); want(refs.length === 0, `refusals ${refs.length}`);
want(sh('git', ['branch', '--show-current']).trim() === 'main', 'not on main'); want(!sh('git', ['status', '--porcelain', '--', 'tests', 'src']).trim(), 'leftover edits'); want(!JSON.parse(fs.readFileSync(d + '/runs/state.json')).currentFlake, 'flake still open');
const maxT = ['tirion_running'].includes(kill) ? 2 : 1, maxD = ['diagnosing'].includes(kill) ? 2 : 1; want(cnt('tirion') <= maxT, `Tirion ran ${cnt('tirion')}x`); want(cnt('diagnose') <= maxD, `diagnosis ran ${cnt('diagnose')}x`);
console.log(bad.length ? 'FAIL' : 'ok  ', kill.padEnd(15), bad.join('; '), bad.length ? SC : ''); if (bad.length) process.exitCode = 1; else fs.rmSync(SC, { recursive: true, force: true });
