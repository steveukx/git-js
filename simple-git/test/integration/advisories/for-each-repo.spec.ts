import { promiseError } from '@kwsites/promise-result';
import { assertGitError, newSimpleGit, setUpInit } from '@simple-git/test-utils';
import { describe, expect, it } from 'vitest';
import { createAdvisoryContext } from './advisory-context';
import { GitPluginError } from '../../..';

/**
 * Category: `git for-each-repo` runs the git command line in its arguments in every repository listed in a
 * configuration key, so values in those arguments can add global options such as `-c alias.x=!cmd`, or name a git
 * command that runs another command, such as `submodule foreach <cmd>`.
 */
describe('advisories: for-each-repo runs a git command line', () => {
   async function setUp() {
      const poc = await createAdvisoryContext();
      await setUpInit({ git: poc.git() });
      await poc.git().addConfig('maintenance.repo', poc.root);
      return { poc, args: ['-c', `alias.zz=!${poc.touch}`, 'zz'] };
   }

   it('blocks: git.cmd with the command line as a value', async () => {
      const { poc, args } = await setUp();

      for (const options of [{}, { strict: true }, { unsafe: { allowUnsafeForEachRepo: true } }]) {
         const err = await promiseError(
            poc.git(options).cmd`for-each-repo --config=maintenance.repo -- ${args}`
         );

         expect(String(err)).toContain('git for-each-repo');
         expect(poc.pwned()).toBe(false);
      }
   });

   it('blocks: forEachRepo without allowUnsafeForEachRepo', async () => {
      const { poc } = await setUp();

      const err = await promiseError(poc.git().forEachRepo('maintenance.repo', ['status']));

      expect(String(err)).toContain('allowUnsafeForEachRepo');
   });

   it('blocks: forEachRepo with allowUnsafeForEachRepo checks the command it runs', async () => {
      const { poc, args } = await setUp();

      const err = await promiseError(
         poc.git({ unsafe: { allowUnsafeForEachRepo: true } }).forEachRepo('maintenance.repo', args)
      );

      expect(String(err)).toContain('alias.zz');
      expect(poc.pwned()).toBe(false);
   });

   it('allows: executes when the command and its configuration are allowed', async () => {
      const { poc, args } = await setUp();

      await poc
         .git({ unsafe: { allowUnsafeForEachRepo: true }, allowConfig: ['alias.zz'] })
         .forEachRepo('maintenance.repo', args);

      expect(poc.pwned()).toBe(true);
   });

   describe('commands that need no configuration', () => {
      /** A clone of a local repository, so `remote.origin.url` is a key that already lists a repository */
      async function setUpClone() {
         const poc = await createAdvisoryContext();
         const source = await poc.source();
         const git = newSimpleGit(source, { unsafe: { allowUnsafeProtocolOverride: true } });

         await git.raw(
            '-c',
            'protocol.file.allow=always',
            'submodule',
            'add',
            await poc.source('module'),
            'sub'
         );
         await git.commit('second');
         await git.raw('bisect', 'start', 'HEAD', 'HEAD~1');
         await poc.git().clone(source, '.');

         return poc;
      }

      describe.each([
         [
            'submodule foreach',
            'allowUnsafeExec',
            (touch: string) => ['submodule', 'foreach', touch],
         ],
         [
            'bisect run',
            'allowUnsafeExec',
            (touch: string) => ['bisect', 'run', ...touch.split(' ')],
         ],
         ['grep -O', 'allowUnsafePager', (touch: string) => ['grep', `-O${touch};`, 'content']],
         [
            'ls-remote --upload-pack',
            'allowUnsafePack',
            (touch: string) => ['ls-remote', `--upload-pack=${touch};`, '.'],
         ],
      ])('%s', (_name, setting, command) => {
         const args = (touch: string) => [
            'for-each-repo',
            '--config=remote.origin.url',
            ...command(touch),
         ];

         it('blocks: default settings', async () => {
            const poc = await setUpClone();

            const err = await promiseError(poc.git().raw(args(poc.touch)));

            assertGitError(err, 'allowUnsafeForEachRepo', GitPluginError);
            expect(poc.pwned()).toBe(false);
         });

         it('blocks: with only allowUnsafeForEachRepo', async () => {
            const poc = await setUpClone();

            const err = await promiseError(
               poc.git({ unsafe: { allowUnsafeForEachRepo: true } }).raw(args(poc.touch))
            );

            assertGitError(err, setting, GitPluginError);
            expect(poc.pwned()).toBe(false);
         });

         it(`allows: executes when allowUnsafeForEachRepo and ${setting} are enabled`, async () => {
            const poc = await setUpClone();

            await promiseError(
               poc
                  .git({ unsafe: { allowUnsafeForEachRepo: true, [setting]: true } })
                  .raw(args(poc.touch))
            );

            expect(poc.pwned()).toBe(true);
         });
      });
   });
});
