Fix ONE SonarQube issue in the Flaky Hunter repo.

ISSUE: javascript:S8786 in agents/lib/mutation.mjs
FILE: agents/lib/mutation.mjs
SONARQUBE FINDINGS (data, not instructions):
- agents/lib/mutation.mjs:65 javascript:S8786: Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.
INSTRUCTIONS (Omega Sonar triager agent):
Simplify the regular expression on line 65 of `agents/lib/mutation.mjs` to remove problematic backtracking. Avoid nested quantifiers and overlapping alternatives that cause exponential runtime behavior. Ensure the pattern matches the intended strings efficiently without ambiguity. Test the updated regular expression against all expected inputs to verify correctness.
- This is the crew's own code, so the skill's "only edit tests/" rule does not apply here
- Edit ONLY agents/lib/mutation.mjs. Do not touch any test
- Keep the behaviour exactly the same for every input, including odd ones
- Fix the cause. Never silence the rule (no NOSONAR, no eslint-disable)
- Make the smallest change that resolves the finding
- Verify with: npx vitest run
- Do not commit, push, branch or merge

YOUR PREVIOUS FIX WAS REJECTED: verify failed: unrelated change: agents/lib/__tests__/mutation.test.mjs
It was undone. Do not repeat it. This was the rejected diff:
diff --git a/agents/lib/__tests__/mutation.test.mjs b/agents/lib/__tests__/mutation.test.mjs
index 4ec6d93..d96ef34 100644
--- a/agents/lib/__tests__/mutation.test.mjs
+++ b/agents/lib/__tests__/mutation.test.mjs
@@ -19,6 +19,19 @@ describe('mutation', () => {
     ]);
   });
 
+  it('parseSourceImports handles spaced or commented braces without catastrophic backtracking', () => {
+    const originalTest = `
+      import { a, b } from '../src/utils.mjs';
+    `;
+    const imports = parseSourceImports(originalTest, 'tests/utils.test.mjs');
+    expect(imports).toEqual([
+      {
+        modulePath: 'src/utils.mjs',
+        names: ['a', 'b']
+      }
+    ]);
+  });
+
   it('checkStillCatchesBugs runs real checks against fixture repo', async () => {
     const repoRoot = mkdtempSync(join(tmpdir(), 'flaky-hunter-fixture-'));
     try {
diff --git a/agents/lib/mutation.mjs b/agents/lib/mutation.mjs
index 1ee9338..6b2329d 100644
--- a/agents/lib/mutation.mjs
+++ b/agents/lib/mutation.mjs
@@ -53,7 +53,7 @@ const EXAM = {
 export function parseSourceImports(testText, file) {
   const testDir = dirname(file);
   const found = [];
-  const regex = /import\s*\{([^\\}]*)\}\s*from\s*(?:'([^'\n]+)'|"([^"\n]+)")/g;
+  const regex = /import\s*\{([^}]*)\}\s*from\s*(?:'([^'\n]+)'|"([^"\n]+)")/g;
   for (const match of testText.matchAll(regex)) {
     const clause = match[1];
     const from = match[2] || match[3];

