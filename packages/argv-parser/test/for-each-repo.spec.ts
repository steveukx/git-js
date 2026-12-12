import { describe, expect, it } from 'vitest';

import { GitTemplateError, parseArgv, templateArgv } from '..';
import { aWriteConfig } from './__fixtures__/mocks';

function argv(strings: TemplateStringsArray, ...values: unknown[]) {
   return templateArgv(strings, values);
}

const categories = (...args: string[]) =>
   parseArgv(...args).vulnerabilities.map(({ category }) => category);

describe('for-each-repo', () => {
   it.each([
      [['for-each-repo', '--config=maintenance.repo', 'maintenance', 'run']],
      [['for-each-repo', '--config', 'maintenance.repo', '--', 'status']],
      [['for-each-repo', '--config=maintenance.repo']],
   ])('needs allowUnsafeForEachRepo: %j', (args) => {
      expect(categories(...args)).toEqual(['allowUnsafeForEachRepo']);
   });

   it.each([
      [
         ['for-each-repo', '--config=k', '--', '-c', 'core.sshCommand=cmd', 'fetch'],
         ['allowUnsafeForEachRepo', 'allowUnsafeSshCommand'],
      ],
      [
         ['for-each-repo', '--config', 'k', 'fetch', '--upload-pack=cmd'],
         ['allowUnsafeForEachRepo', 'allowUnsafePack'],
      ],
      [
         ['for-each-repo', '--config=k', 'rebase', '--exec=cmd'],
         ['allowUnsafeForEachRepo', 'allowUnsafeExec'],
      ],
      [
         ['for-each-repo', '--config=k', '--', 'for-each-repo', '--config=j', 'bisect', 'run', 'x'],
         ['allowUnsafeForEachRepo', 'allowUnsafeForEachRepo', 'allowUnsafeExec'],
      ],
   ])('analyses the command it runs: %j', (args, expected) => {
      expect(categories(...args)).toEqual(expected);
   });

   it('reports the configuration written by the command it runs', () => {
      expect(
         parseArgv('for-each-repo', '--config=k', '--', '-c', 'user.name=me', 'status').config.write
      ).toEqual([aWriteConfig('user.name', 'inline', 'me')]);
   });

   it('reports the smells of the command it runs', () => {
      expect(parseArgv('for-each-repo', '--config=k', '--', 'commit', '-am', 'x').smells).toEqual([
         { type: 'clustered-short-option', tokens: ['-am'] },
      ]);
   });

   describe('templateArgv', () => {
      it('permits a literal command', () => {
         expect(argv`for-each-repo --config=maintenance.repo maintenance run`).toEqual([
            'for-each-repo',
            '--config=maintenance.repo',
            'maintenance',
            'run',
         ]);
      });

      it.each([
         ['as the configuration key', () => argv`for-each-repo --config=${'k'} status`],
         ['after --', () => argv`for-each-repo --config=k -- ${['-c', 'alias.x=!cmd', 'x']}`],
         ['as the sub-command', () => argv`for-each-repo --config=k ${'status'}`],
         ['as an argument', () => argv`for-each-repo --config=k log ${'main'}`],
         ['joined to text', () => argv`for-each-repo --config=k log origin/${'main'}`],
      ])('rejects values: %s', (_name, fn) => {
         expect(fn).toThrow(GitTemplateError);
         expect(fn).toThrow('git for-each-repo');
      });
   });
});
