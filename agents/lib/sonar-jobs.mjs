export function pickIssue({ issues, known }) {
  if (!issues || !Array.isArray(issues)) return null;
  const knownSet = new Set(known || []);

  const severityOrder = {
    BLOCKER: 0,
    CRITICAL: 1,
    MAJOR: 2,
    MINOR: 3,
    INFO: 4
  };

  const filtered = issues.filter(issue => {
    if (!issue || typeof issue !== 'object') return false;
    if (issue.type !== 'CODE_SMELL' && issue.type !== 'BUG') return false;
    const component = issue.component;
    if (typeof component !== 'string') return false;
    const colonIdx = component.indexOf(':');
    const file = colonIdx !== -1 ? component.slice(colonIdx + 1) : component;
    if (!file.endsWith('.mjs')) return false;
    if (!file.startsWith('agents/') && !file.startsWith('src/')) return false;
    if (file.includes('__tests__')) return false;

    const id = `${issue.rule} in ${file}`;
    if (knownSet.has(id)) return false;

    return true;
  });

  if (filtered.length === 0) return null;

  filtered.sort((a, b) => {
    const sevA = severityOrder[a.severity] ?? 99;
    const sevB = severityOrder[b.severity] ?? 99;
    if (sevA !== sevB) return sevA - sevB;
    return (a.key || '').localeCompare(b.key || '');
  });

  const best = filtered[0];
  const colonIdx = best.component.indexOf(':');
  const file = colonIdx !== -1 ? best.component.slice(colonIdx + 1) : best.component;
  const id = `${best.rule} in ${file}`;

  return {
    kind: 'issue',
    id,
    key: best.key,
    rule: best.rule,
    line: best.line,
    message: best.message,
    file,
    signatures: [best.message],
    passes: 0,
    failures: 0
  };
}

export function issueDiffPolicy({ changedFiles, file, diff }) {
  if (!changedFiles || changedFiles.length === 0) {
    return {
      ok: false,
      onlyTests: false,
      weakened: false,
      deletedTest: false,
      changedFiles: changedFiles || [],
      detail: 'no change was made'
    };
  }

  const unrelated = changedFiles.filter(f => f !== file);
  if (unrelated.length > 0) {
    return {
      ok: false,
      onlyTests: false,
      weakened: false,
      deletedTest: false,
      changedFiles,
      detail: `unrelated change: ${unrelated.join(',')}`
    };
  }

  let weakened = false;
  if (typeof diff === 'string') {
    const lines = diff.split('\n');
    for (const line of lines) {
      if (line.startsWith('+') && !line.startsWith('+++')) {
        const lower = line.toLowerCase();
        if (lower.includes('nosonar') || lower.includes('eslint-disable') || lower.includes('@ts-ignore')) {
          weakened = true;
          break;
        }
      }
    }
  }

  if (weakened) {
    return {
      ok: false,
      onlyTests: false,
      weakened: true,
      deletedTest: false,
      changedFiles,
      detail: 'silenced the check instead of fixing it'
    };
  }

  return {
    ok: true,
    onlyTests: false,
    weakened: false,
    deletedTest: false,
    changedFiles,
    detail: `only ${file} changed, no check silenced`
  };
}

export function issueStillOpen({ issues, job }) {
  if (!issues || !Array.isArray(issues) || !job) return false;
  return issues.some(issue => {
    if (!issue || typeof issue !== 'object') return false;
    if (issue.rule !== job.rule) return false;
    const component = issue.component;
    if (typeof component !== 'string') return false;
    const colonIdx = component.indexOf(':');
    const file = colonIdx !== -1 ? component.slice(colonIdx + 1) : component;
    return file === job.file;
  });
}
