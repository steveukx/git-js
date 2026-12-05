import { describe, expect, it } from 'vitest';

import { parseArgv } from '../';
import {
   aParsedFlag,
   aWriteConfig,
   noVulnerabilities,
   oneVulnerability,
} from './__fixtures__/mocks';

describe('per sub-command -c', () => {
   describe('takes a value', () => {
      it('in the global position', () => {
         expect(parseArgv('-c', 'core.pager=less', 'log').config.write).toEqual([
            aWriteConfig('core.pager', 'inline', 'less'),
         ]);
      });

      it.each([
         ['clone', 'core.autocrlf=true'],
         ['commit', 'HEAD~1'],
         ['switch', 'feature'],
         ['notes', 'HEAD'],
      ])('for %s', (task, value) => {
         expect(parseArgv(task, '-c', value).flags).toContainEqual(aParsedFlag('-c', value));
      });
   });

   describe('is a switch', () => {
      it.each([['grep'], ['log'], ['diff'], ['show'], ['ls-files'], ['archive']])(
         'for %s',
         (task) => {
            expect(parseArgv(task, '-c', 'HEAD').flags).toEqual([aParsedFlag('-c')]);
         }
      );

      it('keeps the following option visible', () => {
         expect(parseArgv('log', '-c', '--stat').flags).toEqual([
            aParsedFlag('-c'),
            aParsedFlag('--stat'),
         ]);
      });

      it('still reports a following key=value as an inline config write', () => {
         expect(parseArgv('log', '-c', 'core.pager=less').config.write).toEqual([
            aWriteConfig('core.pager', 'inline', 'less'),
         ]);
      });
   });

   describe('grep', () => {
      it('allows -c (count)', () => {
         expect(parseArgv('grep', '-c', 'needle').vulnerabilities).toEqual(noVulnerabilities());
      });

      it.each([
         [['-c', '-Oless']],
         [['-cOless']],
         [['-c', '--open-files-in-pager=less']],
         [['-e', '.', '-c', '-Oless']],
      ])('checks the pager option after -c: %j', (args) => {
         expect(parseArgv('grep', ...args, 'needle').vulnerabilities).toEqual(
            oneVulnerability('allowUnsafePager')
         );
      });
   });

   describe('archive', () => {
      it.each([
         [['archive', '--remote=.', '-c', '--exec=cmd', 'HEAD']],
         [['archive', '-c', '--exec=cmd', '--remote=.', 'HEAD']],
      ])('checks --exec after -c: %j', (args) => {
         expect(parseArgv(...args).vulnerabilities).toEqual(oneVulnerability('allowUnsafePack'));
      });
   });
});
