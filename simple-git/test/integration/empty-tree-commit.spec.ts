import {
   createTestContext,
   newSimpleGit,
   type SimpleGitTestContext,
   setUpFilesAdded,
   setUpInit,
} from '@simple-git/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

const EMPTY_SHA = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const EMPTY_SHA_256 = '6ef19b41225c5369f1c104d45d8d85efa9b057b53b14b4b9b939dd74decc5321';

describe('empty-tree-commit', () => {
   let context: SimpleGitTestContext;

   beforeEach(async () => (context = await createTestContext()));
   beforeEach(async () => {
      await setUpInit(context);
      await setUpFilesAdded(context, ['aaa.txt', 'bbb.txt']);
   });

   it('gets the empty tree commit', async () => {
      const commit = await newSimpleGit(context.root).emptyTreeCommit();

      expect([EMPTY_SHA, EMPTY_SHA_256]).toContain(commit);
   });

   it('diffs the first commit against the empty tree as insertions only', async () => {
      const git = newSimpleGit(context.root);
      const emptyTree = await git.emptyTreeCommit();
      const firstCommit = await git.firstCommit();

      const result = await git.diffSummary([emptyTree, firstCommit]);

      expect(result.changed).toBe(2);
      expect(result.files).toHaveLength(2);
      expect(result.insertions).toBeGreaterThan(0);
      expect(result.deletions).toBe(0);
      result.files.forEach((file) => {
         if (file.binary) {
            throw new Error('Test assumes no binary files in first commit');
         }

         expect(file).toEqual(
            expect.objectContaining({
               changes: file.insertions,
               deletions: 0,
            })
         );
      });
   });
});
