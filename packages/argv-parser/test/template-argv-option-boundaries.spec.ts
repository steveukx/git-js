import { pathspec } from '@simple-git/args-pathspec';
import { describe, expect, it } from 'vitest';

import { forwardsPathsAsOptions, GitTemplateError, parseArgv, templateArgv } from '../index';
import { oneVulnerability } from './__fixtures__/mocks';

function argv(strings: TemplateStringsArray, ...values: unknown[]) {
   return templateArgv(strings, values);
}

function rejects(fn: () => unknown, message: string) {
   expect(fn).toThrow(GitTemplateError);
   expect(fn).toThrow(message);
}

describe('templateArgv option boundaries', () => {
   describe('commands that forward the arguments after "--" to git fetch', () => {
      it.each([
         ['pull -- value', () => argv`pull origin -- ${'--upload-pack=cmd'}`],
         ['pull main -- value', () => argv`pull origin main -- ${'--upload-pack=cmd'}`],
         ['pull pathspec', () => argv`pull origin ${pathspec('--upload-pack=cmd')}`],
         ['pull -- pathspec', () => argv`pull origin -- ${pathspec('--upload-pack=cmd')}`],
         ['remote update -- value', () => argv`remote update -- ${'--upload-pack=cmd'}`],
         ['remote update pathspec', () => argv`remote update ${pathspec('--prune')}`],
         ['pull -- joined value', () => argv`pull origin -- ${'--upload-pack'}=${'cmd'}`],
         ['subtree add -- value', () => argv`subtree add --prefix=p -- ${'--upload-pack=cmd'} ref`],
         [
            'subtree add pathspec',
            () => argv`subtree add --prefix=p ${pathspec('--upload-pack=cmd')} ${pathspec('ref')}`,
         ],
         [
            'subtree pull pathspec',
            () => argv`subtree pull --prefix=p ${pathspec('--upload-pack=cmd')} ${pathspec('ref')}`,
         ],
      ])('rejects a value starting with "-": %s', (_name, fn) => {
         rejects(fn, 'would be read as an option');
      });

      it('permits values that do not start with "-"', () => {
         expect(argv`pull origin -- ${'main'}`).toEqual(['pull', 'origin', '--', 'main']);
         expect(argv`remote update -- ${'origin'}`).toEqual(['remote', 'update', '--', 'origin']);
      });

      it('leaves other remote sub-commands and fetch unchanged', () => {
         expect(argv`remote add -- ${'-name'} ${'https://example.com/repo.git'}`).toEqual([
            'remote',
            'add',
            '--',
            '-name',
            'https://example.com/repo.git',
         ]);
         expect(argv`fetch origin -- ${'-x'}`).toEqual(['fetch', 'origin', '--', '-x']);
      });

      it('leaves subtree sub-commands that do not fetch unchanged', () => {
         expect(argv`subtree split --prefix=p -- ${'-x'}`).toEqual([
            'subtree',
            'split',
            '--prefix=p',
            '--',
            '-x',
         ]);
         expect(argv`subtree merge --prefix=p -- ${'-x'}`).toEqual([
            'subtree',
            'merge',
            '--prefix=p',
            '--',
            '-x',
         ]);
      });
   });

   describe('a literal "--" read as the value of an option', () => {
      it.each([
         ['commit -m --', () => argv`commit -m -- ${'--no-verify'}`],
         ['commit -am --', () => argv`commit -am -- ${'--no-verify'}`],
         ['tag -m --', () => argv`tag -m -- ${'--force'} v1`],
         ['merge -m --', () => argv`merge -m -- ${'--no-verify'} feature`],
         ['commit --message --', () => argv`commit --message -- ${'--no-verify'}`],
         ['commit --author --', () => argv`commit --author -- ${'--no-verify'}`],
      ])('rejects a value starting with "-": %s', (_name, fn) => {
         rejects(fn, 'is the value of an option');
      });

      it('rejects a pathspec starting with "-" that would be moved after it', () => {
         rejects(() => argv`commit -m -- ${pathspec('--no-verify')}`, 'is the value of an option');
      });

      it('treats a second "--" as the end of the options', () => {
         expect(argv`commit -m -- -- ${'-file'}`).toEqual(['commit', '-m', '--', '--', '-file']);
      });

      it('treats "--" after a value or an "=" option as the end of the options', () => {
         expect(argv`commit -m ${'message'} -- ${'-file'}`).toEqual([
            'commit',
            '-m',
            'message',
            '--',
            '-file',
         ]);
         expect(argv`commit --message=${'message'} -- ${'-file'}`).toEqual([
            'commit',
            '--message=message',
            '--',
            '-file',
         ]);
         expect(argv`log main -- ${'-file'}`).toEqual(['log', 'main', '--', '-file']);
      });

      it('permits values that do not start with "-"', () => {
         expect(argv`commit -m -- ${'message'}`).toEqual(['commit', '-m', '--', 'message']);
      });
   });
});

