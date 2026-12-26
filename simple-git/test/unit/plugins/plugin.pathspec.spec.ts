import { promiseError } from '@kwsites/promise-result';
import { pathspec } from '@simple-git/args-pathspec';
import { beforeEach, describe, it } from 'vitest';

import type { SimpleGit } from '../../../src/typings';
import {
   assertExecutedCommands,
   assertGitError,
   closeWithSuccess,
   newSimpleGit,
} from '../__fixtures__';

describe('suffixPathsPlugin', () => {
   let git: SimpleGit;

   beforeEach(() => (git = newSimpleGit()));

   it('moves pathspec to end', async () => {
      git.raw(['a', pathspec('b'), 'c']);
      await closeWithSuccess();

      assertExecutedCommands('a', 'c', '--', 'b');
   });

   it('moves multiple pathspecs to end', async () => {
      git.raw(['a', pathspec('b'), 'c', pathspec('d'), 'e']);
      await closeWithSuccess();

      assertExecutedCommands('a', 'c', 'e', '--', 'b', 'd');
   });

   it('ignores processing after a pathspec split', async () => {
      git.raw('a', pathspec('b'), '--', 'c', pathspec('d'), 'e');
      await closeWithSuccess();

      assertExecutedCommands('a', '--', 'b', 'c', 'd', 'e');
   });

   it('flattens pathspecs after an explicit splitter', async () => {
      git.raw('a', '--', 'b', pathspec('c', 'd'), 'e');
      await closeWithSuccess();

      assertExecutedCommands('a', '--', 'b', 'c', 'd', 'e');
   });

   it('accepts multiple paths in one pathspec argument', async () => {
      git.raw('a', pathspec('b', 'c'), 'd');
      await closeWithSuccess();

      assertExecutedCommands('a', 'd', '--', 'b', 'c');
   });

   it('accepted as value of an option', async () => {
      git.pull({
         foo: null,
         blah1: pathspec('a', 'b'),
         blah2: pathspec('c', 'd'),
         bar: null,
      });

      await closeWithSuccess();
      assertExecutedCommands('pull', 'foo', 'bar', '--', 'a', 'b', 'c', 'd');
   });

   it('keep splitter without path specs', async () => {
      git.raw(['a', '--']);
      await closeWithSuccess();

      assertExecutedCommands('a', '--');
   });

   it.each<[string, unknown[]]>([
      ['a sub-command', ['pull', pathspec('-x')]],
      ['a global option with a value', ['-c', 'user.name=me', 'pull', pathspec('-x')]],
      ['a pathspec before the sub-command', [pathspec('-x'), 'pull']],
   ])('names the command in the error for option-like pathspecs: %s', async (_name, args) => {
      assertGitError(
         await promiseError(git.raw(args as string[])),
         `can't be used with "git pull"`
      );
   });

   it.each<[string, unknown[]]>([
      ['fetch', ['pull', 'origin', pathspec('-x')]],
      ['fetch', ['subtree', 'pull', '--prefix=vendor', pathspec('-x', 'main')]],
      ['push', ['subtree', 'push', '--prefix=vendor', pathspec('-x', 'main')]],
   ])('names git %s in the error when it receives the paths: %j', async (command, args) => {
      assertGitError(
         await promiseError(git.raw(args as string[])),
         `passes the arguments after "--" to "git ${command}"`
      );
   });

   it('converts arguments that are not strings', async () => {
      git.raw(['log', '-n', 5, pathspec(1 as any), '--', 2] as any[]);
      await closeWithSuccess();

      assertExecutedCommands('log', '-n', '5', '--', '1', '2');
   });

   // removing them could change what the command does: `reset --hard ${undefined}` fails, `reset --hard` doesn't
   describe.each([[undefined], [null]])('keeps %s as text', (value) => {
      const text = String(value);

      it.each<[string, unknown[], string[]]>([
         ['as an argument', ['reset', '--hard', value], ['reset', '--hard', text]],
         ['before a pathspec', ['add', value, pathspec('a')], ['add', text, '--', 'a']],
         ['after the --', ['add', '--', value, 'a'], ['add', '--', text, 'a']],
         ['in a pathspec', ['add', pathspec(value as unknown as string)], ['add', '--', text]],
      ])('%s', async (_name, args, expected) => {
         git.raw(args as string[]);
         await closeWithSuccess();

         assertExecutedCommands(...expected);
      });
   });

   it.each<[string, unknown[]]>([
      ['after the sub-command', ['pull', 5, pathspec('-x')]],
      ['in a pathspec', ['pull', pathspec(5 as any, '-x')]],
   ])('rejects option-like pathspecs with a number %s', async (_name, args) => {
      assertGitError(
         await promiseError(git.raw(args as string[])),
         'pathspec values starting with "-"'
      );
   });
});
