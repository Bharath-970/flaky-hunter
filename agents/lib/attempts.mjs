import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { runCommand } from './proc.mjs';

export const attemptName = (slug, attempt) => (attempt > 1 ? `${slug}-a${attempt}` : slug);

/** Only a fix that was really verified and rejected earns another try. */
export function shouldRetry(flakeState, maxAttempts) {
  return (
    !flakeState.verifyOk &&
    Boolean(flakeState.diffPolicy) &&
    !flakeState.rateLimit &&
    (flakeState.attempts || 1) < maxAttempts
  );
}

/** An error ended the attempt before any check looked at a fix, so nothing was refused. */
export const stoppedBeforeChecks = ({ after, runError }) => Boolean(runError) && !after.verifyOk && !after.diffPolicy;

export function nextAttemptState(flakeState, reason, patch) {
  return {
    ...flakeState,
    attempts: (flakeState.attempts || 1) + 1,
    phase: 'started',
    sessionId: null,
    verifyOk: false,
    diffPolicy: null,
    reruns: null,
    suite: null,
    bugCheck: null,
    rateLimit: null,
    unexpectedFailures: [],
    rejection: { reason, patch: patch.slice(0, 4000) }
  };
}

/** Undoes edits under `paths`, keeping a copy: tracked ones as a patch, new files moved. */
export async function setAsideEdits({ repoRoot, outDir, name, paths = ['tests', 'src'] }) {
  if (!repoRoot) throw new Error('setAsideEdits needs repoRoot');
  const git = async (...args) => {
    const res = await runCommand('git', ['-C', repoRoot, ...args], { cwd: repoRoot });
    if (res.code !== 0) throw new Error(`git ${args[0]} failed: ${(res.stderr || res.error || '').slice(0, 200)}`);
    return res.stdout;
  };
  mkdirSync(outDir, { recursive: true });
  const patch = await git('diff', 'HEAD', '--', ...paths);
  if (patch) writeFileSync(join(outDir, `${name}.patch`), patch);
  const untracked = (await git('ls-files', '-z', '--others', '--exclude-standard', '--', ...paths)).split('\0');
  for (const file of untracked.filter(Boolean)) {
    const target = join(outDir, name, file);
    mkdirSync(dirname(target), { recursive: true });
    renameSync(join(repoRoot, file), target);
  }
  await git('checkout', 'HEAD', '--', ...paths);
  return patch;
}
