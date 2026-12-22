export function needsSonarFix({ gate, issues, rounds = 0, maxRounds = 1 } = {}) {
  if (rounds >= maxRounds) {
    return false;
  }
  const gateStatus = gate?.status;
  if (gateStatus === 'NONE' || gateStatus === 'TIMEOUT') {
    return false;
  }
  const hasErrorGate = gateStatus === 'ERROR';
  const totalIssues = issues?.total ?? issues?.issues?.length ?? 0;
  const hasIssues = totalIssues > 0 || (Array.isArray(issues?.issues) && issues.issues.length > 0);

  return Boolean(hasErrorGate || hasIssues);
}

export function sonarFindings({ gate, issues }) {
  const findings = [];

  // 1. Gate conditions not OK
  if (gate?.conditions && Array.isArray(gate.conditions)) {
    for (const cond of gate.conditions) {
      if (cond && cond.status && cond.status !== 'OK') {
        const metricKey = cond.metricKey ?? 'unknown';
        const actualValue = cond.actualValue ?? 'unknown';
        const errorThreshold = cond.errorThreshold ?? 'unknown';
        findings.push(`${metricKey}: ${actualValue}, the limit is ${errorThreshold}`);
      }
    }
  }

  // 2. Issues (at most 10)
  const issueList = issues?.issues;
  if (issueList && Array.isArray(issueList)) {
    let count = 0;
    for (const issue of issueList) {
      if (count >= 10) {
        break;
      }
      if (!issue) continue;
      const component = issue.component ?? '';
      let file = component;
      const colonIdx = component.indexOf(':');
      if (colonIdx !== -1) {
        file = component.slice(colonIdx + 1);
      }
      const line = issue.line;
      const rule = issue.rule ?? 'unknown';
      let message = issue.message ?? '';

      // Replace line breaks with spaces and cut to 200 characters
      message = message.replace(/[\r\n]+/g, ' ');
      if (message.length > 200) {
        message = message.slice(0, 200);
      }

      if (line !== undefined && line !== null && line !== '') {
        findings.push(`${file}:${line} ${rule}: ${message}`);
      } else {
        findings.push(`${file} ${rule}: ${message}`);
      }
      count++;
    }
  }

  return findings;
}

export function sonarReason(findings) {
  if (!findings || findings.length === 0) {
    return 'SonarQube gate failed without details';
  }
  return `SonarQube found: ${findings.join('; ')}`;
}

export function sonarRetryState(state, findings) {
  const currentState = state ?? {};
  const currentRounds = currentState.sonarRounds ?? 0;
  const currentAttempts = currentState.attempts ?? 1;

  return {
    ...currentState,
    sonarRounds: currentRounds + 1,
    sonarFindings: findings,
    attempts: currentAttempts + 1,
    phase: 'sonar_retry',
    verifyOk: false,
    sessionId: null,
    requestFile: null,
    diffPolicy: null,
    reruns: null,
    suite: null,
    bugCheck: null,
    rejection: null
  };
}
