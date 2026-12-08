import { promiseError } from '@kwsites/promise-result';
import { pathspec } from '@simple-git/args-pathspec';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { grepQueryBuilder, TaskConfigurationError } from '../..';
import { NULL } from '../../src/lib/utils';
import {
   assertExecutedCommands,
   assertGitError,
   closeWithSuccess,
   newSimpleGit,
} from './__fixtures__';

describe('grep', () => {
   describe('grepQueryBuilder', () => {
      it('-e NODE -e Unexpected', () => {
         expect(Array.from(grepQueryBuilder('NODE', 'Unexpected'))).toEqual([
            '-e',
            'NODE',
            '-e',
            'Unexpected',
         ]);
      });

      it('-e #define --and ( -e MAX_PATH -e PATH_MAX )', () => {
         const query = grepQueryBuilder('#define').and('MAX_PATH', 'PATH_MAX');

         expect(Array.from(query)).toEqual([
            '-e',
            '#define',
            '--and',
            '(',
            '-e',
            'MAX_PATH',
            '-e',
            'PATH_MAX',
            ')',
         ]);
      });

      it('places trees after all search terms', () => {
         const query = grepQueryBuilder('a').tree('main', 'v1.0').and('b');

         expect(Array.from(query)).toEqual([
            '-e',
            'a',
            '--and',
            '(',
            '-e',
            'b',
            ')',
            'main',
            'v1.0',
         ]);
      });
   });

   describe('trees', () => {
      it('runs trees after the search terms and before any pathspec', async () => {
         const queue = newSimpleGit().grep(grepQueryBuilder('a').tree('origin/main'), [
            pathspec('*.ts'),
         ]);
         await closeWithSuccess(`origin/main:src/a.ts${NULL}2${NULL}a content`);

         assertExecutedCommands(
            'grep',
            '--null',
            '-n',
            '--full-name',
            '-e',
            'a',
            'origin/main',
            '--',
            '*.ts'
         );
         expect(await queue).toEqual({
            paths: new Set(['src/a.ts']),
            results: {
               'src/a.ts': [
                  { line: 2, path: 'src/a.ts', preview: 'a content', tree: 'origin/main' },
               ],
            },
         });
      });

      it('groups the same path found in multiple trees', async () => {
         const queue = newSimpleGit().grep(grepQueryBuilder('a').tree('main', 'main:src'));
         await closeWithSuccess(
            [`main:src/a.ts${NULL}1${NULL}a`, `main:src:a.ts${NULL}1${NULL}a`].join('\n')
         );

         expect(await queue).toEqual({
            paths: new Set(['src/a.ts', 'a.ts']),
            results: {
               'src/a.ts': [{ line: 1, path: 'src/a.ts', preview: 'a', tree: 'main' }],
               'a.ts': [{ line: 1, path: 'a.ts', preview: 'a', tree: 'main:src' }],
            },
         });
      });

      it.each([
         '',
         '--output=foo',
         '-Otouch pwned',
         '-iOtouch pwned',
         '--open-files-in-pager=touch pwned',
      ])('rejects invalid tree "%s"', async (tree) => {
         const result = await promiseError(newSimpleGit().grep(grepQueryBuilder('a').tree(tree)));
         assertGitError(result, `git.grep: invalid tree "${tree}"`, TaskConfigurationError);
      });
   });

   describe('usage', () => {
      const callback = vi.fn();

      afterEach(() => callback.mockReset());

      it('prevents using -h as an option', async () => {
         const result = await promiseError(newSimpleGit().grep('hello', ['-h']));
         assertGitError(result, 'git.grep: use of "-h" is not supported', TaskConfigurationError);
      });

      it('single term with callback', async () => {
         const queue = newSimpleGit().grep('foo', callback);
         await closeWithSuccess(`file.txt${NULL}2`);

         assertExecutedCommands('grep', '--null', '-n', '--full-name', '-e', 'foo');
         expect(callback).toHaveBeenCalledWith(null, await queue);
      });

      it('single term with options object and callback', async () => {
         const queue = newSimpleGit().grep('foo', { '--foo': 'bar' }, callback);
         await closeWithSuccess(`file.txt${NULL}2`);

         assertExecutedCommands('grep', '--null', '-n', '--full-name', '--foo=bar', '-e', 'foo');
         expect(callback).toHaveBeenCalledWith(null, await queue);
      });

      it('single term with options array and callback', async () => {
         const queue = newSimpleGit().grep('foo', ['boo'], callback);
         await closeWithSuccess(`file.txt${NULL}2`);

         assertExecutedCommands('grep', '--null', '-n', '--full-name', 'boo', '-e', 'foo');
         expect(callback).toHaveBeenCalledWith(null, await queue);
      });

      it('awaits single term with options array', async () => {
         const queue = newSimpleGit().grep('foo', ['--bar']);
         await closeWithSuccess(`file.txt${NULL}2`);

         assertExecutedCommands('grep', '--null', '-n', '--full-name', '--bar', '-e', 'foo');
         expect(await queue).toHaveProperty('paths', new Set(['file.txt']));
      });

      it('awaits single term with options object', async () => {
         const queue = newSimpleGit().grep('foo', { '-c': null });
         await closeWithSuccess(`file.txt${NULL}2`);

         assertExecutedCommands('grep', '--null', '-n', '--full-name', '-c', '-e', 'foo');
         expect(await queue).toHaveProperty('paths', new Set(['file.txt']));
      });

      it('awaits single search term', async () => {
         const queue = newSimpleGit().grep('foo');
         await closeWithSuccess(`
path/to/file.txt${NULL}2${NULL}some foo content
another/file.txt${NULL}4${NULL}food content
      `);

         assertExecutedCommands('grep', '--null', '-n', '--full-name', '-e', 'foo');
         expect(await queue).toEqual({
            paths: new Set(['path/to/file.txt', 'another/file.txt']),
            results: {
               'path/to/file.txt': [
                  { line: 2, path: 'path/to/file.txt', preview: 'some foo content' },
               ],
               'another/file.txt': [{ line: 4, path: 'another/file.txt', preview: 'food content' }],
            },
         });
      });

      it('awaits multiple search terms', async () => {
         const queue = newSimpleGit().grep(grepQueryBuilder('a', 'b'));
         await closeWithSuccess(`file.txt${NULL}2${NULL}some foo content`);

         assertExecutedCommands('grep', '--null', '-n', '--full-name', '-e', 'a', '-e', 'b');
         expect(await queue).toHaveProperty('paths', new Set(['file.txt']));
      });

      it('awaits multiple search terms with options object', async () => {
         const queue = newSimpleGit().grep(grepQueryBuilder('a', 'b'), { '--c': null });
         await closeWithSuccess(`file.txt${NULL}2${NULL}some foo content`);

         assertExecutedCommands('grep', '--null', '-n', '--full-name', '--c', '-e', 'a', '-e', 'b');
         expect(await queue).toHaveProperty('paths', new Set(['file.txt']));
      });

      it('awaits multiple search terms with options array', async () => {
         const queue = newSimpleGit().grep(grepQueryBuilder('a', 'b'), ['--c']);
         await closeWithSuccess(`file.txt${NULL}2${NULL}some foo content`);

         assertExecutedCommands('grep', '--null', '-n', '--full-name', '--c', '-e', 'a', '-e', 'b');
         expect(await queue).toHaveProperty('paths', new Set(['file.txt']));
      });

      it('appends paths provided as a pathspec in array TaskOptions', async () => {
         const queue = newSimpleGit().grep(grepQueryBuilder('a', 'b'), [
            pathspec('path/to'),
            '--c',
         ]);
         await closeWithSuccess(`file.txt${NULL}2${NULL}some foo content`);

         assertExecutedCommands(
            'grep',
            '--null',
            '-n',
            '--full-name',
            '--c',
            '-e',
            'a',
            '-e',
            'b',
            '--',
            'path/to'
         );
         expect(await queue).toHaveProperty('paths', new Set(['file.txt']));
      });

      it('appends paths provided as a pathspec in object TaskOptions', async () => {
         const queue = newSimpleGit().grep(grepQueryBuilder('a', 'b'), {
            '--c': null,
            'paths': pathspec('path/to'),
         });
         await closeWithSuccess(`file.txt${NULL}2${NULL}some foo content`);

         assertExecutedCommands(
            'grep',
            '--null',
            '-n',
            '--full-name',
            '--c',
            '-e',
            'a',
            '-e',
            'b',
            '--',
            'path/to'
         );
         expect(await queue).toHaveProperty('paths', new Set(['file.txt']));
      });
   });
});
