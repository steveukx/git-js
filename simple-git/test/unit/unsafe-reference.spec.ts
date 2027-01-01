import { promiseError } from '@kwsites/promise-result';
import { describe, expect, it } from 'vitest';
import type { SimpleGitOptions } from '../../src/typings';
import {
   assertExecutedCommands,
   assertNoExecutedTasks,
   closeWithSuccess,
   newSimpleGit,
   wait,
} from './__fixtures__';
import { mockChildProcessModule } from './__mocks__/mock-child-process';

/**
 * Quick reference: which settings each command needs before it runs.
 *
 * Each row is the argument list given to `git.raw`, with any environment variables, and the
 * `unsafe`, `allowConfig` and `allowEnvironment` entries it needs in each mode. A mode with no
 * entry inherits from the one before it: `recommended` from `default`, `strict` from
 * `recommended`. In each mode the command must run with exactly the listed settings, and be
 * blocked when any one of them is removed.
 *
 * When a change to the default, recommended or strict modes breaks a row, check whether the
 * command is one people use before updating the row.
 */

interface Needs {
   unsafe?: Array<keyof NonNullable<SimpleGitOptions['unsafe']>>;
   allowConfig?: string[];
   allowEnvironment?: string[];
}

interface Row {
   args: string[];
   env?: Record<string, string>;
   default?: Needs;
   recommended?: Needs;
   strict?: Needs;
}

