import { pathspec } from '@simple-git/args-pathspec';
import { describe, expect, it } from 'vitest';

import { forwardsPathsAsOptions, parseArgv, suffixPaths } from '..';

describe('suffixPaths', () => {
   it.each([
      [['status'], ['status']],
      [
         ['add', '--', 'a'],
         ['add', '--', 'a'],
      ],
      [
         ['add', pathspec('a')],
         ['add', '--', 'a'],
      ],
      [
         ['add', pathspec('a', 'b'), '-v'],
         ['add', '-v', '--', 'a', 'b'],
      ],
      [
         ['add', pathspec('a'), '--', 'b', pathspec('c')],
         ['add', '--', 'a', 'b', 'c'],
      ],
      [
         ['fetch', '-o', pathspec('x'), '--', '-v'],
         ['fetch', '-o', '--', 'x', '-v'],
      ],
      [
         ['checkout', '--'],
         ['checkout', '--'],
      ],
      [
         ['log', '-n', 5, pathspec(1 as unknown as string), '--', 2],
         ['log', '-n', '5', '--', '1', '2'],
      ],
   ])('%j becomes %j', (input, expected) => {
      expect(suffixPaths(input)).toEqual(expected);
   });
});

describe('pathspec position', () => {
   it('analyses the options that follow a pathspec() in the position git receives them', () => {
      // git receives `pull origin -- x`, the `--` before the pathspec isn't the user's
      expect(parseArgv('pull', pathspec('x'), 'origin').paths).toEqual(['x']);
      expect(parseArgv('commit', pathspec('x'), '--amend').flags).toEqual([{ name: '--amend' }]);
   });

   it('finds the sub-command positional before any pathspec() is moved', () => {
      expect(forwardsPathsAsOptions('remote', pathspec('-x'), 'update')).toBe(true);
      expect(forwardsPathsAsOptions('remote', pathspec('update'))).toBe(false);
      expect(forwardsPathsAsOptions('remote', '--', 'update')).toBe(false);
      expect(forwardsPathsAsOptions('pull', 5, pathspec('-x'))).toBe(true);
   });
});
