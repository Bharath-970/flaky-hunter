// Prints the crew's own event log in plain words while a drill runs.
import fs from 'node:fs';

const TELL = {
  overnight_start: () => 'the crew starts',
  cycle: (e) => `suite run ${e.cycle}: ${e.fail ? `${e.fail} failed` : 'all passed'}`,
  sonar_patrol: (e) => `SonarQube lists ${e.open} open issue(s); taking ${e.picked || 'none'}`,
  request_prepared: () => 'an Omega agent wrote the request; Tirion starts',
  verified: (e) => `the fix ${e.verifyOk ? 'passed' : 'FAILED'} the checks (${e.reruns} reruns)`,
  sonar_scan: (e) => `SonarQube scanned pull request ${e.pr}`,
  sonar_feedback: (e) => `${e.reason} Back to Tirion.`,
  merged: (e) => `merged pull request ${e.pr}, gate ${e.gate}`,
  fix_restarted: () => 'the connection to the model dropped; going on from the last finished step',
  resumed: (e) => `RESUMED at step ${e.step} of ${e.steps}; the earlier steps are not repeated`,
  overnight_done: () => 'the crew is done and has drawn its dashboard'
};

/** Follows the log from its current end. Returns a function that prints the rest and stops. */
export function narrate(file, print = console.log) {
  let seen = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').length : 0;
  const flush = () => {
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const end = text.lastIndexOf('\n') + 1;
    if (end <= seen) return;
    for (const line of text.slice(seen, end).split('\n').filter(Boolean)) {
      const event = JSON.parse(line);
      const words = TELL[event.event]?.(event);
      if (words) print(`${event.ts.slice(11, 19)}  ${words}`);
    }
    seen = end;
  };
  const timer = setInterval(flush, 250);
  return () => {
    clearInterval(timer);
    flush();
  };
}
