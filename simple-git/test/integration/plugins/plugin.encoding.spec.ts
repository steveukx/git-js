import { writeFile } from 'node:fs/promises';

import {
   createTestContext,
   newSimpleGit,
   type SimpleGitTestContext,
   setUpInit,
} from '@simple-git/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

const ENCODING = 'iso-8859-1';

describe('plugin.encoding', () => {
   let context: SimpleGitTestContext;

   beforeEach(async () => {
      context = await createTestContext();
      await setUpInit(context);
      await writeFile(context.path('file.txt'), Buffer.from('café\n', 'latin1'));
      await writeFile(context.path('message.txt'), Buffer.from('Crème brûlée', 'latin1'));
      await context.git.add('file.txt');
      await context.git.raw(
         '-c',
         'i18n.commitEncoding=ISO-8859-1',
         'commit',
         '-F',
         context.path('message.txt')
      );
   });

   it('reads file content in the configured encoding', async () => {
      const utf8 = newSimpleGit({ baseDir: context.root });
      const latin1 = newSimpleGit({ baseDir: context.root, encoding: ENCODING });

      expect(await utf8.show('HEAD:file.txt')).toBe('caf\ufffd\n');
      expect(await latin1.show('HEAD:file.txt')).toBe('café\n');
      expect(await latin1.showBuffer('HEAD:file.txt')).toEqual(Buffer.from('café\n', 'latin1'));
   });

   it('reads the log when git also writes in the configured encoding', async () => {
      const git = newSimpleGit({
         baseDir: context.root,
         encoding: ENCODING,
         config: ['i18n.logOutputEncoding=ISO-8859-1'],
      });

      const { latest, total } = await git.log({ '--stat': null });

      expect(total).toBe(1);
      expect(latest?.message).toBe('Crème brûlée');
      expect(latest?.diff?.files).toEqual([expect.objectContaining({ file: 'file.txt' })]);
   });

   it('separates log fields when git writes the log as utf-8', async () => {
      const git = newSimpleGit({ baseDir: context.root, encoding: ENCODING });

      const { latest, total } = await git.log();

      expect(total).toBe(1);
      expect(latest?.hash).toMatch(/^[a-f0-9]{40}$/);
      expect(latest?.message).toBe(Buffer.from('Crème brûlée').toString('latin1'));
   });

   it('can select the encoding by command', async () => {
      const git = newSimpleGit({
         baseDir: context.root,
         encoding: (data, [command]) => data.toString(command === 'show' ? 'latin1' : 'utf8'),
      });

      expect(await git.show('HEAD:file.txt')).toBe('café\n');
      expect((await git.log()).latest?.message).toBe('Crème brûlée');
   });
});
