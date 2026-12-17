import { runCommand } from './proc.mjs';
import { config } from './env.mjs';

const cwd = (dir) => dir || config.repoRoot;

async function git(args, opts = {}) {
  const res = await runCommand('git', args, { cwd: cwd(opts.cwd), timeoutMs: opts.timeoutMs || 120000 });
  if (res.code !== 0) {
    throw new Error(`git ${args.join(' ')} failed (${res.code}): ${(res.stderr || res.stdout).slice(-400)}`);
  }
  return (res.stdout || '').trim();
}

async function gh(args, opts = {}) {
  const res = await runCommand('gh', args, { cwd: cwd(opts.cwd), timeoutMs: opts.timeoutMs || 120000 });
  if (res.code !== 0) {
    throw new Error(`gh ${args.join(' ')} failed (${res.code}): ${(res.stderr || res.stdout).slice(-400)}`);
  }
  return (res.stdout || '').trim();
}

export const currentBranch = (dir) => git(['branch', '--show-current'], { cwd: dir });
export const checkoutNewBranch = (name, dir) => git(['checkout', '-B', name], { cwd: dir });
export const addPaths = (paths, dir) => git(['add', ...paths], { cwd: dir });
export const commitMessage = (message, dir) => git(['commit', '-m', message], { cwd: dir });
export const pushBranch = (branch, dir) => git(['push', '-u', 'origin', branch], { cwd: dir });
export const checkoutMain = (dir) => git(['checkout', 'main'], { cwd: dir });
export const pullMain = (dir) => git(['pull', 'origin', 'main'], { cwd: dir });

export async function createPr({ base = 'main', head, title, body, dir } = {}) {
  const url = await gh(
    ['pr', 'create', '--base', base, '--head', head, '--title', title, '--body', body],
    { cwd: dir }
  );
  const number = await gh(['pr', 'view', url, '--json', 'number', '-q', '.number'], { cwd: dir });
  return { number: Number(number), url: url.trim() };
}

export async function mergeSquashDelete(number, dir) {
  return gh(['pr', 'merge', String(number), '--squash', '--delete-branch'], { cwd: dir });
}

export async function checkoutMainAndPull(dir) {
  await checkoutMain(dir);
  await pullMain(dir);
  return git(['log', '--oneline', '-1'], { cwd: dir });
}
