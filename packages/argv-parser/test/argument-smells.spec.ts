import { pathspec } from '@simple-git/args-pathspec';
import { describe, expect, it } from 'vitest';

import { GitTemplateError, parseArgv, templateArgv } from '..';

function argv(strings: TemplateStringsArray, ...values: unknown[]) {
   return templateArgv(strings, values);
}

const categories = (...args: unknown[]) =>
   parseArgv(...args).vulnerabilities.map(({ category }) => category);

describe('argument smells', () => {
   it.each([
      [['status']],
      [['-C', 'dir', 'status']],
      [['log', '-n5', '-U3', '-M50%']],
      [['commit', '-m', '-qc']],
      [['checkout', 'main', '--', 'file']],
   ])('has none: %j', (args) => {
      expect(parseArgv(...args).smells).toEqual([]);
   });

   it.each([
      [['clone', '-qc', 'a=b', 'url'], 'clustered-short-option', ['-qc']],
      [['grep', '-Ovim', '-in', 'x'], 'clustered-short-option', ['-Ovim', '-in']],
      [['checkout', '--', '-file', 'file', '-x'], 'option-after-double-dash', ['-file', '-x']],
      [['add', '--', 'a', '--', 'b'], 'repeated-double-dash', ['--']],
   ])('%j has %s', (args, type, tokens) => {
      expect(parseArgv(...args).smells).toEqual([{ type, tokens }]);
   });

   it('reports each type once', () => {
      expect(parseArgv('add', '-fv', '--', '-a', '--', '-b').smells).toEqual([
         { type: 'clustered-short-option', tokens: ['-fv'] },
         { type: 'option-after-double-dash', tokens: ['-a', '-b'] },
         { type: 'repeated-double-dash', tokens: ['--'] },
      ]);
   });
});

describe('a "--" that may be the value of the option before it', () => {
   it.each([
      [
         ['fetch', '-o', '--', '--upload-pack=cmd'],
         ['allowAmbiguousDoubleDash', 'allowUnsafePack'],
      ],
      [['fetch', '--prune', '-o', '--', '--depth=1'], ['allowAmbiguousDoubleDash']],
      [['log', '--oneline', '--', '-file'], ['allowAmbiguousDoubleDash']],
      [['fetch', '-o', pathspec('origin'), '--', '-v'], ['allowAmbiguousDoubleDash']],
   ])('blocks arguments starting with "-": %j', (args, expected) => {
      expect(categories(...args)).toEqual(expected);
   });

   it.each([
      [['fetch', '-o', '--', 'origin']],
      [['rebase', '-i', '--', '-file']],
      [['commit', '--message=msg', '--', '-file']],
      [['commit', '-m', 'msg', '--', '-file']],
      [['checkout', 'main', '--', '-file']],
      [['checkout', '--', '-file']],
   ])('permits: %j', (args) => {
      expect(categories(...args)).toEqual([]);
   });

   it('names the option and the arguments', () => {
      expect(parseArgv('fetch', '-o', '--', '-v').vulnerabilities[0].message).toContain(
         '"-v" after "-o --"'
      );
   });

   it('analyses the arguments as options', () => {
      expect(parseArgv('fetch', '-o', '--', '--upload-pack=cmd').flags).toContainEqual({
         name: '--upload-pack',
         value: 'cmd',
      });
   });
});

describe('templateArgv clone clusters ending in -c', () => {
   it('requires the configuration key to be written literally', () => {
      expect(() => argv`clone -qc ${'core.sshCommand=cmd'} url`).toThrow(GitTemplateError);
      expect(() => argv`clone -qc ${'core.sshCommand=cmd'} url`).toThrow(
         'configuration keys must be written literally'
      );
   });

   it('permits a literal key', () => {
      expect(argv`clone -qc core.autocrlf=${'false'} url`).toEqual([
         'clone',
         '-qc',
         'core.autocrlf=false',
         'url',
      ]);
   });
});
