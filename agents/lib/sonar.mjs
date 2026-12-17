import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './env.mjs';
import { runCommand, sleep } from './proc.mjs';

const authHeader = () => `Basic ${Buffer.from(`${config.sonar.token || ''}:`).toString('base64')}`;

async function apiGet(path) {
  const res = await fetch(`${config.sonar.host}${path}`, {
    headers: { Authorization: authHeader(), Accept: 'application/json' }
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Sonar GET ${path} -> ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

const prQuery = (pullRequest) =>
  pullRequest ? `&pullRequest=${encodeURIComponent(pullRequest)}` : '';

export async function getGate({ pullRequest } = {}) {
  const q = `/api/qualitygates/project_status?projectKey=${encodeURIComponent(
    config.sonar.projectKey
  )}${prQuery(pullRequest)}`;
  const json = await apiGet(q);
  return json.projectStatus;
}

export async function searchIssues({ pullRequest, resolved = false, ps = 50 } = {}) {
  const q =
    `/api/issues/search?componentKeys=${encodeURIComponent(config.sonar.projectKey)}` +
    `&resolved=${resolved}&ps=${ps}${prQuery(pullRequest)}`;
  return apiGet(q);
}

export function gateDecision(gate) {
  const status = gate?.status || 'NONE';
  const failed = (gate?.conditions || []).filter((c) => c.status && c.status !== 'OK');
  const reasons =
    status === 'OK'
      ? []
      : [
          `quality gate status ${status}`,
          ...failed.map(
            (f) => `${f.metricKey} ${f.status} (actual ${f.actualValue}, threshold ${f.errorThreshold})`
          )
        ];
  return { mergeable: status === 'OK', status, failedConditions: failed, reasons };
}

export function formatIssues(issuesJson) {
  const issues = issuesJson?.issues || [];
  if (!issues.length) return 'No open SonarQube issues.';
  return issues
    .slice(0, 30)
    .map((i) => {
      const file = (i.component || '').split('/').pop();
      return `- [${i.severity}/${i.type}] ${file}: ${i.message}`;
    })
    .join('\n');
}

export async function pollGate({ pullRequest, timeoutMs = 180000, intervalMs = 6000, onPoll } = {}) {
  const deadline = Date.now() + timeoutMs;
  let gate = { status: 'NONE', conditions: [] };
  for (;;) {
    try {
      gate = await getGate({ pullRequest });
    } catch (err) {
      gate = { ...gate, lastError: err.message };
    }
    const status = gate.status || 'NONE';
    if (onPoll) await onPoll(status, gate);
    if (status === 'OK' || status === 'ERROR') return gate;
    if (Date.now() >= deadline) {
      return { status: 'TIMEOUT', conditions: gate.conditions || [], lastError: gate.lastError };
    }
    await sleep(intervalMs);
  }
}

export async function runPrScan({
  pr,
  branch,
  base = 'main',
  lcovPath = join(config.repoRoot, 'coverage', 'lcov.info'),
  exclusions = 'runs/**,coverage/**,node_modules/**,.scannerwork/**',
  cwd = config.repoRoot,
  timeoutMs = 180000
} = {}) {
  const args = [
    '--yes',
    '@sonar/scan',
    `-Dsonar.host.url=${config.sonar.host}`,
    `-Dsonar.organization=${config.sonar.org}`,
    `-Dsonar.projectKey=${config.sonar.projectKey}`,
    `-Dsonar.pullrequest.key=${pr}`,
    `-Dsonar.pullrequest.branch=${branch}`,
    `-Dsonar.pullrequest.base=${base}`,
    `-Dsonar.exclusions=${exclusions}`,
    `-Dsonar.tests=tests,agents/lib/__tests__`,
    `-Dsonar.test.inclusions=**/*.test.mjs,**/*.spec.mjs,**/__tests__/**`
  ];
  if (lcovPath && existsSync(lcovPath)) {
    args.push(`-Dsonar.javascript.lcov.reportPaths=${lcovPath}`);
  }
  const res = await runCommand('npx', args, {
    cwd,
    timeoutMs,
    env: { SONAR_TOKEN: config.sonar.token || '' }
  });
  return {
    code: res.code,
    timedOut: res.timedOut,
    stdoutTail: (res.stdout || '').slice(-1200),
    stderrTail: (res.stderr || '').slice(-800)
  };
}
