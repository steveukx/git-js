import { describe, expect, it, vi } from 'vitest';

import { assertExecutedCommands, closeWithSuccess, newSimpleGit } from './__fixtures__';

const EMPTY_SHA = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

describe('emptyTreeCommit', () => {
   it('gets the empty tree commit async', async () => {
      const task = newSimpleGit().emptyTreeCommit();
      await closeWithSuccess(`${EMPTY_SHA}\n`);

      expect(await task).toBe(EMPTY_SHA);
      assertExecutedCommands('hash-object', '-t', 'tree', '/dev/null');
   });

   it('gets the empty tree commit callback', async () => {
      const callback = vi.fn();
      const task = newSimpleGit().emptyTreeCommit(callback);
      await closeWithSuccess(`${EMPTY_SHA}\n`);

      expect(callback).toHaveBeenCalledWith(null, await task);
      assertExecutedCommands('hash-object', '-t', 'tree', '/dev/null');
   });
});
