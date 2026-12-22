export function heldUp({ cycles, flake, mergedAt, until }) {
  if (!Array.isArray(cycles)) {
    return { runs: 0, failures: 0, firstFailureAt: null };
  }

  let runs = 0;
  let failures = 0;
  let firstFailureAt = null;

  for (const cycle of cycles) {
    if (!cycle || !cycle.ts) continue;
    const ts = cycle.ts;

    // Use only cycles with ts later than mergedAt and, when until is given, not later than until.
    // Compare the ISO strings directly.
    if (ts <= mergedAt) continue;
    if (until && ts > until) continue;

    if (!Array.isArray(cycle.tests)) continue;

    for (const test of cycle.tests) {
      if (!test || test.id !== flake) continue;
      const status = test.status;

      // Ignore any status other than passed and failed.
      if (status !== 'passed' && status !== 'failed') continue;

      runs++;

      if (status === 'failed') {
        failures++;
        if (firstFailureAt === null) {
          firstFailureAt = ts;
        }
      }
    }
  }

  return { runs, failures, firstFailureAt };
}
