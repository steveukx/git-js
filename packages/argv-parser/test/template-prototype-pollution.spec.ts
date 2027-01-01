import { afterEach, describe, expect, it } from 'vitest';

import { GitTemplateError, parseTemplate } from '..';

function parse(strings: TemplateStringsArray, ...values: unknown[]) {
   return parseTemplate(strings, values);
}

describe('templates with a polluted Object.prototype.value', () => {
   const prototype = Object.prototype as { value?: unknown };

   afterEach(() => {
      delete prototype.value;
   });

   describe.each([['main'], [''], [['a']], [undefined]])('%j', (polluted) => {
      it.each([
         ['literal text', () => parse`fetch origin`, ['fetch', 'origin']],
         ['a value after "--"', () => parse`add -- ${'-a'}`, ['add', '--', '-a']],
         ['a value joined to text', () => parse`log --grep=${'a'}`, ['log', '--grep=a']],
      ])('does not change %s', (_name, build, argv) => {
         prototype.value = polluted;
         const actual = build();
         delete prototype.value;

         expect(actual).toEqual({ argv, smells: [] });
      });

      it('still rejects a value read as an option', () => {
         let error: unknown;
         prototype.value = polluted;
         try {
            parse`fetch ${'--upload-pack=cmd'}`;
         } catch (err) {
            error = err;
         }
         delete prototype.value;

         expect(error).toBeInstanceOf(GitTemplateError);
         expect(String(error)).toContain('would be read as an option');
      });
   });
});
