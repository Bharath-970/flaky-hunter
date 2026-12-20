import { describe, it, expect } from 'vitest';
import { parseSourceImports, checkStillCatchesBugs } from '../mutation.mjs';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('mutation', () => {
  it('parseSourceImports parses named imports and aliases', () => {
    const originalTest = `
      import { foo, bar as baz, qux } from '../src/utils.mjs';
      import local from './local.mjs';
    `;
    const imports = parseSourceImports(originalTest, 'tests/utils.test.mjs');
    expect(imports).toEqual([
      {
        modulePath: 'src/utils.mjs',
        names: ['foo', 'bar', 'qux']
      }
    ]);
  });

  it('checkStillCatchesBugs runs real checks against fixture repo', async () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'flaky-hunter-fixture-'));
    try {
      mkdirSync(join(repoRoot, 'src'), { recursive: true });
      mkdirSync(join(repoRoot, 'tests'), { recursive: true });

      // src/queue.mjs
      writeFileSync(
        join(repoRoot, 'src', 'queue.mjs'),
        `export async function inOrder(xs) { return xs.map((x) => x * 2); }\n`,
        'utf8'
      );

      // node_modules symlink
      symlinkSync(join(process.cwd(), 'node_modules'), join(repoRoot, 'node_modules'));

      const originalTest = `
        import { test, expect } from 'vitest';
        import { inOrder } from '../src/queue.mjs';
        test('inOrder doubles', async () => {
          expect(await inOrder([3,1,2])).toEqual([6,2,4]);
        });
      `;

      // 1. Same test accepted
      const resAccepted = await checkStillCatchesBugs({
        repoRoot,
        file: 'tests/queue.test.mjs',
        originalTest,
        fixedTest: originalTest,
        calmSeedsWanted: 1,
        runTimeoutMs: 60000
      });
      expect(resAccepted.ok).toBe(true);
      // Breakages this test cannot notice must not be required. A crashing mutant would show up here.
      expect(resAccepted.required.sort()).toEqual(['inOrder:drop', 'inOrder:reverse', 'inOrder:throw']);

      // 2. Test that sorts result before comparing with [2,4,6] is rejected with inOrder:reverse in missed
      const sortedTest = `
        import { test, expect } from 'vitest';
        import { inOrder } from '../src/queue.mjs';
        test('inOrder sorted', async () => {
          const res = await inOrder([3,1,2]);
          expect(res.sort((a,b)=>a-b)).toEqual([2,4,6]);
        });
      `;
      const resSorted = await checkStillCatchesBugs({
        repoRoot,
        file: 'tests/queue.test.mjs',
        originalTest,
        fixedTest: sortedTest,
        calmSeedsWanted: 1,
        runTimeoutMs: 60000
      });
      expect(resSorted.ok).toBe(false);
      expect(resSorted.missed).toContain('inOrder:reverse');

      // 3. Test that compares two literal arrays without calling inOrder
      const literalTest = `
        import { test, expect } from 'vitest';
        import { inOrder } from '../src/queue.mjs';
        test('literal', async () => {
          expect([6,2,4]).toEqual([6,2,4]);
        });
      `;
      const resLiteral = await checkStillCatchesBugs({
        repoRoot,
        file: 'tests/queue.test.mjs',
        originalTest,
        fixedTest: literalTest,
        calmSeedsWanted: 1,
        runTimeoutMs: 60000
      });
      expect(resLiteral.ok).toBe(false);
      expect(resLiteral.reason).toMatch(/fix no longer catches/);

      // 4. An original test with no source import cannot be checked
      const noImportOriginal = `
        import { test, expect } from 'vitest';
        test('no import', () => {
          expect(1).toBe(1);
        });
      `;
      const resNoImport = await checkStillCatchesBugs({
        repoRoot,
        file: 'tests/queue.test.mjs',
        originalTest: noImportOriginal,
        fixedTest: originalTest,
        calmSeedsWanted: 1,
        runTimeoutMs: 60000
      });
      expect(resNoImport.ok).toBe(false);
      expect(resNoImport.reason).toMatch(/test imports no source module/);

    } finally {
      try {
        rmSync(repoRoot, { recursive: true, force: true });
      } catch (e) {}
    }
  }, 180000);
});
