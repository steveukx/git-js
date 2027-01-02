import { promiseError } from '@kwsites/promise-result';
import { describe, expect, it, vi } from 'vitest';

import { GitPluginError, GitResponseError } from '../../..';
import {
   assertGitError,
   closeWithError,
   closeWithSuccess,
   newSimpleGit,
   writeToStdErr,
} from '../__fixtures__';

const CAFE_LATIN1 = Buffer.from('café', 'latin1');

describe('encodingPlugin', () => {
   it('reads output as utf-8 by default', async () => {
      const task = newSimpleGit().raw('foo');
      await closeWithSuccess(Buffer.from('café ł', 'utf8'));

      expect(await task).toBe('café ł');
   });

   it.each([
      ['utf-8', [0x63, 0xc3, 0xa9], 'cé'],
      ['iso-8859-1', [0x63, 0xe9], 'cé'],
      ['ISO-8859-2', [0xb3, 0xf3, 0x64, 0xbc], 'łódź'],
      ['iso-8859-15', [0xa4], '€'],
      ['shift_jis', [0x93, 0xfa, 0x96, 0x7b], '日本'],
   ])('reads output as %s', async (encoding, bytes, expected) => {
      const task = newSimpleGit({ encoding }).raw('foo');
      await closeWithSuccess(Buffer.from(bytes));

      expect(await task).toBe(expected);
   });

   it.each(['', undefined])('retains a byte order mark when encoding is %j', async (encoding) => {
      const task = newSimpleGit({ encoding }).raw('foo');
      await closeWithSuccess('\ufefffoo');

      expect(await task).toBe('\ufefffoo');
   });

   it('retains a byte order mark in a configured encoding', async () => {
      const task = newSimpleGit({ encoding: 'utf-8' }).raw('foo');
      await closeWithSuccess('\ufefffoo');

      expect(await task).toBe('\ufefffoo');
   });

   it('rejects unknown encodings when creating the instance', () => {
      let error: unknown;
      try {
         newSimpleGit({ encoding: 'not-an-encoding' });
      } catch (e) {
         error = e;
      }

      assertGitError(error, 'Unsupported encoding: "not-an-encoding"', GitPluginError);
   });

   it('leaves buffer responses unchanged', async () => {
      const encoding = vi.fn();
      const task = newSimpleGit({ encoding }).showBuffer('HEAD:file');
      await closeWithSuccess(CAFE_LATIN1);

      expect(await task).toEqual(CAFE_LATIN1);
      expect(encoding).not.toHaveBeenCalled();
   });

   describe('custom function', () => {
      it('receives non-empty output and the commands', async () => {
         const encoding = vi.fn((data: Buffer) => data.toString('latin1'));
         const task = newSimpleGit({ encoding }).raw('foo', 'bar');
         await closeWithSuccess(CAFE_LATIN1);

         expect(await task).toBe('café');
         expect(encoding.mock.calls).toEqual([[CAFE_LATIN1, ['foo', 'bar']]]);
      });

      it('rejects the task when the function throws', async () => {
         const encoding = () => {
            throw new Error('cannot decode');
         };
         const task = promiseError(newSimpleGit({ encoding }).raw('foo'));
         await closeWithSuccess('abc');

         assertGitError(await task, 'cannot decode');
      });
   });

   describe('errors', () => {
      it('decodes error messages', async () => {
         const task = promiseError(newSimpleGit({ encoding: 'iso-8859-1' }).raw('foo'));
         await writeToStdErr(CAFE_LATIN1);
         await closeWithError('');

         assertGitError(await task, 'café');
      });

      it('decodes the response for a failed pull', async () => {
         const task = promiseError(newSimpleGit({ encoding: 'iso-8859-1' }).pull());
         await writeToStdErr(
            Buffer.from(
               `From git.example.com:foo/bar
   4b4e2d1..3a4b5c6  café -> origin/café
fatal: Not possible to fast-forward, aborting.
`,
               'latin1'
            )
         );
         await closeWithError('', 128);

         const error = await task;
         expect(error).toBeInstanceOf(GitResponseError);
         expect(error).toHaveProperty('git.branch.local', 'café');
      });

      it('decodes the response for a failed branch deletion', async () => {
         const task = promiseError(
            newSimpleGit({ encoding: 'iso-8859-1' }).deleteLocalBranch('café')
         );
         await writeToStdErr(
            Buffer.from(`warning: foo\nerror: branch 'café' not found.`, 'latin1')
         );
         await closeWithError('', 1);

         const error = await task;
         expect(error).toBeInstanceOf(GitResponseError);
         expect(error).toHaveProperty('git.branch', 'café');
      });
   });
});
