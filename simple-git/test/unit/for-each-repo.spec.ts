import { promiseError } from '@kwsites/promise-result';
import { describe, expect, it } from 'vitest';
import {
   assertExecutedCommands,
   assertGitError,
   assertNoExecutedTasks,
   closeWithSuccess,
   newSimpleGit,
} from './__fixtures__';

describe('forEachRepo', () => {
   const allowed = { unsafe: { allowUnsafeForEachRepo: true } };

   it('runs the command in each repository listed in the key', async () => {
      const task = newSimpleGit(allowed).forEachRepo('maintenance.repo', ['maintenance', 'run']);
      await closeWithSuccess('done');

      expect(await task).toBe('done');
      assertExecutedCommands(
         'for-each-repo',
         '--config=maintenance.repo',
         '--',
         'maintenance',
         'run'
      );
   });

   it.each([
      ['forEachRepo', () => newSimpleGit().forEachRepo('maintenance.repo', ['status'])],
      ['raw', () => newSimpleGit().raw('for-each-repo', '--config=maintenance.repo', 'status')],
      ['cmd', () => newSimpleGit().cmd`for-each-repo --config=maintenance.repo status`],
   ])('needs allowUnsafeForEachRepo: %s', async (_name, task) => {
      assertGitError(await promiseError(task()), 'allowUnsafeForEachRepo');
      assertNoExecutedTasks();
   });

   it('checks the command it runs as a direct command', async () => {
      const err = await promiseError(
         newSimpleGit(allowed).forEachRepo('maintenance.repo', [
            '-c',
            'core.sshCommand=ssh -i key',
            'fetch',
         ])
      );

      assertGitError(err, 'allowUnsafeSshCommand');
      assertNoExecutedTasks();
   });

   it('checks the configuration written by the command it runs in strict mode', async () => {
      const err = await promiseError(
         newSimpleGit({ ...allowed, strict: true }).forEachRepo('maintenance.repo', [
            '-c',
            'http.proxy=http://proxy',
            'fetch',
         ])
      );

      assertGitError(err, 'allowConfig');
   });

   it.each([
      ['no key', () => newSimpleGit(allowed).forEachRepo('', ['status'])],
      ['no command', () => newSimpleGit(allowed).forEachRepo('maintenance.repo', [])],
      [
         'a command that is not an array',
         () => newSimpleGit(allowed).forEachRepo('maintenance.repo', 'status' as any),
      ],
   ])('rejects %s', async (_name, task) => {
      expect(await promiseError(task())).toBeDefined();
      assertNoExecutedTasks();
   });
});
