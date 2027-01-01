import { promiseError } from '@kwsites/promise-result';
import { assertGitError } from '@simple-git/test-utils';
import { describe, expect, it } from 'vitest';
import { GitPluginError, pathspec, refName, TaskConfigurationError } from '../../..';
import { createAdvisoryContext } from './advisory-context';

/**
 * Category: `git remote rename <old> <new>` stores the new name, and with more than one remote `git fetch --all`
 * and `git remote update` later run `git fetch <new>` without a `--`, so a name that starts with `-` is read by
 * `git fetch` as an option.
 */
describe('advisories: remote rename arguments forwarded to git fetch', () => {
   async function setUp() {
      const poc = await createAdvisoryContext();
      const source = await poc.source();
      await poc.git().clone(source, '.');
      await poc.git().addRemote('up', source);
      return { poc, name: `--upload-pack=touch$IFS${poc.sentinel};git-upload-pack` };
   }

   describe('after "--"', () => {
      it('blocks: default settings', async () => {
         const { poc, name } = await setUp();

         const err = await promiseError(poc.git().raw('remote', 'rename', '--', 'up', name));
         await promiseError(poc.git().raw('fetch', '--all'));

         assertGitError(err, 'allowUnsafePack', GitPluginError);
         expect(poc.pwned()).toBe(false);
      });

      it.each([
         ['fetch', '--all'],
         ['remote', 'update'],
      ])('allows: executes in %s %s when allowUnsafePack is enabled', async (...fetchAll) => {
         const { poc, name } = await setUp();

         await poc
            .git({ unsafe: { allowUnsafePack: true } })
            .raw('remote', 'rename', '--', 'up', name);
         await promiseError(poc.git().raw(fetchAll));

         expect(poc.pwned()).toBe(true);
      });
   });

   it.each([
      ['after "--"', (git: any, name: string) => git.cmd`remote rename -- up ${name}`],
      [
         'refName() after "--"',
         (git: any, name: string) => git.cmd`remote rename -- up ${refName(name)}`,
      ],
      ['in a pathspec()', (git: any, name: string) => git.cmd`remote rename up ${pathspec(name)}`],
   ])('blocks: git.cmd %s', async (_name, run) => {
      const { poc, name } = await setUp();

      const err = await promiseError(run(poc.git({ strict: true }), name));
      await promiseError(poc.git().raw('fetch', '--all'));

      assertGitError(
         err,
         '"git remote" passes the arguments after "--" to "git fetch"',
         TaskConfigurationError
      );
      expect(poc.pwned()).toBe(false);
   });

   it.each([
      ['git.raw', (git: any) => git.raw('remote', 'rename', '--', 'up', 'next')],
      ['git.cmd', (git: any) => git.cmd`remote rename -- up ${refName('next')}`],
   ])('allows: %s with a remote name', async (_name, run) => {
      const { poc } = await setUp();

      await run(poc.git());

      expect((await poc.git().getRemotes()).map(({ name }) => name)).toEqual(['next', 'origin']);
   });
});
