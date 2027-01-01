import { pathspec } from '@simple-git/args-pathspec';
import { promiseError } from '@kwsites/promise-result';
import { assertGitError } from '@simple-git/test-utils';
import { describe, expect, it } from 'vitest';
import { createAdvisoryContext } from './advisory-context';
import { GitPluginError, TaskConfigurationError } from '../../..';

/**
 * Category: `git pull` and `git remote update` run `git fetch` with the arguments after `--` appended
 * without a `--` of their own, so a value after `--` (or a `pathspec()`, which is moved there) is read by
 * `git fetch` as an option.
 *
 * - GHSA-3phq-7cr4-mg4p `pull` with a `pathspec()` value, and `subtree add` / `subtree pull`,
 *   which run `git fetch <repository>` the same way
 * - GHSA-2ffh-5298-fm9p `git.cmd` pull with a value after `--` or a `pathspec()` value
 * - GHSA-85w6-hm3p-mh3g `git.cmd` `remote update` with a value after `--`
 */
describe('advisories: arguments forwarded to git fetch', () => {
   async function setUp() {
      const poc = await createAdvisoryContext();
      const source = await poc.source();
      await poc.git().clone(source, '.');
      return { poc, value: `--upload-pack=${poc.touch}; git-upload-pack` };
   }

   describe('GHSA-3phq-7cr4-mg4p: pull with a pathspec() value', () => {
      it.each([
         [
            'pull(remote, pathspec)',
            (git: any, value: string) => git.pull('origin', pathspec(value)),
         ],
         [
            'pull(remote, branch, [pathspec])',
            (git: any, value: string) => git.pull('origin', 'master', [pathspec(value)]),
         ],
         ['pull([pathspec])', (git: any, value: string) => git.pull([pathspec(value)])],
      ])('blocks: %s', async (_name, run) => {
         const { poc, value } = await setUp();

         const err = await promiseError(run(poc.git(), value));

         assertGitError(err, 'allowUnsafePack', GitPluginError);
         expect(poc.pwned()).toBe(false);
      });

      it('blocks: pull(remote, pathspec) with allowUnsafePack and strict', async () => {
         const { poc, value } = await setUp();

         const err = await promiseError(
            poc
               .git({ strict: true, unsafe: { allowUnsafePack: true } })
               .pull('origin', pathspec(value))
         );

         assertGitError(err, 'passes the arguments after "--" to "git fetch"');
         expect(poc.pwned()).toBe(false);
      });

      it('allows: pull(remote, pathspec) with a branch name', async () => {
         const { poc } = await setUp();

         expect(await promiseError(poc.git().pull('origin', pathspec('master')))).toBeUndefined();
      });
   });

   describe('GHSA-2ffh-5298-fm9p: git.cmd pull after "--" or with pathspec()', () => {
      it.each([
         ['pull origin -- value', (git: any, value: string) => git.cmd`pull origin -- ${value}`],
         [
            'pull origin pathspec(value)',
            (git: any, value: string) => git.cmd`pull origin ${pathspec(value)}`,
         ],
      ])('blocks: %s', async (_name, run) => {
         const { poc, value } = await setUp();

         const err = await promiseError(run(poc.git(), value));

         expect(String(err)).toContain('would be read as an option');
         expect(poc.pwned()).toBe(false);
      });
   });

   describe('GHSA-85w6-hm3p-mh3g: git.cmd remote update after "--"', () => {
      it('blocks: remote update -- value', async () => {
         const { poc, value } = await setUp();

         const err = await promiseError(poc.git().cmd`remote update -- ${value}`);

         expect(String(err)).toContain('would be read as an option');
         expect(poc.pwned()).toBe(false);
      });
   });

   describe('GHSA-3phq-7cr4-mg4p: subtree add / pull run git fetch with the repository argument', () => {
      it.each([
         [
            'cmd subtree add --prefix -- value master',
            (git: any, value: string) => git.cmd`subtree add --prefix=vendor -- ${value} master`,
         ],
         [
            'cmd subtree add --prefix pathspec(value) pathspec(master)',
            (git: any, value: string) =>
               git.cmd`subtree add --prefix=vendor ${pathspec(value)} ${pathspec('master')}`,
         ],
         [
            'cmd subtree pull --prefix pathspec(value) pathspec(master)',
            (git: any, value: string) =>
               git.cmd`subtree pull --prefix=vendor ${pathspec(value)} ${pathspec('master')}`,
         ],
      ])('blocks: %s', async (_name, run) => {
         const { poc, value } = await setUp();

         const err = await promiseError(run(poc.git(), value));

         assertGitError(err, /would be read as an option.+"git fetch"/, TaskConfigurationError);
         expect(poc.pwned()).toBe(false);
      });

      it('blocks: raw subtree add with --upload-pack after "--"', async () => {
         const { poc, value } = await setUp();

         const err = await promiseError(
            poc.git().raw(['subtree', 'add', '--prefix=vendor', '--', value, 'master'])
         );

         assertGitError(err, 'allowUnsafePack');
         expect(poc.pwned()).toBe(false);
      });

      it('control: executes when allowUnsafePack is enabled', async () => {
         const { poc, value } = await setUp();

         await promiseError(
            poc
               .git({ unsafe: { allowUnsafePack: true } })
               .raw(['subtree', 'add', '--prefix=vendor', '--', value, 'master'])
         );

         expect(poc.pwned()).toBe(true);
      });
   });

   describe('trusted raw arguments', () => {
      it('blocks: raw pull with --upload-pack after "--"', async () => {
         const { poc, value } = await setUp();

         const err = await promiseError(poc.git().raw('pull', 'origin', '--', value));

         assertGitError(err, 'allowUnsafePack');
         expect(poc.pwned()).toBe(false);
      });

      it('control: executes when allowUnsafePack is enabled', async () => {
         const { poc, value } = await setUp();

         await promiseError(
            poc.git({ unsafe: { allowUnsafePack: true } }).raw('pull', 'origin', '--', value)
         );

         expect(poc.pwned()).toBe(true);
      });
   });
});
