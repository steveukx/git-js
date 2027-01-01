// biome-ignore-all lint/suspicious/noTemplateCurlyInString: descriptions of templates

import { pathspec } from '@simple-git/args-pathspec';
import { describe, expect, it } from 'vitest';

import { GitTemplateError, parseTemplate, refName, templateArgv } from '..';

function parse(strings: TemplateStringsArray, ...values: unknown[]) {
   return parseTemplate(strings, values);
}

function argv(strings: TemplateStringsArray, ...values: unknown[]) {
   return templateArgv(strings, values);
}

describe('template smells', () => {
   it.each([
      ['no values', () => parse`status`],
      ['string values', () => parse`log ${'main'} -- ${'a'}`],
      ['an array after a literal "--"', () => parse`add -- ${['a', '-b']}`],
      ['an empty pathspec(), which adds no argument', () => parse`add ${pathspec()}`],
      ['zero', () => parse`log -n ${0}`],
   ])('are not reported for %s', (_name, build) => {
      expect(build().smells).toEqual([]);
   });

   it.each([
      ['before "--"', () => parse`log ${['main', 'dev']} -- ${['a']}`, 'log ${[…]} -- ${[…]}'],
      ['without "--"', () => parse`log ${['main']}`, 'log ${[…]}'],
      [
         'after a "--" taken as an option value',
         () => parse`commit -m -- ${['a']}`,
         'commit -m -- ${[…]}',
      ],
   ])('reports an array %s', (_name, build, template) => {
      expect(build().smells).toEqual([{ type: 'array-before-double-dash', template }]);
   });

   it.each([
      ['an empty string', () => parse`commit -m ${''}`, "commit -m ${''}"],
      ['one joined to text', () => parse`commit --message=${''}`, "commit --message=${''}"],
      ['one between text', () => parse`log origin/${''} -- ${'a'}`, "log origin/${''} -- ${…}"],
      ['an empty array', () => parse`add -- ${[]}`, 'add -- ${[]}'],
      ['an array containing one', () => parse`add -- ${['a', '']}`, 'add -- ${[…]}'],
      ['the first of two arrays', () => parse`add -- ${[]} ${['a']}`, 'add -- ${[]} ${[…]}'],
      ['the second of two arrays', () => parse`add -- ${['a']} ${[]}`, 'add -- ${[…]} ${[]}'],
      [
         'in the second of two arrays',
         () => parse`add -- ${['a']} ${['b', '']}`,
         'add -- ${[…]} ${[…]}',
      ],
   ])('reports an empty value: %s', (_name, build, template) => {
      expect(build().smells).toEqual([{ type: 'empty-value', template }]);
   });

   it('reports each type once', () => {
      expect(
         parse`log ${['a']} ${[]} ${['b']} --grep=${''}`.smells.map(({ type }) => type)
      ).toEqual(['array-before-double-dash', 'empty-value']);
   });

   it('describes the template on one line, without the values', () => {
      const [{ template }] = parse`log
         --author=${'secret'} ${refName('main')}
         ${['secret']}`.smells;

      expect(template).toBe('log --author=${…} ${…} ${[…]}');
   });

   it('does not change the arguments', () => {
      expect(parse`log ${['main', 'dev']} --grep=${''}`.argv).toEqual([
         'log',
         'main',
         'dev',
         '--grep=',
      ]);
      expect(argv`log ${['main', 'dev']} --grep=${''}`).toEqual(['log', 'main', 'dev', '--grep=']);
   });

   it('still rejects values read as an option', () => {
      expect(() => parse`log ${['--output=x']}`).toThrow(GitTemplateError);
   });
});
