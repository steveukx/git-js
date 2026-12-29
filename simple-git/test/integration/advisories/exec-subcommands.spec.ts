import { pathspec } from '@simple-git/args-pathspec';
import { promiseError } from '@kwsites/promise-result';
import { assertGitError } from '@simple-git/test-utils';
import { describe, expect, it } from 'vitest';
import { createAdvisoryContext } from './advisory-context';
import { GitPluginError } from '../../..';

/**
 * Category: sub-commands that run a command named in their arguments, `git bisect run` and
 * `git submodule foreach` (or `git submodule--helper foreach`, which `git submodule` runs).
 *
 * `git bisect view` (or `visualize`) shows the `git log` of the commits left to test, unless its first argument isn't
 * an option, when it runs the arguments as a git command.
 */
describe('advisories: sub-commands that run a command', () => {
   async function setUp() {
      const poc = await createAdvisoryContext();
      const source = await poc.source();
      const git = poc.git({ unsafe: { allowUnsafeProtocolOverride: true } });

      await git.clone(source, '.');
      await git.raw('-c', 'protocol.file.allow=always', 'submodule', 'add', source, 'sub');
      await git.addConfig('user.name', 'test').addConfig('user.email', 'test@example.com');
      await git.commit('second');
      await git.raw('bisect', 'start', 'HEAD', 'HEAD~1');

      return poc;
   }

   describe.each([
      ['bisect run', (sentinel: string) => ['bisect', 'run', 'touch', sentinel]],
      [
         'bisect pathspec(x) run',
         (sentinel: string) => ['bisect', pathspec('x'), 'run', 'touch', sentinel],
      ],
      ['submodule foreach', (sentinel: string) => ['submodule', 'foreach', `touch ${sentinel}`]],
      [
         'submodule --quiet foreach',
         (sentinel: string) => ['submodule', '--quiet', 'foreach', `touch ${sentinel}`],
      ],
      [
         'submodule--helper foreach',
         (sentinel: string) => ['submodule--helper', 'foreach', `touch ${sentinel}`],
      ],
      [
         'bisect view submodule foreach',
         (sentinel: string) => ['bisect', 'view', 'submodule', 'foreach', `touch ${sentinel} #`],
      ],
      [
         'bisect visualize submodule foreach',
         (sentinel: string) => [
            'bisect',
            'visualize',
            'submodule',
            'foreach',
            `touch ${sentinel} #`,
         ],
      ],
   ])('%s', (_name, args) => {
      it('blocks: default settings', async () => {
         const poc = await setUp();

         const err = await promiseError(poc.git().raw(args(poc.sentinel)));

         expect(poc.pwned()).toBe(false);
         assertGitError(err, 'allowUnsafeExec', GitPluginError);
      });

      it('control: executes when allowUnsafeExec is enabled', async () => {
         const poc = await setUp();

         await promiseError(poc.git({ unsafe: { allowUnsafeExec: true } }).raw(args(poc.sentinel)));

         expect(poc.pwned()).toBe(true);
      });
   });

   it('blocks: git.cmd bisect view submodule foreach', async () => {
      const poc = await setUp();

      const err = await promiseError(
         poc.git().cmd`bisect view submodule foreach ${`touch ${poc.sentinel} #`}`
      );

      expect(poc.pwned()).toBe(false);
      assertGitError(err, 'allowUnsafeExec', GitPluginError);
   });

   it('allows: bisect view with git log options', async () => {
      const poc = await setUp();

      expect(await poc.git().raw('bisect', 'view', '--format=%s')).toContain('second');
   });
});
