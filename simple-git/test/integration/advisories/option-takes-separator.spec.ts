import { pathspec } from '@simple-git/args-pathspec';
import { promiseError } from '@kwsites/promise-result';
import { setUpInit } from '@simple-git/test-utils';
import { chmodSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createAdvisoryContext } from './advisory-context';

/**
 * Category: a `git.cmd` template where `git` reads the literal `--` as the value of an option, or reads
 * a sub-command word the template check took for an option value, so a value after the `--` is read as
 * an option.
 *
 * - GHSA-59qm-6qhw-w236 an option after another option (`fetch --prune -o --`), an empty array or a
 *   `pathspec()` between an option and the `--` (`fetch -o ${[]} --`), and `remote update` /
 *   `subtree add` with an option before the sub-command word, the same in `git.raw` arguments, and
 *   `clone -qc ${value}` where the `-c` of the cluster takes a configuration setting from the value
 */
describe('advisories: an option before "--" takes it as its value', () => {
   describe('options forwarded to git fetch', () => {
      async function setUp() {
         const poc = await createAdvisoryContext();
         const source = await poc.source();
         await poc.git().clone(source, '.');
         return { poc, value: `--upload-pack=${poc.touch}; git-upload-pack` };
      }

      it.each([
         ['fetch -o [] --', (git: any, value: string) => git.cmd`fetch -o ${[]} -- ${value}`],
         [
            'fetch --prune -o --',
            (git: any, value: string) => git.cmd`fetch --prune -o -- ${value}`,
         ],
         [
            'fetch -o pathspec(origin) --',
            (git: any, value: string) => git.cmd`fetch -o ${pathspec('origin')} -- ${value}`,
         ],
         [
            'remote --verbose update --',
            (git: any, value: string) => git.cmd`remote --verbose update -- ${value}`,
         ],
         [
            'subtree --squash -P vendor add --',
            (git: any, value: string) => git.cmd`subtree --squash -P vendor add -- ${value} master`,
         ],
      ])('blocks: %s', async (_name, run) => {
         const { poc, value } = await setUp();

         for (const options of [{}, { strict: true }]) {
            const err = await promiseError(run(poc.git(options), value));

            expect(err).toBeDefined();
            expect(poc.pwned()).toBe(false);
         }
      });
   });

   describe('trusted raw arguments', () => {
      async function setUp() {
         const poc = await createAdvisoryContext();
         const source = await poc.source();
         await poc.git().clone(source, '.');
         return { poc, value: `--upload-pack=${poc.touch}; git-upload-pack` };
      }

      it('blocks: raw fetch -o -- value', async () => {
         const { poc, value } = await setUp();

         for (const options of [{}, { strict: true }]) {
            const err = await promiseError(poc.git(options).raw('fetch', '-o', '--', value));

            expect(String(err)).toContain('allowAmbiguousDoubleDash');
            expect(poc.pwned()).toBe(false);
         }
      });

      it('blocks: raw fetch -o -- value with allowAmbiguousDoubleDash', async () => {
         const { poc, value } = await setUp();

         const err = await promiseError(
            poc.git({ unsafe: { allowAmbiguousDoubleDash: true } }).raw('fetch', '-o', '--', value)
         );

         expect(String(err)).toContain('allowUnsafePack');
         expect(poc.pwned()).toBe(false);
      });

      it('allows: raw fetch -o -- value with allowAmbiguousDoubleDash and allowUnsafePack', async () => {
         const { poc, value } = await setUp();

         await promiseError(
            poc
               .git({ unsafe: { allowAmbiguousDoubleDash: true, allowUnsafePack: true } })
               .raw('fetch', '-o', '--', value)
         );

         expect(poc.pwned()).toBe(true);
      });
   });

   describe('git.cmd clone with a clustered -c', () => {
      it.each([
         ['non-strict', {}],
         ['strict', { strict: true }],
      ])(
         'blocks: %s: git.cmd clone -qc with an interpolated configuration setting',
         async (_name, options) => {
            const poc = await createAdvisoryContext();
            const source = await poc.source();

            const err = await promiseError(
               poc.git(options).cmd`clone -qc ${`core.sshCommand=${poc.touch}`} ${source} dest`
            );

            expect(String(err)).toContain('configuration keys must be written literally');
            expect(poc.pwned()).toBe(false);
         }
      );
   });

   describe('options read by the sub-command', () => {
      async function setUp() {
         const poc = await createAdvisoryContext();
         await setUpInit({ git: poc.git() });
         const hook = join(poc.root, '.git', 'hooks', 'pre-commit');
         writeFileSync(hook, `#!/bin/sh\ntouch "${poc.sentinel}"\nexit 1\n`);
         chmodSync(hook, 0o755);
         await poc.context.file(['poc-workdir', 'file.txt'], 'content');
         await poc.git().add('file.txt');

         return { poc, hookRan: () => existsSync(poc.sentinel) };
      }

      it('blocks: commit --amend -m -- with an interpolated --no-verify', async () => {
         const { poc, hookRan } = await setUp();

         const err = await promiseError(poc.git().cmd`commit --amend -m -- ${'--no-verify'}`);

         expect(String(err)).toContain('is the value of an option');
         expect(hookRan()).toBe(false);
      });
   });
});