describe('forwarded arguments', () => {
   it.each([
      [['pull', 'origin', '--', '--upload-pack=cmd']],
      [['pull', 'origin', 'main', pathspec('--upload-pack=cmd')]],
      [['remote', 'update', '--', '--upload-pack=cmd']],
   ])('analyses dash-leading paths as options: %j', (args) => {
      expect(parseArgv(...args).vulnerabilities).toEqual(oneVulnerability('allowUnsafePack'));
   });

   it.each([
      [['pull', 'origin'], true],
      [['-C', 'dir', 'pull'], true],
      [['remote', 'update'], true],
      [['remote', '-v', 'update'], true],
      [['remote', 'add', 'origin', 'url'], false],
      [['fetch', 'origin'], false],
      [['log'], false],
   ])('forwardsPathsAsOptions(%j) is %s', (args, expected) => {
      expect(forwardsPathsAsOptions(...args)).toBe(expected);
   });
});

describe('pathspec() values are moved after the "--"', () => {
   it.each([
      ['short option', () => argv`fetch -o ${pathspec('x')} -- ${'--upload-pack=cmd'}`],
      ['long option', () => argv`commit --message ${pathspec('x')} -- ${'--no-verify'}`],
   ])('an option before a pathspec() may still take the "--": %s', (_name, fn) => {
      rejects(fn, 'the earlier "--" is the value of an option');
   });

   it('permits a pathspec() created with a number', () => {
      const path = pathspec(5 as unknown as string);
      expect(argv`pull origin ${path}`).toEqual(['pull', 'origin', path]);
   });

   it('permits a pathspec() that follows a non-option argument', () => {
      const path = pathspec('x');
      expect(argv`checkout main ${path} -- ${'-file'}`).toEqual([
         'checkout',
         'main',
         path,
         '--',
         '-file',
      ]);
   });
});

describe('an option written after another option', () => {
   it.each([
      ['short after long', () => argv`fetch --prune -o -- ${'--upload-pack=cmd'}`],
      ['short after long switch', () => argv`commit --amend -m -- ${'--no-verify'}`],
      ['long after long', () => argv`commit --amend --message -- ${'--no-verify'}`],
      ['after an empty array', () => argv`fetch -o ${[]} -- ${'--upload-pack=cmd'}`],
   ])('may take the "--" as its value: %s', (_name, fn) => {
      rejects(fn, 'the earlier "--" is the value of an option');
   });

   it('is not taken as a value when the option before it has one', () => {
      expect(argv`commit --message=msg -- ${'-file'}`).toEqual([
         'commit',
         '--message=msg',
         '--',
         '-file',
      ]);
   });
});

describe('sub-command words written after an option', () => {
   it.each([
      ['remote --verbose update', () => argv`remote --verbose update -- ${'--upload-pack=cmd'}`],
      ['remote -v update', () => argv`remote -v update -- ${'--upload-pack=cmd'}`],
      [
         'subtree --squash -P vendor add',
         () => argv`subtree --squash -P vendor add -- ${'--upload-pack=cmd'} main`,
      ],
      ['subtree -P vendor pull', () => argv`subtree -P vendor pull -- ${'--upload-pack=cmd'} main`],
   ])('forward to git fetch: %s', (_name, fn) => {
      rejects(fn, 'passes the arguments after "--" to "git fetch"');
   });

   it.each([
      [['remote', '--verbose', 'update'], true],
      [['subtree', '--squash', '-P', 'vendor', 'add'], true],
      [['subtree', '-P', 'vendor', 'pull', 'origin'], true],
      [['subtree', '-P', 'vendor', 'split'], false],
      [['remote', 'add', 'origin', 'url', '--', 'update'], false],
   ])('forwardsPathsAsOptions(%j) is %s', (args, expected) => {
      expect(forwardsPathsAsOptions(...args)).toBe(expected);
   });

   it.each([
      [['remote', '--verbose', 'update', '--', '--upload-pack=cmd']],
      [['subtree', '-P', 'vendor', 'add', '--', '--upload-pack=cmd', 'main']],
      [['subtree', '--squash', '-P', 'vendor', 'pull', '--', '--upload-pack=cmd', 'main']],
   ])('analyses the forwarded arguments as options: %j', (args) => {
      expect(parseArgv(...args).vulnerabilities).toEqual(oneVulnerability('allowUnsafePack'));
   });
});
