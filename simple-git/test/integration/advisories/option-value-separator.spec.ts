import { promiseError } from '@kwsites/promise-result';
import { assertGitError, setUpInit } from '@simple-git/test-utils';
import { chmodSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createAdvisoryContext } from './advisory-context';

/**
 * Category: a literal `--` in a `git.cmd` template that `git` reads as the value of an option (for example
 * `commit -m --`) rather than the end of the options, so a value after it is read as an option.
 *
 * - GHSA-m5cx-fc7x-8f59 `commit -m -- ${value}` injects `--no-verify`, skipping the pre-commit hook
 * - GHSA-j7mq-h5qm-74wj the same issue, reported separately
 */
describe('advisories: "--" read as an option value', () => {
   async function setUp() {
      const poc = await createAdvisoryContext();
      await setUpInit({ git: poc.git() });
      const hook = join(poc.root, '.git', 'hooks', 'pre-commit');
      writeFileSync(
         hook,
         `#!/bin/sh\ntouch "${poc.sentinel}"\necho "pre-commit rejected" >&2\nexit 1\n`
      );
      chmodSync(hook, 0o755);
      await poc.context.file(['poc-workdir', 'file.txt'], 'content');
      await poc.git().add('file.txt');

      /** the pre-commit hook creates the sentinel and rejects the commit */
      return { poc, hookRan: () => existsSync(poc.sentinel) };
   }

   it('blocks: commit -m -- with an interpolated --no-verify', async () => {
      const { poc, hookRan } = await setUp();

      const err = await promiseError(poc.git().cmd`commit -m -- ${'--no-verify'}`);

      expect(String(err)).toContain('is the value of an option');
      expect(hookRan()).toBe(false);
      expect(await poc.git().raw('rev-list', '--all')).toBe('');
   });

   it('control: the hook runs and rejects a commit with a plain message', async () => {
      const { poc, hookRan } = await setUp();

      const err = await promiseError(poc.git().cmd`commit -m ${'message'}`);

      assertGitError(err, 'pre-commit rejected');
      expect(hookRan()).toBe(true);
   });

   it('control: --no-verify skips the hook when written by the application', async () => {
      const { poc, hookRan } = await setUp();

      await poc.git().raw('commit', '-m', '--', '--no-verify');

      expect(hookRan()).toBe(false);
      expect(await poc.git().raw('rev-list', '--all')).not.toBe('');
   });
});
