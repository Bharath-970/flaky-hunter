import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const repoRoot = join(__dirname, '../..');

// Load creds file if SONAR_TOKEN is missing
export function parseCredsContent(content) {
  const out = {};
  for (const line of String(content || '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const cleanLine = trimmed.replace(/^export\s+/, '');
    const eqIdx = cleanLine.indexOf('=');
    if (eqIdx === -1) continue;
    const key = cleanLine.slice(0, eqIdx).trim();
    let val = cleanLine.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && val) out[key] = val;
  }
  return out;
}

const credsFile = process.env.NIGHTSHIFT_CREDS || join(homedir(), '.nightshift', 'creds.env');

/**
 * The owner's mail account, read when the mail goes out. It stays out of the environment, because Tirion and
 * every test run inherit that.
 */
export function mailAccount(file = credsFile) {
  const creds = existsSync(file) ? parseCredsContent(readFileSync(file, 'utf8')) : {};
  return { address: creds.MAIL_USER, password: creds.MAIL_APP_PASSWORD };
}

if (!process.env.SONAR_TOKEN) {
  if (existsSync(credsFile)) {
    try {
      const creds = parseCredsContent(readFileSync(credsFile, 'utf8'));
      for (const [key, val] of Object.entries(creds)) {
        if (process.env[key] === undefined && !key.startsWith('MAIL_')) process.env[key] = val;
      }
    } catch {}
  }
}

// Google/Omega key
let googleApiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
if (!googleApiKey) {
  const connectJsonPath = join(homedir(), '.omega', 'connect.json');
  if (existsSync(connectJsonPath)) {
    try {
      const parsed = JSON.parse(readFileSync(connectJsonPath, 'utf8'));
      googleApiKey = parsed?.credentials?.google?.secret;
    } catch {}
  }
}

// Omega reads the key from the environment.
if (googleApiKey && !process.env.GOOGLE_API_KEY && !process.env.GEMINI_API_KEY) process.env.GOOGLE_API_KEY = googleApiKey;

const host = process.env.SONAR_HOST || 'https://sonarcloud.io';
const token = process.env.SONAR_TOKEN;
const org = process.env.SONAR_ORG || 'bharath-970';
const projectKey = process.env.SONAR_PROJECT_KEY || 'Bharath-970_flaky-hunter';

const runsDir = join(repoRoot, 'runs');

const paths = Object.freeze({
  runsDir,
  cyclesFile: join(runsDir, 'cycles.jsonl'),
  stateFile: join(runsDir, 'state.json'),
  tirionDir: join(runsDir, 'tirion'),
  gateDir: join(runsDir, 'gate'),
  proofsDir: join(runsDir, 'proofs'),
  buildDir: join(runsDir, 'build'),
  stateDir: join(runsDir, 'state'),
  ledgerFile: join(runsDir, 'ledger.json'),
  reportFile: join(runsDir, 'REPORT.md'),
  dashboardFile: join(runsDir, 'dashboard.html'),
  traceFile: join(runsDir, 'omega-trace.jsonl'),
  journalFile: join(runsDir, 'state', 'journal.jsonl'),
  checkpointFile: join(runsDir, 'state', 'checkpoint.json')
});

const tirion = Object.freeze({
  providerProfile: 'google',
  baseModel: 'gemini-3.5-flash-lite',
  maxFixAttempts: 2,
  rerunTimes: 20,
  suiteRerunTimes: 5,
  errorPauseMs: 20000,
  maxFlakesPerNight: 10,
  maxIssuesPerNight: 3,
  maxSabotagesPerNight: 40,
  minutesBetweenSabotages: 10,
  runWindowHours: 8
});

// Ensure directories exist
mkdirSync(runsDir, { recursive: true });
for (const p of [paths.tirionDir, paths.gateDir, paths.proofsDir, paths.buildDir, paths.stateDir]) {
  mkdirSync(p, { recursive: true });
}

function mask(value) {
  return (value && typeof value === 'string' && value.trim().length > 0) ? 'set' : 'missing';
}

export const config = Object.freeze({
  repoRoot,
  runsDir,
  sonar: { host, token, org, projectKey },
  googleApiKey,
  paths,
  tirion
});

export { repoRoot, runsDir, mask };
