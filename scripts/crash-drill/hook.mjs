// Preloaded into the crew only. Fakes Google and Sonar, and SIGKILLs the crew once at KILL_AT.
import fs from 'node:fs'; import cp from 'node:child_process'; import { syncBuiltinESMExports } from 'node:module';
const K = process.env.KILL_AT, flag = process.env.SC + '/killed';
const w = fs.writeFileSync, r = fs.readFileSync, ren = fs.renameSync, app = fs.appendFileSync, sp = cp.spawn;
const die = (p) => { if (K === p && !fs.existsSync(flag)) { w(flag, new Date().toISOString()); process.kill(process.pid, 'SIGKILL'); } };
const saved = (p) => { p = String(p); if (!p.endsWith('.json') || p.includes('checkpoint')) return; let j; try { j = JSON.parse(r(p, 'utf8')); } catch { return; }
  if (p.endsWith('/runs/state.json')) { if (j.phase === 'detected') die('detected'); }
  else if (/\/runs\/state\/[^/]+$/.test(p)) die(j.phase); };
fs.writeFileSync = (p, ...a) => { const x = w(p, ...a); saved(p); return x; };
fs.renameSync = (a, b) => { const x = ren(a, b); saved(b); return x; };
fs.appendFileSync = (p, ...a) => { const x = app(p, ...a); if (String(p).endsWith('merges.jsonl')) die('merge_recorded'); return x; };
let tirionDone = false, suites = 0;
cp.spawn = (c, args = [], o) => { const ch = sp(c, args, o); const s = [c, ...args].join(' ');
  if (c === 'tirion' && args.includes('--prompt')) { setTimeout(() => die('tirion_running'), 700); ch.on('close', () => { tirionDone = true; }); }
  if (/vitest/.test(s) && tirionDone && ++suites === 5) setTimeout(() => die('verifying'), 100);
  const after = (p) => ch.on('close', () => die(p));
  if (c === 'git' && args.includes('commit') && s.includes('fix(test)')) after('committed');
  if (c === 'git' && args.includes('push') && s.includes('flaky-fix/')) after('pushed');
  if (c === 'gh' && s.includes('pr create')) after('pr_created');
  if (s.includes('@sonar/scan')) after('scanned');
  if (c === 'gh' && s.includes('pr merge')) after('merged');
  return ch; };
syncBuiltinESMExports();
const real = globalThis.fetch;
const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (u, o) => { const s = String(u?.url || u);
  if (s.includes('/api/qualitygates')) return json({ projectStatus: { status: 'OK', conditions: [] } });
  if (s.includes('/api/issues')) return json({ total: 0, issues: [] });
  if (s.includes('googleapis')) { app(process.env.SC + '/calls.log', 'diagnose\n'); die('diagnosing');
    const text = '{"cause":"race-ordering","evidence":"order","strategy":"injected seed","constraints":[],"confidence":0.9,"needsEvidence":false}';
    const stream = /"stream":true/.test(String(o?.body)); const base = { id: 'x', created: 1, model: 'fake', usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
    return stream ? new Response('data: ' + JSON.stringify({ ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', content: text }, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } })
      : json({ ...base, object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }); }
  throw new Error('network blocked in test: ' + s.slice(0, 80)); };
