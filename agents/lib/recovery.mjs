export function resumeStage(state, fstate) {
  if (!state || !state.currentFlake) {
    return 'none';
  }
  if (!state.currentSlug || !state.branch || !fstate) {
    return 'redetect';
  }
  if (fstate.phase === 'verified' && fstate.verifyOk === true) {
    return 'ship';
  }
  if (fstate.phase === 'verified' && fstate.verifyOk !== true) {
    return 'decide';
  }
  if (fstate.sessionId) {
    return 'verify';
  }
  if (fstate.phase === 'request_ready' && fstate.requestFile) {
    return 'tirion';
  }
  return 'diagnose';
}

export const needsCleanTree = (stage) => {
  return stage === 'redetect' || stage === 'diagnose' || stage === 'tirion';
};

export const STEPS = ['diagnose', 'prepare', 'tirion', 'verify', 'gate', 'merge'];

export function stepOf(stage) {
  switch (stage) {
    case 'diagnose':
      return 1;
    case 'tirion':
      return 3;
    case 'verify':
    case 'decide':
      return 4;
    case 'ship':
      return 5;
    default:
      return null;
  }
}
