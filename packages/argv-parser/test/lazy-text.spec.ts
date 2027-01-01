import { describe, expect, it, vi } from 'vitest';

import { lazyText, parseTemplate } from '..';

describe('lazyText', () => {
   it.each([['text'], ['']])('creates %j once, when it is first read', (text) => {
      const create = vi.fn(() => text);
      const lazy = lazyText(create);
      expect(create).not.toHaveBeenCalled();

      expect(`${lazy}`).toBe(text);
      expect(String(lazy)).toBe(text);
      expect(create).toHaveBeenCalledTimes(1);
   });
});

describe('the template of a smell', () => {
   /** A template with a spy on `map`, which is only used to describe it */
   function template(...text: string[]) {
      const map = vi.fn(Array.prototype.map);
      const strings = Object.freeze(Object.assign(text, { raw: [...text], map }));
      return { map, strings: strings as unknown as TemplateStringsArray };
   }

   it('is described once, when it is first read', () => {
      const { map, strings } = template('log ', ' --grep=', '');
      const [array, empty] = parseTemplate(strings, [['a'], '']).smells;

      expect([array.type, empty.type]).toEqual(['array-before-double-dash', 'empty-value']);
      expect(map).not.toHaveBeenCalled();

      // biome-ignore lint/suspicious/noTemplateCurlyInString: description of a template
      const description = "log ${[…]} --grep=${''}";
      expect([array.template, empty.template, array.template]).toEqual(Array(3).fill(description));
      expect(map).toHaveBeenCalledTimes(1);
   });
});
