import { describe, expect, it } from 'vitest';

import { parseArgv } from '../';
import { noVulnerabilities, oneVulnerability } from './__fixtures__/mocks';

describe('command-running options', () => {
   describe('send-email', () => {
      it.each([
         [['--to-cmd=./get-maintainers']],
         [['--to-cmd', './get-maintainers']],
         [['--cc-cmd=./get-maintainers']],
         [['--header-cmd=./headers']],
         [['--sendmail-cmd=/usr/sbin/sendmail']],
         [['--to-cm=./get-maintainers']],
         [['--hea=./headers']],
         [['--sendm=/usr/sbin/sendmail']],
         [['-to-cmd=./get-maintainers']],
      ])('requires allowUnsafeExec for %j', (args) => {
         expect(parseArgv('send-email', ...args, 'HEAD^').vulnerabilities).toEqual(
            oneVulnerability('allowUnsafeExec')
         );
      });

      it.each([
         [['--to=dev@example.com']],
         [['--cc=dev@example.com']],
         [['--to-cover']],
         [['--cc-cover']],
         [['--dry-run']],
      ])('permits %j', (args) => {
         expect(parseArgv('send-email', ...args, 'HEAD^').vulnerabilities).toEqual(
            noVulnerabilities()
         );
      });
   });

   describe('difftool', () => {
      it.each([
         [['-x', 'diff -u']],
         [['-xdiff']],
         [['-yx', 'diff -u']],
         [['-dyx', 'diff -u']],
         [['-gx', 'diff -u']],
         [['-yxdiff']],
         [['--extcmd=diff -u']],
         [['--extcmd', 'diff -u']],
      ])('requires allowUnsafeExec for %j', (args) => {
         expect(parseArgv('difftool', ...args, 'HEAD').vulnerabilities).toEqual(
            oneVulnerability('allowUnsafeExec')
         );
      });

      it.each([
         [['-y', '-t', 'meld']],
         [['--tool=meld']],
         [['--dir-diff']],
         // passed on to `git diff`, which rejects it, rather than read as `--extcmd`
         [['--ex=diff -u']],
         // `x` is part of the tool name
         [['-tlinux']],
         // clusters starting with a `git diff` option are passed on to `git diff` as a whole
         [['-px']],
         [['-Rx']],
         [['-wyx']],
         [['-Sfix']],
      ])('permits %j', (args) => {
         expect(parseArgv('difftool', ...args, 'HEAD').vulnerabilities).toEqual(
            noVulnerabilities()
         );
      });
   });

   describe('configuration', () => {
      it('gc.recentObjectsHook requires allowUnsafeExec', () => {
         expect(parseArgv('-c', 'gc.recentObjectsHook=./keep', 'gc').vulnerabilities).toEqual(
            oneVulnerability('allowUnsafeExec')
         );
      });

      it.each([['gpg.ssh.defaultKeyCommand'], ['gpg.defaultKeyCommand']])(
         '%s requires allowUnsafeGpgProgram',
         (key) => {
            expect(parseArgv('-c', `${key}=./key`, 'commit', '-S').vulnerabilities).toEqual(
               oneVulnerability('allowUnsafeGpgProgram')
            );
         }
      );

      it('reports other keys ending in "hook" at the recommended level', () => {
         expect(parseArgv('-c', 'foo.someHook=./run', 'status').vulnerabilities).toEqual(
            oneVulnerability('allowUnsafeCommandBinaries', 'recommended')
         );
      });
   });
});
