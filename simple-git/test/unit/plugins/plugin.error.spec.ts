import { promiseError } from '@kwsites/promise-result';
import { describe, expect, it, vi } from 'vitest';

import { GitError } from '../../..';
import {
   assertGitError,
   closeWithError,
   closeWithSuccess,
   newSimpleGit,
   theChildProcess,
   wait,
} from '../__fixtures__';

describe('errorDetectionPlugin', () => {
   it('can throw with custom content', async () => {
      const errors = vi.fn().mockReturnValue(Buffer.from('foo'));
      const git = newSimpleGit({ errors }).init();
      await closeWithError('err');

      assertGitError(await promiseError(git), 'foo');
   });

   it('can throw error when otherwise deemed ok', async () => {
      const errors = vi.fn().mockReturnValue(new Error('FAIL'));
      const git = newSimpleGit({ errors }).init();
      await closeWithSuccess('OK');

      expect(errors).toHaveBeenCalledWith(undefined, {
         exitCode: 0,
         stdErr: [],
         stdOut: [expect.any(Buffer)],
      });
      assertGitError(await promiseError(git), 'FAIL');
   });

   it('throws when the process is terminated without an exit code', async () => {
      const git = newSimpleGit().raw('foo');
      await wait();

      const proc = theChildProcess();
      proc.$emit('exit', null);
      proc.$emit('close', null);

      assertGitError(await promiseError(git), '');
   });

   it('can ignore errors that would otherwise throw', async () => {
      const errors = vi.fn();

      const git = newSimpleGit({ errors }).raw('foo');
      await closeWithError('OUT', 100);

      expect(errors).toHaveBeenCalledWith(expect.any(GitError), {
         exitCode: 100,
         stdOut: [],
         stdErr: [expect.any(Buffer)],
      });
      expect(await promiseError(git)).toBeUndefined();
   });
});
