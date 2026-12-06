import { pathspec } from '@simple-git/args-pathspec';
import { describe, expect, it } from 'vitest';
import {
   isTemplateStringsArray,
   refName,
   remoteUrl,
   GitTemplateError,
   templateArgv,
} from '../index';

function argv(strings: TemplateStringsArray, ...values: unknown[]) {
   return templateArgv(strings, values);
}

function rejects(fn: () => unknown, message: string) {
   expect(fn).toThrow(GitTemplateError);
   expect(fn).toThrow(message);
}

describe('templateArgv', () => {
   describe('building arguments', () => {
      it('splits literal text on whitespace', () => {
         expect(argv`log   --oneline\n -n 5`).toEqual(['log', '--oneline', '-n', '5']);
      });

      it('keeps each value as exactly one argument', () => {
         const message = 'fix: the thing; rm -rf / && echo "pwned"';
         expect(argv`commit -m ${message}`).toEqual(['commit', '-m', message]);
         expect(argv`commit --message=${message}`).toEqual(['commit', `--message=${message}`]);
      });

      it('joins values to adjacent literal text', () => {
         expect(argv`push ${'origin'} HEAD:refs/heads/${'feature/x'}`).toEqual([
            'push',
            'origin',
            'HEAD:refs/heads/feature/x',
         ]);
         expect(argv`log ${'a'}..${'b'}`).toEqual(['log', 'a..b']);
      });

      it('expands arrays and stringifies numbers', () => {
         expect(argv`add -- ${['a', '-b']}`).toEqual(['add', '--', 'a', '-b']);
         expect(argv`log -n ${5}`).toEqual(['log', '-n', '5']);
      });

      it('passes pathspecs through unchanged', () => {
         const path = pathspec('-file');
         expect(argv`log ${path}`).toEqual(['log', path]);
      });

      it('permits values in global config options when the key is literal', () => {
         expect(argv`-c user.name=${'Some One'} commit`).toEqual([
            '-c',
            'user.name=Some One',
            'commit',
         ]);
      });

      it('recognises global options that take a separate value', () => {
         expect(argv`--git-dir /repo/.git -C /repo status`).toEqual([
            '--git-dir',
            '/repo/.git',
            '-C',
            '/repo',
            'status',
         ]);
      });
   });

   describe('untrusted values', () => {
      it('rejects option injection read from JSON', () => {
         const { branch } = JSON.parse(`{ "branch": "-c core.sshCommand='touch /tmp/pwned'" }`);
         rejects(() => argv`checkout ${branch}`, 'would be read as an option');
      });

      it.each([['--upload-pack=touch /tmp/pwned'], ['-u'], ['-vu']])(
         'rejects %s as a standalone value',
         (value) => {
            rejects(() => argv`clone ${value} /tmp/dir`, 'would be read as an option');
         }
      );

      it('rejects values in an option name', () => {
         rejects(() => argv`log --${'output'}=x`, 'must follow "="');
         rejects(() => argv`log -n${5}`, 'must follow "="');
      });

      it('permits values starting with - after a literal --', () => {
         expect(argv`checkout -- ${'-file'}`).toEqual(['checkout', '--', '-file']);
      });

      it('rejects values selecting the sub-command', () => {
         rejects(() => argv`${'daemon'} --export-all`, 'must be written literally');
         rejects(() => argv`-C ${'/tmp'} status`, 'must be written literally');
      });

      it('rejects configuration keys from values', () => {
         rejects(() => argv`-c ${'core.sshCommand'}=evil status`, 'configuration keys');
         rejects(() => argv`--config=${'core.pager=evil'} status`, 'configuration keys');
      });

      it.each([['ext::sh -c touch% /tmp/pwned'], ['fd::0'], ['EXT::x']])(
         'rejects remote helper transport %s',
         (url) => {
            rejects(() => argv`clone -- ${url} /tmp/dir`, 'remote helper transport');
         }
      );

      it.each([
         ['host:path', () => argv`ls-remote ${'fd'}:${':0'}`],
         ['scheme::address', () => argv`ls-remote ${'ext'}::${'sh -c id'}`],
         ['partial scheme', () => argv`ls-remote e${'xt'}::sh`],
         ['after "--"', () => argv`clone -- ${'fd'}:${':0'} /tmp/dir`],
      ])('rejects values joined into a remote helper transport: %s', (_name, fn) => {
         rejects(fn, 'remote helper transport');
      });

      it('permits a remote helper written in the literal text', () => {
         expect(argv`ls-remote hg::https://example.com/${'repo'}`).toEqual([
            'ls-remote',
            'hg::https://example.com/repo',
         ]);
      });

      it('permits joined values that do not select a remote helper', () => {
         expect(argv`ls-remote ${'git@example.com'}:${'org/repo.git'}`).toEqual([
            'ls-remote',
            'git@example.com:org/repo.git',
         ]);
         expect(argv`ls-remote https://example.com/${'a'}::${'b'}`).toEqual([
            'ls-remote',
            'https://example.com/a::b',
         ]);
      });

      it.each([
         ['clone --bare value', () => argv`clone --bare ${'fd::0'} /tmp/dir`],
         ['clone pathspec', () => argv`clone ${pathspec('fd::0')} /tmp/dir`],
         ['fetch', () => argv`fetch ${'ext::sh -c id'}`],
         ['push', () => argv`push ${'fd::0'} main`],
         ['remote add', () => argv`remote add origin ${'fd::0'}`],
         ['remote set-url', () => argv`remote set-url origin ${'fd::0'}`],
         ['submodule add', () => argv`submodule add ${'fd::0'} vendor`],
         ['archive --remote=', () => argv`archive --remote=${'fd::0'} HEAD`],
         ['config value', () => argv`config remote.origin.url ${'fd::0'}`],
         ['global -c value', () => argv`-c remote.origin.url=${'fd::0'} fetch origin`],
         ['unknown sub-command', () => argv`my-alias ${'fd::0'}`],
      ])('rejects remote helper transports where git may read a repository: %s', (_name, fn) => {
         rejects(fn, 'remote helper transport');
      });

      it.each([
         [
            'commit -m',
            () => argv`commit -m ${'Parser::parse handles empty input'}`,
            ['commit', '-m', 'Parser::parse handles empty input'],
         ],
         [
            'commit --message=',
            () => argv`commit --message=${'Parser::parse handles empty input'}`,
            ['commit', '--message=Parser::parse handles empty input'],
         ],
         ['log --grep=', () => argv`log --grep=${'Foo::bar'}`, ['log', '--grep=Foo::bar']],
         ['grep -e', () => argv`grep -e ${'std::vector'}`, ['grep', '-e', 'std::vector']],
         ['grep', () => argv`grep ${'std::vector'}`, ['grep', 'std::vector']],
         ['add -- file', () => argv`add -- ${'a::b.txt'}`, ['add', '--', 'a::b.txt']],
         ['show rev:path', () => argv`show ${'HEAD'}:${':weird.txt'}`, ['show', 'HEAD::weird.txt']],
         ['grep joined', () => argv`grep ${'std'}::${'vector'}`, ['grep', 'std::vector']],
         ['tag -m', () => argv`tag -m ${'see Foo::bar'} v1`, ['tag', '-m', 'see Foo::bar', 'v1']],
      ])(
         'permits values with "::" for sub-commands that only work locally: %s',
         (_name, fn, expected) => {
            expect(fn()).toEqual(expected);
         }
      );

      it('rejects control characters and non-string values', () => {
         rejects(() => argv`log ${'a\nb'}`, 'control characters');
         rejects(() => argv`log ${undefined}`, 'must be strings');
         rejects(() => argv`log ${{}}`, 'must be strings');
      });

      it('rejects a missing sub-command', () => {
         rejects(() => argv`--version`, 'no git sub-command');
      });

      it('requires a real tagged template', () => {
         const strings = JSON.parse('["clone ", " x"]');
         expect(isTemplateStringsArray(strings)).toBe(false);
         rejects(() => templateArgv(strings, ['--upload-pack=x']), 'tagged template literal');
      });
   });

   describe('remoteUrl', () => {
      it.each([
         ['https://github.com/steveukx/git-js.git'],
         ['ssh://git@github.com/steveukx/git-js.git'],
         ['git@github.com:steveukx/git-js.git'],
         ['file:///srv/repo.git'],
         ['/srv/repo.git'],
      ])('accepts %s', (url) => {
         expect(argv`clone ${remoteUrl(url)}`).toEqual(['clone', url]);
      });

      it.each([
         ['ssh://-oProxyCommand=touch%20pwned/repo', 'must not start with "-"'],
         ['git@-oProxyCommand=touch:repo', 'must not start with "-"'],
         ['ftp://example.com/repo', 'protocol "ftp" is not permitted'],
      ])('rejects %s', (url, message) => {
         rejects(() => argv`clone ${remoteUrl(url)}`, message);
      });

      it('restricts protocols when configured', () => {
         const https = (url: string) => remoteUrl(url, { protocols: ['https'] });
         expect(argv`ls-remote ${https('https://example.com/r')}`).toEqual([
            'ls-remote',
            'https://example.com/r',
         ]);
         rejects(() => argv`ls-remote ${https('git@example.com:r')}`, 'scp-like urls');
         rejects(() => argv`ls-remote ${https('/srv/r')}`, 'local paths');
      });
   });

   describe('refName', () => {
      it('accepts valid names', () => {
         expect(argv`checkout -b ${refName('feature/thing')}`).toEqual([
            'checkout',
            '-b',
            'feature/thing',
         ]);
      });

      it.each([['a..b'], ['a b'], ['a~1'], ['a@{1}'], ['.hidden'], ['a.lock'], ['@'], ['']])(
         'rejects %j',
         (ref) => {
            rejects(() => argv`checkout -b ${refName(ref)}`, 'not a valid ref name');
         }
      );
   });
});
