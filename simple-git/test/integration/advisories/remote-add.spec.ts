import { promiseError } from '@kwsites/promise-result';
import { assertGitError } from '@simple-git/test-utils';
import { describe, expect, it } from 'vitest';
import { GitPluginError, pathspec, refName, remoteUrl, TaskConfigurationError } from '../../..';
import { createAdvisoryContext } from './advisory-context';

/**
 * Category: `git remote add -f <name> <url>` runs `git fetch <name>` without a `--`, so a name that starts with
 * `-` is read by `git fetch` as an option, even when it was written after `--`. The name is a valid ref name, so
 * is accepted by `refName()`. Without `-f` the name is stored, and `git fetch --all` and `git remote update` later
 * run `git fetch <name>` the same way.
 */
describe('advisories: remote add arguments forwarded to git fetch', () => {
   async function setUp() {
      const poc = await createAdvisoryContext();
      const url = await poc.source();
      await poc.git().init();
      return { poc, url, name: `--upload-pack=touch$IFS${poc.sentinel};git-upload-pack` };
   }

   describe('after "--"', () => {
      const args = (name: string, url: string) => [
         ...['remote', 'add', '-f', '-m', 'master', '--'],
         ...[name, url],
      ];

      it('blocks: default settings', async () => {
         const { poc, name, url } = await setUp();

         const err = await promiseError(poc.git().raw(args(name, url)));

         assertGitError(err, 'allowUnsafePack', GitPluginError);
         expect(poc.pwned()).toBe(false);
      });

      it('allows: executes when allowUnsafePack is enabled', async () => {
         const { poc, name, url } = await setUp();

         await promiseError(poc.git({ unsafe: { allowUnsafePack: true } }).raw(args(name, url)));

         expect(poc.pwned()).toBe(true);
      });
   });

   it.each([
      [
         'after "--"',
         (git: any, name: string, url: string) =>
            git.cmd`remote add -f -m master -- ${name} ${url}`,
      ],
      [
         'refName() and remoteUrl() after "--"',
         (git: any, name: string, url: string) =>
            git.cmd`remote add -f -m master -- ${refName(name)} ${remoteUrl(url)}`,
      ],
      [
         'in a pathspec()',
         (git: any, name: string, url: string) =>
            git.cmd`remote add -f -m master ${pathspec(name, url)}`,
      ],
   ])('blocks: git.cmd %s', async (_name, run) => {
      const { poc, name, url } = await setUp();

      const err = await promiseError(run(poc.git({ strict: true }), name, url));

      assertGitError(
         err,
         '"git remote" passes the arguments after "--" to "git fetch"',
         TaskConfigurationError
      );
      expect(poc.pwned()).toBe(false);
   });

   it.each([
      ['git.raw', (git: any, url: string) => git.raw('remote', 'add', '-f', '--', 'up', url)],
      [
         'git.cmd',
         (git: any, url: string) =>
            git.cmd`remote add -f -m master -- ${refName('up')} ${remoteUrl(url)}`,
      ],
   ])('allows: %s with a remote name', async (_name, run) => {
      const { poc, url } = await setUp();

      await run(poc.git(), url);

      expect(await poc.git().raw('branch', '-r')).toContain('up/master');
   });
});
