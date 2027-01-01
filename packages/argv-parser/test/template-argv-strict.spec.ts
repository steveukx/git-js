import { pathspec } from '@simple-git/args-pathspec';
import { describe, expect, it } from 'vitest';

import { GitTemplateError, templateArgv } from '..';

function strict(strings: TemplateStringsArray, ...values: unknown[]) {
   return templateArgv(strings, values, { strict: true });
}

function lenient(strings: TemplateStringsArray, ...values: unknown[]) {
   return templateArgv(strings, values);
}

describe('templateArgv strict', () => {
   describe('arrays', () => {
      it('are accepted after a literal "--"', () => {
         expect(strict`add -- ${['a', '-b']}`).toEqual(['add', '--', 'a', '-b']);
      });

      it.each([
         ['before "--"', (t: typeof strict) => t`log ${['main', 'dev']} -- ${['a']}`],
         ['without "--"', (t: typeof strict) => t`log ${['main']}`],
         ['after a "--" taken as an option value', (t: typeof strict) => t`commit -m -- ${['a']}`],
         ['before the sub-command', (t: typeof strict) => t`-C ${['dir']} status`],
      ])('are rejected %s', (_name, build) => {
         expect(() => build(strict)).toThrow(GitTemplateError);
         expect(() => build(strict)).toThrow(
            'arrays can only be interpolated after a literal "--"'
         );
         expect(() => build(lenient)).not.toThrow('arrays can only be interpolated');
      });
   });

   describe('empty values', () => {
      it.each([
         ['an empty string', (t: typeof strict) => t`commit -m ${''}`],
         ['an empty string joined to text', (t: typeof strict) => t`commit --message=${''}`],
         ['an empty string between text', (t: typeof strict) => t`log origin/${''}`],
         ['an empty array', (t: typeof strict) => t`add -- ${[]}`],
         ['an array containing an empty string', (t: typeof strict) => t`add -- ${['a', '']}`],
      ])('rejects %s', (_name, build) => {
         expect(() => build(strict)).toThrow("empty values can't be interpolated in strict mode");
         expect(() => build(lenient)).not.toThrow();
      });

      it('accepts an empty pathspec(), which adds no argument', () => {
         const paths = pathspec();
         expect(strict`add ${paths}`).toEqual(['add', paths]);
      });

      it('accepts zero', () => {
         expect(strict`log -n ${0}`).toEqual(['log', '-n', '0']);
      });
   });
});
