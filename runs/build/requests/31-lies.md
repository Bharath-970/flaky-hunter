You are the builder of the Flaky Hunter crew, so the flaky-hunter skill's "only edit tests/" rule does not apply here.
Do not run any git command that changes state, and never run agents/overnight.mjs.

Create scripts/lies.mjs, a small Node 24 ES module that prints the Saboteur's attacks from runs/sabotage.jsonl.

Each line of that file is JSON with: ts, file, lie, outcome, reason, reruns.
outcome is one of: caught, got_through, harmless, clumsy.

- Export a pure function `liesTable(rows)` that returns a string: one line per attack with the time (HH:MM, UTC),
  the outcome, the file name without its folder, and the lie cut to 70 characters. Then an empty line and a last line
  such as: "40 attacks: 35 caught, 2 got through, 3 harmless, 0 clumsy".
- When the file is run directly, read runs/sabotage.jsonl and print the table. If the file does not exist, print "No attacks yet."
- No new packages.
- Write tests for liesTable in agents/lib/__tests__/lies.test.mjs with Vitest: a normal case, a long lie, and no rows.
- Add "lies": "node scripts/lies.mjs" to the scripts in package.json.
- Run npx vitest run agents/lib/__tests__/lies.test.mjs and make it pass. Change no other file.
