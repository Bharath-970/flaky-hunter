import { describe, it, expect } from 'vitest';
import { resumeStage, needsCleanTree, STEPS, stepOf } from '../recovery.mjs';

describe('recovery', () => {
  it('resumes none when currentFlake is missing', () => {
    expect(resumeStage({}, null)).toBe('none');
    expect(resumeStage({ currentFlake: '' }, null)).toBe('none');
  });

  it('resumes redetect when slug, branch or fstate is missing', () => {
    expect(resumeStage({ currentFlake: 'f1' }, null)).toBe('redetect');
    expect(resumeStage({ currentFlake: 'f1', currentSlug: '', branch: 'main' }, {})).toBe('redetect');
    expect(resumeStage({ currentFlake: 'f1', currentSlug: 's1', branch: '' }, {})).toBe('redetect');
  });

  it('resumes ship when verified and verifyOk is true', () => {
    const state = { currentFlake: 'f1', currentSlug: 's1', branch: 'b1' };
    const fstate = { phase: 'verified', verifyOk: true };
    expect(resumeStage(state, fstate)).toBe('ship');
  });

  it('resumes decide when verified and verifyOk is not true', () => {
    const state = { currentFlake: 'f1', currentSlug: 's1', branch: 'b1' };
    expect(resumeStage(state, { phase: 'verified', verifyOk: false })).toBe('decide');
    expect(resumeStage(state, { phase: 'verified', verifyOk: undefined })).toBe('decide');
  });

  it('resumes verify when sessionId is set', () => {
    const state = { currentFlake: 'f1', currentSlug: 's1', branch: 'b1' };
    // Even if phase is verified, sessionId takes precedence over decide/ship if checked before or order-wise?
    // Wait, requirement: "one where fstate has a sessionId AND phase verified (must not be 'verify')" -> Wait!
    // Let's check rule order in prompt:
    // 3. 'ship': fstate.phase === 'verified' && verifyOk is true.
    // 4. 'decide': fstate.phase === 'verified' && verifyOk is not true.
    // 5. 'verify': fstate.sessionId is set.
    // So if phase is 'verified' and sessionId is set, ship/decide come BEFORE verify!
    const fstate = { phase: 'verified', verifyOk: true, sessionId: '123' };
    expect(resumeStage(state, fstate)).toBe('ship');
  });

  it('resumes verify when sessionId is set and phase is not verified', () => {
    const state = { currentFlake: 'f1', currentSlug: 's1', branch: 'b1' };
    const fstate = { phase: 'running', sessionId: '123' };
    expect(resumeStage(state, fstate)).toBe('verify');
  });

  it('resumes tirion when request_ready and requestFile is set', () => {
    const state = { currentFlake: 'f1', currentSlug: 's1', branch: 'b1' };
    const fstate = { phase: 'request_ready', requestFile: 'req.json' };
    expect(resumeStage(state, fstate)).toBe('tirion');
  });

  it('resumes diagnose for anything else', () => {
    const state = { currentFlake: 'f1', currentSlug: 's1', branch: 'b1' };
    const fstate = { phase: 'unknown' };
    expect(resumeStage(state, fstate)).toBe('diagnose');
  });

  it('needsCleanTree is correct for all seven stages', () => {
    expect(needsCleanTree('redetect')).toBe(true);
    expect(needsCleanTree('diagnose')).toBe(true);
    expect(needsCleanTree('tirion')).toBe(true);
    expect(needsCleanTree('verify')).toBe(false);
    expect(needsCleanTree('decide')).toBe(false);
    expect(needsCleanTree('ship')).toBe(false);
    expect(needsCleanTree('prepare')).toBe(false); // anything else
  });

  it('STEPS and stepOf are correct', () => {
    expect(STEPS).toEqual(['diagnose', 'prepare', 'tirion', 'verify', 'gate', 'merge']);
    expect(stepOf('diagnose')).toBe(1);
    expect(stepOf('tirion')).toBe(3);
    expect(stepOf('verify')).toBe(4);
    expect(stepOf('decide')).toBe(4);
    expect(stepOf('ship')).toBe(5);
    expect(stepOf('prepare')).toBeNull();
    expect(stepOf('gate')).toBeNull();
  });
});
