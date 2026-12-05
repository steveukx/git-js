import { existsSync, readFileSync } from 'node:fs';
import { promiseError } from '@kwsites/promise-result';
import {
   assertGitError,
   createTestContext,
   newSimpleGit,
   type SimpleGitTestContext,
   setUpFilesAdded,
   setUpInit,
} from '@simple-git/test-utils';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

/**
 * Options that write their output to a path named in the command (`--output`, `format-patch -o`) are
 * only blocked once the recommended checks are enabled with `unsafe.recommended` (or implied by `strict`).
 */
describe('output path options', () => {
   let context: SimpleGitTestContext;
   let emitWarning: MockInstance<typeof process.emitWarning>;

   beforeEach(async () => {
      emitWarning = vi.spyOn(process, 'emitWarning').mockImplementation(() => {});
      context = await createTestContext();
      await setUpInit(context);
      await setUpFilesAdded(context, ['file.txt']);
      await context.file('file.txt', 'two\n');
   });
   afterEach(() => emitWarning.mockRestore());

   it('allows: diff --output by default', async () => {
      const output = context.path('changes.patch');

      await newSimpleGit(context.root).diff([`--output=${output}`]);

      expect(readFileSync(output, 'utf8')).toContain('+two');
   });

   it.each([[{ strict: true }], [{ unsafe: { recommended: true } }]])(
      'blocks: diff --output with %j',
      async (options) => {
         const output = context.path('changes.patch');

         assertGitError(
            await promiseError(newSimpleGit(context.root, options).diff([`--output=${output}`])),
            'allowUnsafeOutputPath'
         );

         expect(existsSync(output)).toBe(false);
      }
   );

   it('blocks: format-patch -o with strict', async () => {
      const output = context.path('outgoing');

      assertGitError(
         await promiseError(
            newSimpleGit(context.root, { strict: true }).raw('format-patch', '-o', output, '-1')
         ),
         'allowUnsafeOutputPath'
      );

      expect(existsSync(output)).toBe(false);
   });

   it('allows: diff --output with strict and allowUnsafeOutputPath', async () => {
      const output = context.path('changes.patch');

      await newSimpleGit(context.root, {
         strict: true,
         unsafe: { allowUnsafeOutputPath: true },
      }).diff([`--output=${output}`]);

      expect(readFileSync(output, 'utf8')).toContain('+two');
   });

   it('allows: diff without an output path with strict', async () => {
      expect(await newSimpleGit(context.root, { strict: true }).diff()).toContain('+two');
   });
});