const rows: Row[] = [
   // Everyday commands: no settings needed in any mode
   { args: ['status'] },
   { args: ['log', '--oneline', '-n', '5'] },
   { args: ['clone', 'https://example.com/repo.git', 'dest'] },
   { args: ['fetch', 'origin'] },
   { args: ['pull', '--rebase', 'origin', 'main'] },
   { args: ['push', '-u', 'origin', 'main'] },
   { args: ['commit', '-m', 'message'] },
   { args: ['checkout', '--', '-file'] },
   { args: ['-c', 'user.name=Some One', 'commit', '-m', 'message'] },
   { args: ['diff', 'main...feature'] },
   { args: ['config', '--get', 'user.email'] },
   { args: ['config', 'user.email', 'a@example.com'] },
   { args: ['tag', '-a', 'v1.0.0', '-m', 'release'] },
   { args: ['ls-remote', '--tags', 'origin'] },
   { args: ['submodule', 'update', '--init', '--recursive'] },
   { args: ['stash', 'push', '-m', 'wip'] },
   { args: ['merge', '--no-ff', 'feature'] },
   { args: ['remote', 'add', 'upstream', 'https://example.com/repo.git'] },
   { args: ['subtree', 'push', '--prefix=vendor', 'origin', 'main'] },
   { args: ['request-pull', 'v1.0', 'https://example.com/repo.git', 'main'] },
   { args: ['grep', '-c', 'needle'] },
   // Clustered short options, and arguments after a "--" that the option before it may take as its value
   { args: ['commit', '-am', 'message'], strict: { unsafe: ['allowClusteredOptions'] } },
   {
      args: ['clone', '-qc', 'core.autocrlf=false', 'https://example.com/repo.git'],
      strict: { unsafe: ['allowClusteredOptions'] },
   },
   { args: ['log', '-n5', '-U3'] },
   { args: ['log', '--oneline', '--', '-file'], default: { unsafe: ['allowAmbiguousDoubleDash'] } },
   { args: ['rebase', '-i', '--', '-file'] },
   {
      args: ['fetch', '-o', '--', '--upload-pack=git-upload-pack'],
      default: { unsafe: ['allowAmbiguousDoubleDash', 'allowUnsafePack'] },
   },
   // Options that choose the program git runs on the remote
   {
      args: ['clone', '--upload-pack=git-upload-pack', 'https://example.com/repo.git'],
      default: { unsafe: ['allowUnsafePack'] },
   },
   {
      args: ['fetch', '--upload-pack=git-upload-pack', 'origin'],
      default: { unsafe: ['allowUnsafePack'] },
   },
   {
      args: ['push', '--receive-pack=git-receive-pack', 'origin'],
      default: { unsafe: ['allowUnsafePack'] },
   },
   {
      args: ['clone', '-u', 'git-upload-pack', 'https://example.com/repo.git'],
      default: { unsafe: ['allowUnsafePack'] },
   },
   {
      args: ['push', '--exec=git-receive-pack', 'origin'],
      default: { unsafe: ['allowUnsafePack'] },
   },
   {
      args: ['subtree', 'push', '--prefix=vendor', '--', '--receive-pack=git-receive-pack', 'main'],
      default: { unsafe: ['allowUnsafePack'] },
   },
   {
      args: ['remote', 'add', '-f', '-m', 'main', '--', '--upload-pack=git-upload-pack', 'url'],
      default: { unsafe: ['allowUnsafePack'] },
   },
   {
      args: ['remote', 'rename', '--', 'origin', '--upload-pack=git-upload-pack'],
      default: { unsafe: ['allowUnsafePack'] },
   },
   {
      args: ['request-pull', '--', 'v1.0', '--upload-pack=git-upload-pack'],
      default: { unsafe: ['allowUnsafePack'] },
   },
   // Options that run a local command
   { args: ['rebase', '--exec', 'npm test', 'main'], default: { unsafe: ['allowUnsafeExec'] } },
   { args: ['rebase', '-x', 'npm test', 'main'], default: { unsafe: ['allowUnsafeExec'] } },
   {
      args: ['filter-branch', '--tree-filter', 'rm secrets.txt', 'HEAD'],
      default: { unsafe: ['allowUnsafeExec'] },
   },
   {
      args: ['grep', '-Ovim', 'needle'],
      default: { unsafe: ['allowUnsafePager'] },
      strict: { unsafe: ['allowUnsafePager', 'allowClusteredOptions'] },
   },
   {
      args: ['grep', '--open-files-in-pager=vim', 'needle'],
      default: { unsafe: ['allowUnsafePager'] },
   },
   { args: ['difftool', '-x', 'meld', 'HEAD'], default: { unsafe: ['allowUnsafeExec'] } },
   { args: ['difftool', '--extcmd=meld', 'HEAD'], default: { unsafe: ['allowUnsafeExec'] } },
   { args: ['bisect', 'run', 'npm', 'test'], default: { unsafe: ['allowUnsafeExec'] } },
   { args: ['bisect', 'view', '--stat'] },
   { args: ['bisect', 'view', 'status'], default: { unsafe: ['allowUnsafeExec'] } },
   { args: ['bisect', 'visualize', 'status'], default: { unsafe: ['allowUnsafeExec'] } },
   { args: ['submodule', 'foreach', 'git pull'], default: { unsafe: ['allowUnsafeExec'] } },
   {
      args: ['submodule--helper', 'foreach', 'git pull'],
      default: { unsafe: ['allowUnsafeExec'] },
   },
   {
      args: ['send-email', '--to-cmd=./recipients.sh', '0001.patch'],
      default: { unsafe: ['allowUnsafeExec'] },
   },
   {
      args: ['archive', '--remote=origin', '--exec=git-upload-archive', 'HEAD'],
      default: { unsafe: ['allowUnsafePack'] },
   },
   // Config set for one command with -c
   {
      args: ['-c', 'core.sshCommand=ssh -i key', 'fetch', 'origin'],
      default: { allowConfig: ['core.sshCommand'] },
   },
   { args: ['-c', 'core.pager=less', 'log'], default: { allowConfig: ['core.pager'] } },
   {
      args: ['-c', 'protocol.allow=always', 'fetch', 'origin'],
      default: { allowConfig: ['protocol.allow'] },
   },
   {
      args: ['-c', 'core.hooksPath=.githooks', 'commit', '-m', 'message'],
      default: { allowConfig: ['core.hooksPath'] },
   },
   {
      args: ['-c', 'http.proxy=http://proxy:8080', 'fetch', 'origin'],
      strict: { allowConfig: ['http.proxy'] },
   },
   {
      args: ['-c', 'http.sslVerify=false', 'fetch', 'origin'],
      strict: { allowConfig: ['http.sslVerify'] },
   },
   { args: ['-c', 'http.extraHeader=Authorization: Bearer x', 'fetch', 'origin'] },
   { args: ['-c', 'core.autocrlf=false', 'status'] },
   {
      args: ['-c', 'tar.tgz.command=gzip -cn', 'archive', 'HEAD'],
      default: { allowConfig: ['tar.tgz.command'] },
   },
   {
      args: ['-c', 'credential.helper=store', 'fetch', 'origin'],
      default: { allowConfig: ['credential.helper'] },
   },
   { args: ['-c', 'core.editor=vim', 'commit'], default: { allowConfig: ['core.editor'] } },
   {
      args: ['-c', 'gpg.program=gpg2', 'commit', '-S', '-m', 'message'],
      default: { allowConfig: ['gpg.program'] },
   },
   {
      args: ['-c', 'include.path=/etc/gitconfig.extra', 'status'],
      default: { allowConfig: ['include.path'] },
   },
   {
      args: ['-c', 'url.https://example.com/.insteadOf=git://example.com/', 'fetch', 'origin'],
      default: { allowConfig: ['url.https://example.com/.insteadOf'] },
   },
   { args: ['-c', 'core.fsmonitor=true', 'status'], default: { allowConfig: ['core.fsmonitor'] } },
   { args: ['-c', 'alias.st=status', 'st'], default: { allowConfig: ['alias.st'] } },
   // Config written to a file
   {
      args: ['config', 'core.sshCommand', 'ssh -i key'],
      default: { allowConfig: ['core.sshCommand'] },
   },
   // Environment variables
   {
      args: ['fetch', 'origin'],
      env: { GIT_SSH_COMMAND: 'ssh -i key' },
      default: { allowEnvironment: ['GIT_SSH_COMMAND'] },
   },
   {
      args: ['status'],
      env: { GIT_CONFIG_GLOBAL: '/etc/gitconfig.other' },
      default: { allowEnvironment: ['GIT_CONFIG_GLOBAL'] },
   },
   { args: ['commit'], env: { EDITOR: 'vim' }, default: { allowEnvironment: ['EDITOR'] } },
   {
      args: ['status'],
      env: { HOME: '/tmp/other-home' },
      recommended: { allowEnvironment: ['HOME'] },
   },
   {
      args: ['fetch', 'origin'],
      env: { GIT_TERMINAL_PROMPT: '0' },
      default: { allowEnvironment: ['GIT_TERMINAL_PROMPT'] },
   },
   {
      args: ['fetch', 'origin'],
      env: { GIT_ASKPASS: '/usr/bin/askpass' },
      default: { allowEnvironment: ['GIT_ASKPASS'] },
   },
   // Options that write to a path
   {
      args: ['diff', '--output=changes.patch', 'main'],
      recommended: { unsafe: ['allowUnsafeOutputPath'] },
   },
   {
      args: ['format-patch', '-o', 'outgoing/', 'main'],
      recommended: { unsafe: ['allowUnsafeOutputPath'] },
   },
   // Global options that change the binary, repository or templates
   { args: ['--exec-path=/opt/git-core', 'status'], default: { unsafe: ['allowUnsafeExec'] } },
   { args: ['-C', 'packages/app', 'status'], default: { unsafe: ['allowUnsafeConfigPaths'] } },
   {
      args: ['--git-dir=/repos/app/.git', 'status'],
      default: { unsafe: ['allowUnsafeConfigPaths'] },
   },
   { args: ['--work-tree=/repos/app', 'status'], default: { unsafe: ['allowUnsafeConfigPaths'] } },
   {
      args: ['init', '--template=/opt/git-templates'],
      default: { unsafe: ['allowUnsafeTemplateDir'] },
   },
];

