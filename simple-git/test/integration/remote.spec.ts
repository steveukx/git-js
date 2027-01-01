import {
   createTestContext,
   newSimpleGit,
   type SimpleGitTestContext,
   setUpInit,
} from '@simple-git/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

describe('remote', () => {
   let context: SimpleGitTestContext;
   const REMOTE_URL_ROOT = 'https://github.com/steveukx';
   const REMOTE_URL = `${REMOTE_URL_ROOT}/git-js.git`;

   beforeEach(async () => (context = await createTestContext()));
   beforeEach(async () => {
      await setUpInit(context);
   });

   it('adds and removes named remotes', async () => {
      const git = newSimpleGit(context.root).addRemote('remote-name', REMOTE_URL);

      expect(await git.getRemotes(true)).toEqual([
         { name: 'remote-name', refs: { fetch: REMOTE_URL, push: REMOTE_URL } },
      ]);

      await git.removeRemote('remote-name');
      expect(await git.getRemotes(true)).toEqual([]);
   });

   it('reads the url of a remote with spaces in its path', async () => {
      const url = '/path/to my/some repo.git';
      const git = newSimpleGit(context.root).addRemote('origin', url);

      expect(await git.getRemotes(true)).toEqual([
         { name: 'origin', refs: { fetch: url, push: url } },
      ]);
   });

   it('allows setting the remote url', async () => {
      const git = newSimpleGit(context.root);

      const repoName = 'origin';
      const initialRemoteRepo = `${REMOTE_URL_ROOT}/initial.git`;
      const updatedRemoteRepo = `${REMOTE_URL_ROOT}/updated.git`;

      await git.addRemote(repoName, initialRemoteRepo);
      expect(await git.getRemotes(true)).toEqual([
         { name: repoName, refs: { fetch: initialRemoteRepo, push: initialRemoteRepo } },
      ]);

      await git.remote(['set-url', repoName, updatedRemoteRepo]);
      expect(await git.getRemotes(true)).toEqual([
         { name: repoName, refs: { fetch: updatedRemoteRepo, push: updatedRemoteRepo } },
      ]);
   });
});
