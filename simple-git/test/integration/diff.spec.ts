import {
   createTestContext,
   like,
   newSimpleGit,
   type SimpleGitTestContext,
   setUpFilesAdded,
   setUpInit,
} from '@simple-git/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

describe('diff', () => {
   const nameWithTrailingSpaces = 'name-with-trailing-spaces  ';
   const fileContent = Array(10).fill('Some content on this line\n').join('');
   const nextContent = Array(5)
      .fill('Some content on this line\nDifferent on this line\n')
      .join('');

   let context: SimpleGitTestContext;

   beforeEach(async () => {
      context = await createTestContext();
      await setUpInit(context);
      await setUpFilesAdded(context, [nameWithTrailingSpaces], '.', fileContent);
      await context.file(nameWithTrailingSpaces, nextContent);
   });

   it('keeps patch content out of the summary and maps changes to each side', async () => {
      const git = newSimpleGit(context.root);
      await context.file('a.txt', '--counter\nkeep\nold\n');
      await git.add('.').commit('before');
      await context.file('a.txt', '++counter\nkeep\n99 files changed, 999 insertions(+)\n');
      await context.file('b.txt', 'widget | 5 +++++\n');
      await git.add('.');

      const result = await git.diffSummary(['--cached', '--patch', '-U0']);
      expect(result).toMatchObject({
         changed: 2,
         insertions: 3,
         deletions: 2,
         files: [
            { file: 'a.txt', lines: { added: [1, 3], removed: [1, 3] } },
            { file: 'b.txt', lines: { added: [1], removed: [] } },
         ],
      });
   });

   it('maps additions and deletions around a binary patch with --numstat', async () => {
      const git = newSimpleGit(context.root);
      await context.file('a.txt', 'removed');
      await git.add('.').commit('before');
      await git.rm('a.txt');
      await context.file('b.bin', 'binary\0data');
      await context.file('c.txt', 'added');
      await git.add('.');
      const diff = await git.diffSummary(['--cached', '--numstat', '-p']);
      expect(diff.files).toMatchObject([
         { file: 'a.txt', lines: { added: [], removed: [1] } },
         { file: 'b.bin', binary: true },
         { file: 'c.txt', lines: { added: [1], removed: [] } },
      ]);
      expect(diff.files[1]).not.toHaveProperty('lines');
   });

   it('does not assign lines when the stat omits files', async () => {
      const git = newSimpleGit(context.root);
      await context.file('a.txt', 'first');
      await git.add('.');
      const diff = await git.diffSummary(['--cached', '--patch', '--stat-count=1']);
      expect(diff.files).toHaveLength(1);
      expect(diff.files[0]).not.toHaveProperty('lines');
   });

   it('detects moved files with --namestatus', async () => {
      // save current repo state, move a file, commit that move, get the commit hash of the previous commit
      const log = await newSimpleGit(context.root)
         .add('.')
         .commit('change content')
         .mv(nameWithTrailingSpaces, 'next.file')
         .add('.')
         .commit('renaming')
         .log();

      const diffC = await newSimpleGit(context.root).diffSummary([
         log.all[1].hash,
         '--name-status',
      ]);

      expect(diffC.files).toEqual([
         like({
            file: 'next.file',
            from: nameWithTrailingSpaces,
         }),
      ]);
   });

   it('detects diff with --numstat', async () => {
      const diff = await newSimpleGit(context.root).diffSummary(['--numstat']);

      expect(diff).toEqual(
         like({
            changed: 1,
            deletions: 1,
            insertions: 10,
            files: [
               {
                  file: nameWithTrailingSpaces,
                  changes: 11,
                  insertions: 10,
                  deletions: 1,
                  binary: false,
               },
            ],
         })
      );
   });

   describe('renaming files', () => {
      let context: SimpleGitTestContext;

      beforeEach(async () => {
         context = await createTestContext();
         await setUpInit(context);
      });

      it('detects renamed text files', async () => {
         const git = newSimpleGit(context.root);
         const original = 'uploads/original.txt';
         const renamed = 'uploads/renamed.txt';

         await context.file(['uploads', 'original.txt'], 'text content');
         await git.add(original).commit('add text file');
         const beforeRename = await git.revparse('HEAD');

         await git.mv(original, renamed).commit('rename text file');
         const diff = await git.diffSummary([beforeRename, 'HEAD']);

         expect(diff.files).toEqual([
            {
               file: 'uploads/{original.txt => renamed.txt}',
               changes: 0,
               insertions: 0,
               deletions: 0,
               binary: false,
            },
         ]);
      });

      it('detects renamed binary files', async () => {
         const git = newSimpleGit(context.root);
         const original = 'uploads/image.png';
         const renamed = 'uploads/image-test.png';

         await context.file(['uploads', 'image.png'], '\0binary image content');
         await git.add(original).commit('add binary file');
         const beforeRename = await git.revparse('HEAD');

         await git.mv(original, renamed).commit('rename binary file');
         const diff = await git.diffSummary([beforeRename, 'HEAD']);

         expect(diff.files).toEqual([
            {
               file: 'uploads/{image.png => image-test.png}',
               before: 0,
               after: 0,
               binary: true,
            },
         ]);
      });
   });
});