const OPTIONS = ['unsafe', 'allowConfig', 'allowEnvironment'] as const;

/** Resolves with the error when the command is blocked, or `undefined` when git was spawned */
async function run({ args, env }: Row, options: Partial<SimpleGitOptions>) {
   const git = newSimpleGit(options);
   const result = promiseError((env ? git.env(env) : git).raw(args));

   await wait();
   if (mockChildProcessModule.$count()) {
      await closeWithSuccess();
   }
   return result;
}

/** The options for a mode with the settings in `needs`, other than `omit` */
function optionsFor(mode: string, needs: Needs, omit?: string): Partial<SimpleGitOptions> {
   const [unsafe, allowConfig, allowEnvironment] = OPTIONS.map((option) =>
      (needs[option] ?? []).filter((setting) => setting !== omit)
   );

   return {
      strict: mode === 'strict',
      unsafe: {
         recommended: mode === 'recommended',
         ...Object.fromEntries(unsafe.map((key) => [key, true])),
      },
      allowConfig,
      allowEnvironment,
   };
}

function settingsIn(needs: Needs): string[] {
   return OPTIONS.flatMap((option): string[] => needs[option] ?? []);
}

function nameOf({ args, env = {} }: Row) {
   return [...Object.keys(env), 'git', ...args].join(' ');
}

describe('unsafe settings quick reference', () => {
   describe.each(rows.map((row) => [nameOf(row), row] as const))('%s', (_name, row) => {
      const { default: base = {}, recommended = base, strict = recommended } = row;
      const modes = Object.entries({ default: base, recommended, strict });

      it.each(
         modes.map(
            ([mode, needs]) => [mode, settingsIn(needs).join(', ') || 'no settings', needs] as const
         )
      )('%s: runs with %s', async (mode, _settings, needs) => {
         expect(await run(row, optionsFor(mode, needs))).toBeUndefined();
         assertExecutedCommands(...row.args);
      });

      it.each(
         modes.flatMap(([mode, needs]) =>
            settingsIn(needs).map((setting) => [mode, setting, needs] as const)
         )
      )('%s: is blocked without %s', async (mode, setting, needs) => {
         const error = await run(row, optionsFor(mode, needs, setting));

         // configuration keys are lower-cased in the message
         expect(String(error).toLowerCase()).toContain(setting.toLowerCase());
         assertNoExecutedTasks();
      });
   });
});
