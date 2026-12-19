import { createOmegaEvidenceProofReceipt, createPromotionLedger } from '@future-agi/omega-core';
import { config } from './env.mjs';

export function createMergeReceipt({ pr, gate, reruns, suite, diffPolicy, sessionId, evidenceRefs, bugCheck }) {
  const checks = [
    {
      id: 'independent-reruns',
      status: reruns?.allPassed ? 'passed' : 'failed',
      assertions: [`target file ${reruns?.passRuns ?? 0}/${reruns?.times ?? 0} runs passed`]
    },
    {
      id: 'full-suite',
      status: (suite?.allPassed ?? (suite?.ran && (suite?.unexpectedFailures || []).length === 0)) ? 'passed' : 'failed',
      assertions: [
        suite?.allPassed != null
          ? `full suite ${suite.passRuns ?? 0}/${suite.times ?? 0} runs passed`
          : `full suite passed=${suite?.numPassed ?? 0} failed=${suite?.numFailed ?? 0}; unexpected regressions: ${(suite?.unexpectedFailures || []).length}`
      ]
    },
    {
      id: 'sonar-gate',
      status: gate?.status === 'OK' ? 'passed' : 'failed',
      assertions: [`quality gate ${gate?.status || 'NONE'}`]
    },
    {
      id: 'diff-policy',
      status: diffPolicy?.ok ? 'passed' : 'failed',
      assertions: [diffPolicy?.detail || 'tests-only diff, no skips/deletions']
    },
    {
      id: 'still-catches-bugs',
      status: bugCheck?.ok ? 'passed' : 'failed',
      assertions: [bugCheck?.reason || 'bug check did not run']
    }
  ];
  return createOmegaEvidenceProofReceipt({
    surface: 'flaky-hunter-merge',
    subject: { kind: 'pull_request', id: String(pr), ref: `pr-${pr}` },
    generatedAt: new Date().toISOString(),
    checks,
    evidenceRefs: {
      gate: evidenceRefs?.gate || [`runs/gate/pr-${pr}.json`],
      tirion: evidenceRefs?.tirion || [`runs/tirion/pr-${pr}-events.jsonl`],
      ...(sessionId ? { session: [`tirion-session:${sessionId}`] } : {}),
      ...(evidenceRefs?.extra || {})
    }
  });
}

export function openLedger(filePath = config.paths.ledgerFile) {
  return createPromotionLedger(() => new Date().toISOString(), { filePath });
}

export function recordDecision(ledger, { merged, pr, reason, sessionId, gateStatus, metadata = {} }) {
  const entry = ledger.record({
    kind: 'promote',
    subject: { kind: 'agent', id: 'flaky-hunter', ref: `pr-${pr}` },
    reason: `${merged ? 'MERGED' : 'BLOCKED'} pr=${pr} gate=${gateStatus || 'NONE'} session=${sessionId || 'n/a'}: ${reason}`,
    metadata: {
      decision: merged ? 'merged' : 'blocked',
      pr,
      sessionId: sessionId || null,
      gateStatus: gateStatus || null,
      at: new Date().toISOString(),
      ...metadata
    }
  });
  return entry;
}

export function listLedger(ledger) {
  try {
    return ledger.list();
  } catch {
    return [];
  }
}
