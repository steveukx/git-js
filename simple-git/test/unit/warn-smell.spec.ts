import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { promiseError } from '@kwsites/promise-result';
import { $logMatching, closeWithSuccess, newSimpleGit } from './__fixtures__';
import { warnSmell } from '../../src/lib/utils/warn-smell';

describe('warnSmell', () => {
   let emitWarning: MockInstance<typeof process.emitWarning>;

   beforeEach(() => {
      emitWarning = vi.spyOn(process, 'emitWarning').mockImplementation(() => {});
   });

   afterEach(() => emitWarning.mockRestore());

   // warnings are emitted once per type in each process, so each type is only used in one test
   it.each([
      ['clustered-short-option'],
      ['option-after-double-dash'],
      ['repeated-double-dash'],
   ] as const)('only describes the first %s', (type) => {
      const first = vi.fn(() => 'first');
      const second = vi.fn(() => 'second');
      warnSmell(type, first);
      warnSmell(type, second);

      expect(first).toHaveBeenCalledTimes(1);
      expect(second).not.toHaveBeenCalled();
      expect(emitWarning).toHaveBeenCalledTimes(1);
      expect(emitWarning).toHaveBeenCalledWith(expect.stringContaining('(first)'), {
         code: 'SIMPLE_GIT_ARGUMENT_SMELL',
      });
   });

   it('only describes the first git.cmd template', async () => {
      const described = [];
      for (let i = 0; i < 2; i++) {
         const map = vi.fn(Array.prototype.map);
         const text = ['log ', ''];
         const strings = Object.freeze(Object.assign(text, { raw: [...text], map }));
         const task = newSimpleGit().cmd(strings as unknown as TemplateStringsArray, ['main']);
         await closeWithSuccess();
         expect(await promiseError(task)).toBeUndefined();
         described.push(map.mock.calls.length);
      }

      expect(described).toEqual([1, 0]);
      expect(emitWarning).toHaveBeenCalledTimes(1);
   });

   it('describes every smell in the debug log', async () => {
      for (const text of ['first', 'second']) {
         const describeSmell = vi.fn(() => text);
         warnSmell('empty-value', describeSmell);

         // the mocked logger is given the arguments before they are converted to text
         const [, , type, found] = (await $logMatching('smells')).pop() ?? [];
         expect(type).toBe('empty-value');
         expect(String(found)).toBe(text);
         expect(describeSmell).toHaveBeenCalledTimes(1);
      }
   });
});
