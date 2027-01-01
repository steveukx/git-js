// biome-ignore-all lint/suspicious/noTemplateCurlyInString: descriptions of templates

import { promiseError } from '@kwsites/promise-result';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import {
   assertExecutedCommands,
   assertGitError,
   assertNoExecutedTasks,
   closeWithSuccess,
   newSimpleGit,
} from '../__fixtures__';

describe('argument smells', () => {
   let emitWarning: MockInstance<typeof process.emitWarning>;

   beforeEach(() => {
      emitWarning = vi.spyOn(process, 'emitWarning').mockImplementation(() => {});
   });

   afterEach(() => emitWarning.mockRestore());

   // warnings are emitted once per type in each process, so are checked before any other test
   it('warns once for each type of smell', async () => {
      for (const args of [
         ['commit', '-am', 'message'],
         ['commit', '-qam', 'message'],
         ['checkout', '--', '-file'],
         ['add', '--', 'a', '--', 'b'],
      ]) {
         const task = newSimpleGit().raw(args);
         await closeWithSuccess();
         expect(await promiseError(task)).toBeUndefined();
      }

      expect(emitWarning.mock.calls.map(([message]) => String(message))).toEqual([
         expect.stringContaining('clustered short options (-am)'),
         expect.stringContaining('arguments starting with "-" after "--" (-file)'),
         expect.stringContaining('more than one "--" (--)'),
      ]);
      expect(emitWarning.mock.calls.map(([, options]) => options)).toEqual([
         { code: 'SIMPLE_GIT_ARGUMENT_SMELL' },
         { code: 'SIMPLE_GIT_ARGUMENT_SMELL' },
         { code: 'SIMPLE_GIT_ARGUMENT_SMELL' },
      ]);
   });

   it('warns once for each type of git.cmd template smell', async () => {
      for (const run of [
         () => newSimpleGit().cmd`log ${['main']} -- ${'a'}`,
         () => newSimpleGit().cmd`log ${['dev']}`,
         () => newSimpleGit().cmd`commit --message=${''}`,
         () => newSimpleGit().cmd`add -- ${[]}`,
         () => newSimpleGit().cmd`add -- ${['a', 'b']}`,
      ]) {
         const task = run();
         await closeWithSuccess();
         expect(await promiseError(task)).toBeUndefined();
      }

      expect(emitWarning.mock.calls).toEqual([
         [
            expect.stringContaining('an array before "--" (git.cmd`log ${[…]} -- ${…}`)'),
            { code: 'SIMPLE_GIT_ARGUMENT_SMELL' },
         ],
         [
            expect.stringContaining("an empty value (git.cmd`commit --message=${''}`)"),
            { code: 'SIMPLE_GIT_ARGUMENT_SMELL' },
         ],
      ]);
   });

   describe('clustered short options', () => {
      it.each([
         ['strict', { strict: true }],
         ['strict with recommended', { strict: true, unsafe: { recommended: true } }],
      ])('are blocked in %s mode', async (_name, options) => {
         const err = await promiseError(newSimpleGit(options).raw('commit', '-am', 'message'));

         assertGitError(err, 'allowClusteredOptions');
         assertNoExecutedTasks();
      });

      it('are permitted in strict mode with allowClusteredOptions', async () => {
         const task = newSimpleGit({ strict: true, unsafe: { allowClusteredOptions: true } }).raw(
            'commit',
            '-am',
            'message'
         );
         await closeWithSuccess();

         expect(await promiseError(task)).toBeUndefined();
         assertExecutedCommands('commit', '-am', 'message');
      });

      it('are permitted in recommended mode', async () => {
         const task = newSimpleGit({ unsafe: { recommended: true } }).raw(
            'commit',
            '-am',
            'message'
         );
         await closeWithSuccess();

         expect(await promiseError(task)).toBeUndefined();
      });

      it('allow short options with an attached number in strict mode', async () => {
         const task = newSimpleGit({ strict: true }).raw('log', '-n5', '-U3');
         await closeWithSuccess();

         expect(await promiseError(task)).toBeUndefined();
      });
   });

   describe('a "--" that may be the value of the option before it', () => {
      it.each([[['fetch', '-o', '--', '--depth=1']], [['log', '--oneline', '--', '-file']]])(
         'blocks arguments starting with "-" after it: %j',
         async (args) => {
            const err = await promiseError(newSimpleGit().raw(args));

            assertGitError(err, 'allowAmbiguousDoubleDash');
            assertNoExecutedTasks();
         }
      );

      it('runs with allowAmbiguousDoubleDash', async () => {
         const task = newSimpleGit({ unsafe: { allowAmbiguousDoubleDash: true } }).raw(
            'log',
            '--oneline',
            '--',
            '-file'
         );
         await closeWithSuccess();

         expect(await promiseError(task)).toBeUndefined();
         assertExecutedCommands('log', '--oneline', '--', '-file');
      });

      it('still requires the settings for the arguments read as options', async () => {
         const err = await promiseError(
            newSimpleGit({ unsafe: { allowAmbiguousDoubleDash: true } }).raw(
               'fetch',
               '-o',
               '--',
               '--upload-pack=cmd'
            )
         );

         assertGitError(err, 'allowUnsafePack');
      });
   });
});
