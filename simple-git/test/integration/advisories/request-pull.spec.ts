import { pathspec } from '@simple-git/args-pathspec';
import { promiseError } from '@kwsites/promise-result';
import { assertGitError } from '@simple-git/test-utils';
import { describe, expect, it } from 'vitest';
import { GitPluginError, TaskConfigurationError } from '../../..';
import { createAdvisoryContext } from './advisory-context';

/**
 * Category: `git request-pull <start> <url> [<end>]` runs `git ls-remote <url>` without a `--`, so a url that
 * starts with `-` is read by `git ls-remote` as an option, even when it was written after `--`.
 */
describe('advisories: request-pull arguments forwarded to git ls-remote', () => {
   async function setUp() {
      const poc = await createAdvisoryContext();
      await poc.git().clone(await poc.source(), '.');
      return poc;
   }

   describe.each(['--upload-pack', '--exec'])('%s', (option) => {
      const url = (touch: string) => `${option}=${touch}; git-upload-pack`;

      describe.each([
         ['after "--"', (value: string) => ['request-pull', '--', 'HEAD', value]],
         ['after "HEAD --"', (value: string) => ['request-pull', 'HEAD', '--', value]],
      ])('%s', (_name, args) => {
         it('blocks: default settings', async () => {
            const poc = await setUp();

            const err = await promiseError(poc.git().raw(args(url(poc.touch))));

            assertGitError(err, 'allowUnsafePack', GitPluginError);
            expect(poc.pwned()).toBe(false);
         });

         it('allows: executes when allowUnsafePack is enabled', async () => {
            const poc = await setUp();

            await promiseError(
               poc.git({ unsafe: { allowUnsafePack: true } }).raw(args(url(poc.touch)))
            );

            expect(poc.pwned()).toBe(true);
         });
      });

      it.each([
         ['default settings', {}, 'allowUnsafePack'],
         [
            'with allowUnsafePack',
            { allowUnsafePack: true },
            'passes the arguments after "--" to "git ls-remote"',
         ],
      ])('blocks: in a pathspec(), %s', async (_name, unsafe, message) => {
         const poc = await setUp();

         const err = await promiseError(
            poc.git({ unsafe }).raw('request-pull', pathspec('HEAD', url(poc.touch)))
         );

         assertGitError(err, message, GitPluginError);
         expect(poc.pwned()).toBe(false);
      });

      it.each([
         ['after "--"', (git: any, value: string) => git.cmd`request-pull -- HEAD ${value}`],
         [
            'array after "--"',
            (git: any, value: string) => git.cmd`request-pull -- ${['HEAD', value]}`,
         ],
         [
            'in a pathspec()',
            (git: any, value: string) => git.cmd`request-pull ${pathspec('HEAD', value)}`,
         ],
      ])('blocks: git.cmd %s', async (_name, run) => {
         const poc = await setUp();

         const err = await promiseError(run(poc.git(), url(poc.touch)));

         assertGitError(
            err,
            '"git request-pull" passes the arguments after "--" to "git ls-remote"',
            TaskConfigurationError
         );
         expect(poc.pwned()).toBe(false);
      });
   });

   it.each([
      ['git.raw', (git: any, url: string) => git.raw('request-pull', '--', 'HEAD', url)],
      ['git.cmd', (git: any, url: string) => git.cmd`request-pull -- HEAD ${url}`],
   ])('allows: %s with the path of a repository', async (_name, run) => {
      const poc = await setUp();

      const result = await run(poc.git(), poc.context.path('source'));

      expect(result).toContain('are available in the Git repository at');
   });
});
