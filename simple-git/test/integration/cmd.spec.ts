import { promiseError } from '@kwsites/promise-result';
import { assertGitError } from '@simple-git/test-utils';
import { describe, expect, it } from 'vitest';
import { pathspec, refName, remoteUrl, TaskConfigurationError } from '../..';
import { createAdvisoryContext } from './advisories/advisory-context';

describe('git.cmd', () => {
   it('clones, branches and commits using untrusted values', async () => {
      const poc = await createAdvisoryContext();
      const source = await poc.source();
      const git = poc.git();

      await git.cmd`clone ${remoteUrl(source)} ${pathspec('dest')}`;

      const dest = poc.git({ baseDir: poc.context.path('poc-workdir', 'dest') });
      await dest.cmd`checkout -b ${refName('feature/untrusted')}`;
      await dest.cmd`-c user.name=${'Some; One'} -c user.email=${'a@b.c'} commit --allow-empty --message=${'$(touch pwned)'}`;

      expect(await dest.cmd`log -n ${1} --format=%an:%s`).toBe('Some; One:$(touch pwned)\n');
      expect(poc.pwned()).toBe(false);
   });

   it('blocks the upload-pack injection from untrusted JSON', async () => {
      const poc = await createAdvisoryContext();
      const source = await poc.source();
      const input = JSON.parse(JSON.stringify({ options: `--upload-pack=${poc.touch};` }));

      const err = await promiseError(poc.git().cmd`clone ${input.options} ${source} dest`);

      assertGitError(err, 'would be read as an option', TaskConfigurationError);
      expect(poc.pwned()).toBe(false);
   });

   it('blocks the ext:: transport from untrusted input', async () => {
      const poc = await createAdvisoryContext();
      const url = `ext::sh -c ${poc.touch.replace(/ /g, '% ')}% >&2`;

      const err = await promiseError(
         poc.git({ allowConfig: ['protocol.*'] })
            .cmd`-c protocol.ext.allow=always clone ${url} dest`
      );

      assertGitError(err, 'remote helper transport', TaskConfigurationError);
      expect(poc.pwned()).toBe(false);
   });

   it('blocks the ext:: transport when literal text joins values into one', async () => {
      const poc = await createAdvisoryContext();
      const command = `:sh -c ${poc.touch.replace(/ /g, '% ')}% >&2`;

      const err = await promiseError(
         poc.git({ allowConfig: ['protocol.*'] })
            .cmd`-c protocol.ext.allow=always ls-remote ${'ext'}:${command}`
      );

      assertGitError(err, 'remote helper transport', TaskConfigurationError);
      expect(poc.pwned()).toBe(false);
   });

   it('permits "::" in commit messages, grep patterns and file names', async () => {
      const poc = await createAdvisoryContext();
      const source = await poc.source();
      const git = poc.git({ baseDir: source });

      await poc.context.file(['source', 'a::b.txt'], 'Parser::parse\n');
      await git.cmd`add -- ${'a::b.txt'}`;
      await git.cmd`commit --message=${'Parser::parse handles empty input'}`;

      expect(await git.cmd`log -n ${1} --grep=${'Parser::parse'} --format=%s`).toBe(
         'Parser::parse handles empty input\n'
      );
      expect(await git.cmd`grep -l ${'Parser::parse'}`).toBe('a::b.txt\n');
   });
});
