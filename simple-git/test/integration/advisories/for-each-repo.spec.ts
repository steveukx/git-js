import { promiseError } from '@kwsites/promise-result';
import { setUpInit } from '@simple-git/test-utils';
import { describe, expect, it } from 'vitest';
import { createAdvisoryContext } from './advisory-context';

/**
 * Category: `git for-each-repo` runs the git command line in its arguments in every repository listed in a
 * configuration key, so values in those arguments can add global options such as `-c alias.x=!cmd`.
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

   it('control: executes when the command and its configuration are allowed', async () => {
      const { poc, args } = await setUp();

      await poc
         .git({ unsafe: { allowUnsafeForEachRepo: true }, allowConfig: ['alias.zz'] })
         .forEachRepo('maintenance.repo', args);

      expect(poc.pwned()).toBe(true);
   });
});
