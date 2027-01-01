## Unsafe Actions

As `simple-git` passes generated arguments directly to a `git` child process, **all parameters sourced from
user input must be validated and sanitised** before being passed to any `simple-git` API, regardless of which
command is being called. There is no command that is inherently safe to call with unsanitised user data.

In cases where there is a heightened potential for harm — where a single unsanitised argument could allow
arbitrary command execution or the disclosure of sensitive credentials — `simple-git` will additionally throw
a `GitPluginError` unless you have explicitly opted in to the potentially unsafe behaviour.

These blocks are a safety net, not a substitute for input validation. They cover known high-risk patterns,
but they do not protect against every possible injection or misuse of the `git` command line. See the
[security policy](https://github.com/steveukx/git-js/blob/main/SECURITY.md) for which inputs are safe for
untrusted data, and use [`git.cmd`](https://github.com/steveukx/git-js/blob/main/readme.md#git-cmd) when a
command needs to include it.

### Allow Config

New in 4.1.

Whether Git configuration for a task is set through the global `config` option, `-c` / `--config` or `--config-env` arguments,
`git config` writes or the `GIT_CONFIG_KEY_<n>` environment variables. `simple-git` now checks every key against:

1. a built-in list of keys that can't be used to run programs, load files, redirect network traffic or turn off
   `git` safety checks, for example `user.name`, `core.autocrlf`, `init.defaultBranch` and `color.*`
   (the full list is the `SAFE_CONFIG_KEYS` export of `@simple-git/argv-parser`)
2. the keys you name in the `allowConfig` option

```typescript
import { simpleGit } from 'simple-git';

// keys are case-insensitive, `*` matches any characters including `.`
const git = simpleGit({
   allowConfig: ['core.sshCommand', 'http.proxy', 'filter.lfs.*'],
});

await git.raw('-c', 'core.sshCommand=ssh -i ./deploy-key', 'fetch');
```

A key in neither list:

- is rejected with a `GitPluginError` when it is one of the known-unsafe keys described in the rest of this page
- otherwise emits a one-off `SIMPLE_GIT_UNLISTED_CONFIG` process warning and is allowed to run. Set
  `strict: true` to reject these keys instead, for example transport settings such as `http.proxy`,
  `http.sslVerify` and `http.sslCAInfo`. This will be the default in the next major version.

```typescript
// throws for any key that isn't in the built-in safe list or allowConfig
simpleGit({ strict: true, allowConfig: ['http.proxy'] });
```

#### Handling the unlisted config warning

Earlier versions of `simple-git` reported problems with `console.warn`. The unlisted config warning is instead
emitted with [`process.emitWarning`](https://nodejs.org/api/process.html#processemitwarningwarning-options), once per
key per process, with the code `SIMPLE_GIT_UNLISTED_CONFIG`. Node.js prints it to `stderr` by default, and you can
also handle it in your application:

```typescript
process.on('warning', (warning) => {
   if ((warning as NodeJS.ErrnoException).code === 'SIMPLE_GIT_UNLISTED_CONFIG') {
      myLogger.warn(warning.message);
   }
});
```

The best way to deal with the warning is to add the key it names to `allowConfig`, which also keeps the task
working when `strict` becomes the default. To stop Node.js printing it without changing your configuration,
start the process with `node --disable-warning=SIMPLE_GIT_UNLISTED_CONFIG` (Node.js 20.11 and later).

#### Deprecated `allowUnsafe*` options

The `unsafe.allowUnsafe*` options that only cover configuration keys or environment variables are deprecated in
favour of naming the exact keys in `allowConfig` / `allowEnvironment`. They continue to work: enabling one allows
every key it covered before. For example:

```typescript
// deprecated - allows core.sshCommand, GIT_SSH and GIT_SSH_COMMAND
simpleGit({ unsafe: { allowUnsafeSshCommand: true } });

// replacement - allows exactly what is used
simpleGit({ allowConfig: ['core.sshCommand'] });
simpleGit({ allowEnvironment: ['GIT_SSH_COMMAND'] });
```

These options are not deprecated because they also cover command line options that can't be named in
`allowConfig`: `allowUnsafePack`, `allowUnsafeExec`, `allowUnsafeOutputPath`, `allowAmbiguousDoubleDash`, `allowUnsafeForEachRepo`, `allowUnsafeTemplateDir`, `allowUnsafeConfigPaths`,
`allowUnsafeConfigRename` and `allowUnsafeConfigEnvCount` (which is still needed for `GIT_CONFIG_PARAMETERS`, its
content can't be checked against `allowConfig`).

### Recommended checks

New in 4.1.

Some checks use broader catch-all rules rather than naming known-unsafe keys, for example blocking any
configuration key ending in `.cmd`, `command` or `hook` under `allowUnsafeCommandBinaries`. As these can block keys that
were previously permitted, they are only enforced when the recommended checks are enabled with
`unsafe.recommended: true`, or implied by `strict: true`. This will be the default in the next major version.

```typescript
import { simpleGit } from 'simple-git';

// allowed in v4 by default (with an unlisted config warning)
await simpleGit().raw('-c', 'foo.bar.cmd=/custom/path', 'status');

// throws the GitPluginError for allowUnsafeCommandBinaries
await simpleGit({ unsafe: { recommended: true } }).raw('-c', 'foo.bar.cmd=/custom/path', 'status');

// permit the specific key while keeping the recommended checks
await simpleGit({ unsafe: { recommended: true }, allowConfig: ['foo.bar.cmd'] })
   .raw('-c', 'foo.bar.cmd=/custom/path', 'status');
```

Vulnerabilities reported by `@simple-git/argv-parser` carry a `level` of either `default` (explicitly identified) or
`recommended` (caught by a catch-all rule).

### Output paths

New in 4.2.

Options that write their output to a path named in the command are blocked when the recommended checks are enabled
(`unsafe.recommended: true`, or implied by `strict: true`), unless `allowUnsafeOutputPath` is enabled:

- `--output=<file>` on `diff`-family commands (`diff`, `log`, `show`, ...), `format-patch` and `archive`
- `format-patch -o <dir>` / `--output-directory=<dir>`
- `archive -o <file>`

With the default settings these options work as before.

Git creates or overwrites the file at the named path with the permissions of the process running it, so if an
application builds a command from data it can't fully sanitise, for example passing user-supplied arguments to
`git.raw()`, that data could point the output at a file outside the repository:

```typescript
// the attacker controls `args`, which the application passes on to git.raw()
const args = ['diff', '--output=/home/app/.bashrc', 'HEAD~1'];
await simpleGit().raw(args);
```

The diff, which the attacker can shape through the content of the commits it compares, replaces `~/.bashrc` and
runs the next time a shell starts for that user. In strict mode the `--output` option is rejected before git runs,
so no file is written. This is a defence-in-depth layer: options passed to `git.raw()` are trusted input, and
applications should still validate them.

```typescript
import { writeFile } from 'node:fs/promises';
import { simpleGit } from 'simple-git';

// throws the GitPluginError for allowUnsafeOutputPath
await simpleGit({ strict: true }).diff(['--output=changes.patch', 'main...feature']);
await simpleGit({ strict: true }).raw('format-patch', '-o', 'outgoing/', 'main..feature');

// opt in to writing output files
await simpleGit({ strict: true, unsafe: { allowUnsafeOutputPath: true } })
   .diff(['--output=changes.patch', 'main...feature']);

// or write the file from your application, which works in every mode
await writeFile('changes.patch', await simpleGit({ strict: true }).diff(['main...feature']));
```

Calls that don't name an output path, such as `git.diff(['main...feature'])` or
`git.raw('format-patch', '--stdout', 'main..feature')`, are unaffected.

### Allow Environment

New in 4.1.

Environment variables starting with `GIT_`, and those that `git` uses to choose programs (`EDITOR`, `VISUAL`,
`PAGER`, `SSH_ASKPASS`, `PREFIX`), are removed from the environment of the `git` child process unless they are
named in the `allowEnvironment` option. Setting one of them through `.env()` without naming it rejects the task.

```typescript
import { simpleGit } from 'simple-git';

await simpleGit({ allowEnvironment: ['GIT_SSH_COMMAND'] })
   .env({ ...process.env, GIT_SSH_COMMAND: 'ssh -i ./deploy-key' })
   .fetch();
```

From 4.1, naming a variable in `allowEnvironment` is enough to use it. Previously a variable such as
`GIT_SSH_COMMAND` also needed the matching `unsafe.allowUnsafeSshCommand` option.

### Abbreviated Options

New in v4.

While `git` will generally allow the use of non-ambiguous long-form options in a command (for example `--upl`
has enough characters to be unambiguously `--upload-pack`), this can make it a complex or unreliable task to
detect whether the option is intentionally an abbreviation, supplied by mistake or is an option that is valid
for a version of `git` that `simple-git` hasn't been tested with.

```typescript
import {simpleGit } from 'simple-git';

// throws GitConfigurationError[reason=DISALLOWED_ABBREVIATED]
await simpleGit()
   .raw('fetch', '--conf=user.name=me');

// opt in to allowing abbreviated options
await simpleGit({ unsafe: { allowAbbreviatedOptions: true } })
   .raw('fetch', '--conf=user.name=me');
```

### Ambiguous double dash

New in 4.3.1.

`git` reads the arguments after `--` as paths rather than options, unless the `--` is taken as the value of the
option before it: in `git fetch -o -- --upload-pack=...`, `-o` takes `--` as its value and `--upload-pack` is
read as an option. Arguments starting with `-` after a `--` that is written straight after an option are blocked,
unless the option is known not to take a value (for example `rebase -i`) or has an `=` value
(`--message=text`). The arguments are also checked as options, so they still need any other settings they use:

```typescript
import { simpleGit } from 'simple-git';

// throws the GitPluginError for allowAmbiguousDoubleDash
await simpleGit().raw('log', '--oneline', '--', '-file.txt');

// permitted
await simpleGit({ unsafe: { allowAmbiguousDoubleDash: true } }).raw('log', '--oneline', '--', '-file.txt');

// permitted without the option: the "--" follows a non-option argument
await simpleGit().raw('log', '--oneline', 'main', '--', '-file.txt');

// throws the GitPluginError for allowUnsafePack:
// "-o" consumes the "--", so git reads "--upload-pack" as an option
await simpleGit({ unsafe: { allowAmbiguousDoubleDash: true } })
   .raw('fetch', '-o', '--', '--upload-pack=/custom/path');
```

### Argument smells

New in 4.3.1.

Some patterns in the arguments aren't necessarily wrong, but are a common sign of untrusted data being read by
`git` as an option. Each emits a warning (with the code `SIMPLE_GIT_ARGUMENT_SMELL`) the first time it is seen:

- clustered short options, for example `-qc` for `-q -c`
- arguments starting with `-` after the `--` that ends the options
- more than one `--`
- in a `git.cmd` template, an array that isn't after a literal `--`, as the number of arguments depends on its length
- in a `git.cmd` template, an empty value: an empty string, an empty array or an array containing an empty string

In `strict` mode, the two `git.cmd` patterns are rejected.

In `strict` mode, clustered short options are blocked, as a cluster can hide an option that takes a value (the
`-c` in `clone -qc <key=value>`). Write each option separately, or enable `allowClusteredOptions`. Short options
with an attached number, such as `-n5` or `-U3`, are not clusters.

```typescript
import { simpleGit } from 'simple-git';

// throws the GitPluginError for allowClusteredOptions
await simpleGit({ strict: true }).raw('commit', '-am', 'message');

// permitted
await simpleGit({ strict: true }).raw('commit', '-a', '-m', 'message');
await simpleGit({ strict: true, unsafe: { allowClusteredOptions: true } }).raw('commit', '-am', 'message');
```

### For each repo

New in 4.3.1.

`git for-each-repo` runs a git command line in every repository listed in a configuration key. It is blocked unless
`allowUnsafeForEachRepo` is enabled, whether it is run with `git.forEachRepo`, `git.raw` or `git.cmd`. The command it
runs is checked in the same way as a command run directly, so it may need other settings too:

```typescript
import { simpleGit } from 'simple-git';

// throws the GitPluginError for allowUnsafeForEachRepo
await simpleGit().forEachRepo('maintenance.repo', ['maintenance', 'run']);

// permitted
await simpleGit({ unsafe: { allowUnsafeForEachRepo: true } })
   .forEachRepo('maintenance.repo', ['maintenance', 'run']);

// throws the GitPluginError for allowUnsafeSshCommand
await simpleGit({ unsafe: { allowUnsafeForEachRepo: true } })
   .forEachRepo('maintenance.repo', ['-c', 'core.sshCommand=ssh -i key', 'fetch']);
```

`git.cmd` does not accept interpolated values with `for-each-repo`, as each would be part of the command line run
in every repository. Use `git.forEachRepo` to build the command from values.

### Command Binaries

Options that allow supplying the path to executable binaries and writing to configuration options that set the path
to executable binaries are caught as potentially unsafe RCE vectors, enabled through the
`allowUnsafeCommandBinaries` option.

Any other configuration key ending in `.cmd` or `command` is also caught by this option when the
[recommended checks](#recommended-checks) are enabled.

```typescript
import { simpleGit } from 'simple-git';

// common commands throw the GitPluginError for allowUnsafeCommandBinaries
await simpleGit().raw('config', 'trailer.foo.command', '/custom/path');

// catch-all for commands also throw GitPluginError when recommended settings are enabled
await simpleGit({ unsafe: { recommended: true } }).raw('config', 'any.command', '/custom/path');

// opt in to using custom paths to executable binaries
await simpleGit({ unsafe: { allowUnsafeCommandBinaries: true } })
   .raw('config', 'arbitrary.command', '/custom/path');
```

### Custom upload and receive packs

Instead of using the default `git-receive-pack` and `git-upload-pack` binaries to parse incoming and outgoing
data, `git` can be configured to use _any_ arbitrary binary or evaluable script. This applies whether the
binary is set via the `--upload-pack` / `--receive-pack` flags or through per-remote configuration
(`remote.<name>.uploadpack` / `remote.<name>.receivepack`).

The `--exec` option is also blocked for every command other than `git rebase`, as it names the program run on
the remote end of `git push`, `git send-pack`, `git fetch-pack`, `git archive --remote` and `git ls-remote`.
`git rebase --exec` runs a command after each commit instead, and is covered by `allowUnsafeExec`.

```typescript
import { simpleGit } from 'simple-git';

// throws — via flag
await simpleGit()
   .raw('push', '--receive-pack=git-receive-pack-custom');

// throws — via --exec
await simpleGit()
   .raw('ls-remote', '--exec=/custom/upload-pack', 'origin');

// throws — via per-remote configuration
await simpleGit()
   .raw('-c', 'remote.origin.uploadpack=/custom/upload-pack', 'fetch');

// opt in to using custom pack binaries
await simpleGit({ unsafe: { allowUnsafePack: true } })
   .raw('push', '--receive-pack=git-receive-pack-custom');
```

### Overriding allowed protocols

A standard installation of `git` permits `file`, `http` and `ssh` protocols for a remote. A range of
[git remote helpers](https://git-scm.com/docs/gitremote-helpers) other than these default few can be
used by referring to the helper name in the remote protocol - for example the git file descriptor transport
[git-remote-fd](https://git-scm.com/docs/git-remote-fd) would be used in a remote protocol such as:

```
git fetch "fd::<infd>[,<outfd>][/<anything>]"
```

To avoid accidentally triggering a helper transport by passing through unsanitised user input to a function
that expects a remote, the use of `-c protocol.fd.allow=always` (or any variant of protocol permission changes)
will cause `simple-git` to throw unless it has been configured with:

```typescript
import { simpleGit } from 'simple-git';

// throws
await simpleGit()
   .raw('clone', 'ext::git-server-alias foo %G/repo', '-c', 'protocol.ext.allow=always');

// allows calling clone with a helper transport
await simpleGit({ unsafe: { allowUnsafeProtocolOverride: true } })
   .raw('clone', 'ext::git-server-alias foo %G/repo', '-c', 'protocol.ext.allow=always');
```

> *Be advised* helper transports can be used to call arbitrary binaries on the host machine.
> Do not allow them in applications where you are not in control of the input parameters.

### Command aliases

Git allows defining shorthand aliases for any command or external shell script via `alias.*` configuration.
Passing an unsanitised value as an alias target could cause `git` to execute an arbitrary command.

```typescript
import { simpleGit } from 'simple-git';

// throws
await simpleGit()
   .raw('-c', 'alias.ls=!ls -la', 'ls');

// opt in to defining aliases
await simpleGit({ unsafe: { allowUnsafeAlias: true } })
   .raw('-c', 'alias.ls=!ls -la', 'ls');
```

### Credential helpers

Git credential helpers are external binaries or scripts that store and retrieve authentication credentials.
An attacker-controlled `credential.helper` value could direct `git` to run an arbitrary binary with access
to any credentials passed through.

```typescript
import { simpleGit } from 'simple-git';

// throws
await simpleGit()
   .raw('-c', 'credential.helper=/path/to/malicious-script', 'clone', '--', 'https://example.com/repo');

// opt in to using a custom credential helper
await simpleGit({ unsafe: { allowUnsafeCredentialHelper: true } })
   .raw('-c', 'credential.helper=/path/to/custom-helper', 'clone', '--', 'https://example.com/repo');
```

### Ask-pass programs

The `core.askPass` configuration and the `GIT_ASKPASS` / `SSH_ASKPASS` environment variables define an
external binary that `git` will call to prompt for passwords. Controlling this value allows an attacker to
intercept credentials by substituting their own binary.

```typescript
import { simpleGit } from 'simple-git';

// throws — via config flag
await simpleGit()
   .raw('-c', 'core.askPass=/path/to/capture-credentials', 'clone', '--', 'https://example.com/repo');

// throws — via environment variable
await simpleGit()
   .env('GIT_ASKPASS', '/path/to/capture-credentials')
   .clone('https://example.com/repo');

// opt in to setting a custom ask-pass program
await simpleGit({ unsafe: { allowUnsafeAskPass: true } })
   .raw('-c', 'core.askPass=/usr/lib/git-core/git-gui--askpass', 'clone', '--', 'https://example.com/repo');
```

### SSH command

The `core.sshCommand` configuration and the `GIT_SSH` / `GIT_SSH_COMMAND` environment variables define the
binary used by `git` when making SSH connections. An attacker-controlled value could substitute an arbitrary
binary for the SSH transport.

```typescript
import { simpleGit } from 'simple-git';

// throws — via config flag
await simpleGit()
   .raw('-c', 'core.sshCommand=malicious-binary', 'clone', 'git@example.com:repo.git');

// throws — via environment variable
await simpleGit()
   .env('GIT_SSH_COMMAND', 'malicious-binary')
   .clone('git@example.com:repo.git');

// opt in to using a custom SSH binary
await simpleGit({ unsafe: { allowUnsafeSshCommand: true } })
   .env('GIT_SSH_COMMAND', 'ssh -i ~/.ssh/deploy_key')
   .clone('git@example.com:repo.git');
```

### Git proxy command

The `core.gitProxy` configuration and `GIT_PROXY_COMMAND` environment variable define a command to be
executed as a proxy for the `git://` transport. Passing an attacker-controlled value here can result in
arbitrary command execution on each remote operation.

```typescript
import { simpleGit } from 'simple-git';

// throws — via config flag
await simpleGit()
   .raw('-c', 'core.gitProxy=malicious-binary', 'fetch');

// throws — via environment variable
await simpleGit()
   .env('GIT_PROXY_COMMAND', 'malicious-binary')
   .fetch();

// opt in to using a custom git proxy
await simpleGit({ unsafe: { allowUnsafeGitProxy: true } })
   .env('GIT_PROXY_COMMAND', 'socks5proxywrapper')
   .fetch();
```

### Text editor

The `core.editor` and `sequence.editor` configurations and the `EDITOR` / `GIT_EDITOR` / `GIT_SEQUENCE_EDITOR`
environment variables define the text editor binary that `git` will open for interactive operations.
`core.editor` is used for commit messages and similar prompts; `sequence.editor` and `GIT_SEQUENCE_EDITOR`
are used specifically for the interactive rebase todo list. A malicious value in any of these can substitute
an arbitrary binary.

```typescript
import { simpleGit } from 'simple-git';

// throws — general editor via config
await simpleGit()
   .raw('-c', 'core.editor=malicious-binary', 'commit', '--amend');

// throws — rebase sequence editor via config
await simpleGit()
   .raw('-c', 'sequence.editor=malicious-binary', 'rebase', '-i', 'HEAD~3');

// throws — via environment variable
await simpleGit()
   .env('GIT_SEQUENCE_EDITOR', 'malicious-binary')
   .raw('rebase', '-i', 'HEAD~3');

// opt in to using a custom editor
await simpleGit({ unsafe: { allowUnsafeEditor: true } })
   .env('GIT_EDITOR', '/usr/bin/nano')
   .raw('commit', '--amend');
```

### Pager

The `core.pager` configuration and the `GIT_PAGER` / `PAGER` environment variables control the binary used
to page output from `git` commands. Substituting a malicious binary here provides an execution path that
runs for any paged output.

The `interactive.diffFilter` configuration is a shell command that `git add -p` (and the other `--patch`
commands such as `checkout -p`, `reset -p` and `stash -p`) pipes its coloured diff through before showing it.
It runs before the first prompt, so is blocked under the same option.

```typescript
import { simpleGit } from 'simple-git';

// throws — via config flag
await simpleGit()
   .raw('-c', 'core.pager=malicious-binary', 'log');

// throws — via environment variable
await simpleGit()
   .env('GIT_PAGER', 'malicious-binary')
   .log();

// throws — diff filter for interactive patch commands
await simpleGit()
   .raw('-c', 'color.ui=always', '-c', 'interactive.diffFilter=malicious-binary', 'add', '-p');

// preferred - permit only the keys used
await simpleGit({ allowConfig: ['interactive.diffFilter'] })
   .raw('-c', 'interactive.diffFilter=delta --color-only', 'add', '-p');

// opt in to using a custom pager
await simpleGit({ unsafe: { allowUnsafePager: true } })
   .env('GIT_PAGER', 'less -R')
   .log();
```

### Hooks path

The `core.hooksPath` configuration redirects `git` to load its event hooks from a location other than the
default `.git/hooks` directory. Controlling this path allows an attacker to cause arbitrary scripts to be
run automatically on standard git operations such as `commit` and `merge`.

```typescript
import { simpleGit } from 'simple-git';

// throws
await simpleGit()
   .raw('-c', 'core.hooksPath=/attacker/controlled/hooks', 'commit', '-m', 'message');

// opt in to using a custom hooks path
await simpleGit({ unsafe: { allowUnsafeHooksPath: true } })
   .raw('-c', 'core.hooksPath=/custom/shared/hooks', 'commit', '-m', 'message');
```

### Template directory

The `init.templateDir` configuration, `--template` flag, and `GIT_TEMPLATE_DIR` environment variable
define a directory whose contents are copied into a newly initialised `.git` directory. An attacker-controlled
template directory can plant hooks or configuration into every repository initialised by the process.

```typescript
import { simpleGit } from 'simple-git';

// throws — via config flag
await simpleGit()
   .raw('-c', 'init.templateDir=/attacker/controlled/template', 'init', 'new-repo');

// throws — via flag
await simpleGit()
   .raw('init', '--template=/attacker/controlled/template', 'new-repo');

// throws — via environment variable
await simpleGit()
   .env('GIT_TEMPLATE_DIR', '/attacker/controlled/template')
   .init('new-repo');

// opt in to using a custom template directory
await simpleGit({ unsafe: { allowUnsafeTemplateDir: true } })
   .raw('init', '--template=/custom/template', 'new-repo');
```

### External diff tool

The `diff.external` configuration, per-driver `diff.<driver>.command`, per-tool `difftool.<tool>.cmd` /
`difftool.<tool>.path`, and `GIT_EXTERNAL_DIFF` environment variable define an external binary that `git` calls to
generate or show diffs. Substituting an attacker-controlled
binary gives it read access to every file involved in a diff operation.

```typescript
import { simpleGit } from 'simple-git';

// throws — global external diff via config
await simpleGit()
   .raw('-c', 'diff.external=malicious-diff-tool', 'diff');

// throws — per-driver diff command via config
await simpleGit()
   .raw('-c', 'diff.pdf.command=malicious-diff-tool', 'diff', 'document.pdf');

// throws — via environment variable
await simpleGit()
   .env('GIT_EXTERNAL_DIFF', 'malicious-diff-tool')
   .diff();

// opt in to using a custom diff tool
await simpleGit({ unsafe: { allowUnsafeDiffExternal: true } })
   .env('GIT_EXTERNAL_DIFF', '/usr/local/bin/my-diff-tool')
   .diff();
```

### Diff text conversion

The `diff.textconv` configuration (set per driver via `diff.<driver>.textconv`) defines a binary that converts
file content to text before generating a diff. This binary is called automatically whenever git diffs a file
with a matching driver and has read access to the file's content.

```typescript
import { simpleGit } from 'simple-git';

// throws
await simpleGit()
   .raw('-c', 'diff.pdf.textconv=malicious-converter', 'diff', 'document.pdf');

// opt in to using a custom text converter
await simpleGit({ unsafe: { allowUnsafeDiffTextConv: true } })
   .raw('-c', 'diff.pdf.textconv=pdftotext', 'diff', 'document.pdf');
```

### Filter operations

The `filter.<driver>.clean`, `filter.<driver>.smudge`, and `filter.<driver>.process` configuration values
define binaries that transform file content when staging (`clean`), checking out (`smudge`), or via a
persistent long-running process (`process`). Controlling any of these values allows an attacker to read or
modify every file that passes through the filter.

```typescript
import { simpleGit } from 'simple-git';

// throws — clean filter
await simpleGit()
   .raw('-c', 'filter.lfs.clean=malicious-binary', 'add', '.');

// throws — smudge filter
await simpleGit()
   .raw('-c', 'filter.lfs.smudge=malicious-binary', 'checkout', 'main');

// throws — long-running process filter
await simpleGit()
   .raw('-c', 'filter.lfs.process=malicious-binary', 'checkout', 'main');

// opt in to using custom filter binaries
await simpleGit({ unsafe: { allowUnsafeFilter: true } })
   .raw('-c', 'filter.lfs.clean=git-lfs clean -- %f', '-c', 'filter.lfs.smudge=git-lfs smudge -- %f', 'checkout', 'main');
```

### File system monitor

The `core.fsmonitor` configuration specifies an external binary that `git` uses to track file system changes.
This binary is invoked automatically in the background during many common operations, making it a persistent
execution path if an attacker can control the value.

```typescript
import { simpleGit } from 'simple-git';

// throws
await simpleGit()
   .raw('-c', 'core.fsmonitor=malicious-monitor', 'status');

// opt in to using a custom file system monitor
await simpleGit({ unsafe: { allowUnsafeFsMonitor: true } })
   .raw('-c', 'core.fsmonitor=true', 'status');
```

### GPG signing program

The `gpg.program` configuration defines the binary used to sign commits and tags. Per-format variants
`gpg.ssh.program` and `gpg.x509.program` select the signing binary for SSH and X.509 signatures
respectively. All three are matched by a single block on `gpg.*.program`. Controlling any of these values
allows an attacker to run an arbitrary binary whenever a signed commit or tag is created.

```typescript
import { simpleGit } from 'simple-git';

// throws — default GPG program
await simpleGit()
   .raw('-c', 'gpg.program=malicious-binary', 'commit', '-S', '-m', 'signed commit');

// throws — SSH signing program
await simpleGit()
   .raw('-c', 'gpg.ssh.program=malicious-binary', 'commit', '-S', '-m', 'signed commit');

// opt in to using a custom GPG binary
await simpleGit({ unsafe: { allowUnsafeGpgProgram: true } })
   .raw('-c', 'gpg.program=/usr/local/bin/gpg2', 'commit', '-S', '-m', 'signed commit');
```

### Signature trust

Verifying signatures (`git verify-commit`, `git verify-tag`, `git log --show-signature`,
`git merge --verify-signatures` etc.) depends on which keys `git` trusts:

- `gpg.ssh.allowedSignersFile` names the file of SSH keys trusted to sign, so pointing it at an attacker's
  file makes their signatures pass verification
- `gpg.ssh.revocationFile` names the file of revoked SSH keys, so pointing it at an empty file stops revoked
  keys being rejected
- `gpg.minTrustLevel` sets the trust an OpenPGP key needs, so lowering it accepts signatures from untrusted keys

These are blocked unless named in `allowConfig`, or the deprecated `allowUnsafeSignatureTrust` option is
enabled. Choosing the signing format with `gpg.format` and turning signing on with `commit.gpgSign` /
`tag.gpgSign` are not blocked, as neither changes the program that is run or which signatures are trusted.

```typescript
import { simpleGit } from 'simple-git';

// throws — trusts the keys in an attacker supplied file
await simpleGit()
   .raw('-c', 'gpg.ssh.allowedSignersFile=/tmp/attacker-signers', 'verify-commit', 'HEAD');

// preferred - permit only the keys used
await simpleGit({ allowConfig: ['gpg.ssh.allowedSignersFile'] })
   .raw('-c', 'gpg.ssh.allowedSignersFile=./.allowed-signers', 'verify-commit', 'HEAD');

// deprecated - opt in to every signature trust key
await simpleGit({ unsafe: { allowUnsafeSignatureTrust: true } })
   .raw('-c', 'gpg.minTrustLevel=marginal', 'verify-commit', 'HEAD');
```

### Merge drivers

The `merge.driver`, `mergetool.cmd`, and `mergetool.path` configurations define external binaries used to
resolve merge conflicts. Controlling any of these values allows an attacker to run arbitrary code whenever
a merge conflict occurs.

```typescript
import { simpleGit } from 'simple-git';

// throws — custom merge driver
await simpleGit()
   .raw('-c', 'merge.union.driver=malicious-merger %O %A %B', 'merge', 'feature-branch');

// throws — merge tool command
await simpleGit()
   .raw('-c', 'mergetool.custom.cmd=malicious-binary $MERGED', 'mergetool');

// opt in to using custom merge drivers
await simpleGit({ unsafe: { allowUnsafeMergeDriver: true } })
   .raw('-c', 'mergetool.vimdiff.path=/usr/bin/vim', 'mergetool');
```

### Configuration paths

The `GIT_CONFIG_GLOBAL`, `GIT_CONFIG_SYSTEM`, `GIT_CONFIG` and `PREFIX` environment variables override the
paths `git` uses to locate its configuration files, as do the `--git-dir`, `--work-tree` and `-C` global
options. Controlling any of these paths allows an attacker to supply an entirely malicious git configuration
- including settings that enable further command-execution vectors - by naming a directory rather than by
supplying a value `simple-git` can inspect. The configuration file itself need not be executable.

Used without a value, `--git-dir` and `--work-tree` report the paths `git` resolved rather than setting them,
so `git.checkIsRepo(CheckRepoActions.IS_REPO_ROOT)` and the equivalent `git.raw('rev-parse', '--git-dir')`
are unaffected.

```typescript
import { simpleGit } from 'simple-git';

// throws
await simpleGit()
   .env('GIT_CONFIG_GLOBAL', '/attacker/controlled/gitconfig')
   .clone('https://example.com/repo');

// throws - git reads the configuration of whichever repository the path names
await simpleGit()
   .raw('--git-dir=/attacker/controlled/repo', 'ls-remote', 'https://example.com/repo.git');

// throws - `git` discovers, and reads the configuration of, a repository in that directory
await simpleGit().raw('-C', '/attacker/controlled/checkout', 'ls-remote', 'https://example.com/repo.git');

// opt in to overriding git configuration paths
await simpleGit({ unsafe: { allowUnsafeConfigPaths: true } })
   .env('GIT_CONFIG_GLOBAL', '/custom/global/gitconfig')
   .clone('https://example.com/repo');
```

`git` reads global configuration from `$HOME/.gitconfig` and `$XDG_CONFIG_HOME/git/config`, so overriding `HOME` and
`XDG_CONFIG_HOME` through `.env()` are blocked. For ease of use, setting either of these to the same value as present
in the outer `process.env` will be passed through unchanged, which allows them to persist when spreading
an environment such as `.env({ ...process.env, GIT_SSH_COMMAND: '...' })`. When present in the parent process environment
they will not be stripped like other `git` impacting environment variables would.

```typescript
// throws - git reads /attacker/controlled/.gitconfig as the global configuration
await simpleGit()
   .env({ ...process.env, HOME: '/attacker/controlled' })
   .status();

// permit a different HOME, for example to isolate tests from the user's own configuration
await simpleGit({ allowEnvironment: ['HOME'] })
   .env({ ...process.env, HOME: '/tmp/isolated-home' })
   .status();
```

### Git executable path

The `--exec-path` option and `GIT_EXEC_PATH` environment variable name the directory `git` loads its
built-in commands and remote helpers from. An attacker-named directory containing, for example, a
`git-remote-https` executable has that file run in place of git's own helper - reached by any operation
using an `https://` url, including `git.clone`.

```typescript
import { simpleGit } from 'simple-git';

// throws
await simpleGit()
   .raw('--exec-path=/attacker/controlled/bin', 'ls-remote', 'https://example.com/repo.git');

// opt in to overriding the git executable path
await simpleGit({ unsafe: { allowUnsafeExec: true } })
   .raw('--exec-path=/opt/custom/libexec/git-core', 'ls-remote', 'https://example.com/repo.git');
```

The `allowUnsafeExec` category also applies to options and configuration that run their value as a shell command:

- `--exec` or `-x` when rebasing
- the `--setup`, `--env-filter`, `--tree-filter`, `--index-filter`, `--parent-filter`, `--msg-filter`,
  `--commit-filter` and `--tag-name-filter` options of `git filter-branch`
- the `--to-cmd`, `--cc-cmd`, `--header-cmd` and `--sendmail-cmd` options of `git send-email`
- the `-x` / `--extcmd` options of `git difftool`
- the `gc.recentObjectsHook` configuration key, run by `git gc` and `git repack` while pruning
- `git bisect run <cmd>`, which runs the command on each commit tested
- `git bisect view <cmd>` and `git bisect visualize <cmd>`, which run a git command in place of `git log`. They don't
  need `allowUnsafeExec` without a command, or with options for `git log` such as `git bisect view --stat`
- `git submodule foreach <cmd>`, which runs the command in each submodule

`git send-email` reads its options with Perl's `Getopt::Long` rather than `git`'s own option parser, so it accepts
abbreviations even when [abbreviated options](#abbreviated-options) are disabled. Abbreviated forms of its options
(for example `--to-cm` for `--to-cmd`) are covered in the same way as the full names.

```typescript
// throws
await simpleGit().raw('filter-branch', '--tree-filter', 'malicious-binary', '--', '--all');
await simpleGit().raw('send-email', '--to-cmd=malicious-binary', '--dry-run', 'HEAD^');
await simpleGit().raw('difftool', '--extcmd=malicious-binary', 'HEAD');

// opt in to running filter-branch commands
await simpleGit({ unsafe: { allowUnsafeExec: true } })
   .raw('filter-branch', '--tree-filter', 'rm -f secrets.txt', '--', '--all');
```

### Environment-based configuration

Git supports injecting configuration values at runtime through a set of numbered environment variables:
`GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_n`, and `GIT_CONFIG_VALUE_n`. When `GIT_CONFIG_COUNT` is set to `N`,
git reads `N` key/value pairs from the corresponding environment variables and treats them as the highest
priority configuration. Because this mechanism can set any configuration value, the injected keys are
subject to the same block-listing checks as values passed via `-c` flags.

```typescript
import { simpleGit } from 'simple-git';

// throws — GIT_CONFIG_COUNT triggers the check; the injected key is also evaluated
await simpleGit()
   .env({
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'core.hooksPath',
      GIT_CONFIG_VALUE_0: '/attacker/hooks',
   })
   .commit('message');

// opt in to using environment-based configuration injection
await simpleGit({ unsafe: { allowUnsafeConfigEnvCount: true } })
   .env({
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'user.email',
      GIT_CONFIG_VALUE_0: 'ci-bot@example.com',
   })
   .commit('CI build commit');
```

### Config section rename

`git config --rename-section <old> <new>` (or `git config rename-section <old> <new>` in git 2.46 and later)
moves every key in a section to a new section name. The keys were written before the rename, so their values
can't be checked as part of it: keys written under a harmless looking name such as `foo.fsmonitor` become
`core.fsmonitor` when `foo` is renamed to `core`.

Renaming a section is blocked unless the `allowUnsafeConfigRename` option is enabled. Naming the section in
`allowConfig` does not permit the rename. Removing a section with `--remove-section` is not blocked.

```typescript
import { simpleGit } from 'simple-git';

// throws — renames foo.fsmonitor to core.fsmonitor
await simpleGit()
   .raw('config', '--rename-section', 'foo', 'core');

// opt in to renaming config sections
await simpleGit({ unsafe: { allowUnsafeConfigRename: true } })
   .raw('config', '--rename-section', 'old-alias', 'new-alias');
```

### Config file inclusion

The `include.path` configuration directive instructs `git` to load an additional configuration file and
treat its contents as part of the current configuration. An attacker-controlled path can direct `git` to
load a malicious config that overrides any setting, including those that enable further command-execution
vectors such as `core.hooksPath` or `core.sshCommand`.

```typescript
import { simpleGit } from 'simple-git';

// throws
await simpleGit()
   .raw('-c', 'include.path=/attacker/controlled/config', 'status');

// opt in to loading external config files
await simpleGit({ unsafe: { allowUnsafeInclude: true } })
   .raw('-c', 'include.path=/shared/team.gitconfig', 'status');
```

### Submodule update strategy

The `submodule.<name>.update` configuration controls how `git submodule update` refreshes each submodule.
When the value is prefixed with `!`, git treats the remainder as a shell command and executes it directly,
providing an arbitrary code-execution path that triggers on every submodule update.

```typescript
import { simpleGit } from 'simple-git';

// throws — shell command as update strategy
await simpleGit()
   .raw('-c', 'submodule.evil.update=!malicious-binary', 'submodule', 'update');

// opt in to using a custom submodule update strategy
await simpleGit({ unsafe: { allowUnsafeSubmodule: true } })
   .raw('-c', 'submodule.vendor.update=!custom-update-script', 'submodule', 'update');
```

### URL rewriting

The `url.<base>.insteadOf` configuration silently rewrites any URL that begins with the given base before
`git` makes a network connection. An attacker-controlled rewrite rule can redirect operations to an
arbitrary host, intercepting credentials sent over the original transport or substituting malicious
repository content.

```typescript
import { simpleGit } from 'simple-git';

// throws — redirects github.com traffic to an attacker host
await simpleGit()
   .raw('-c', 'url.https://evil.example.com.insteadOf=https://github.com', 'clone', 'https://github.com/org/repo');

// opt in to using URL rewriting
await simpleGit({ unsafe: { allowUnsafeUrlRewrite: true } })
   .raw('-c', 'url.git://internal.mirror.insteadOf=https://github.com', 'clone', 'https://github.com/org/repo');
```

### Send email

`git send-email` reads a number of `sendemail.*` keys, each of which can also be set per-identity as
`sendemail.<identity>.*`, that run commands, read files or weaken TLS:

- `sendemail.sendmailCmd`, `sendemail.toCmd`, `sendemail.ccCmd` and `sendemail.headerCmd` are run as shell commands
- `sendemail.smtpServer` is run as a sendmail-like program when it is an absolute path, with
  `sendemail.smtpServerOption` passed to it as arguments
- `sendemail.smtpSSLCertPath` turns off certificate verification when set to an empty string
- `sendemail.smtpSSLClientCert`, `sendemail.smtpSSLClientKey`, `sendemail.aliasesFile` and
  `sendemail.mailmap.file` name files for `git send-email` to read

`git send-email` can also hand patches to `git imap-send`, which reads:

- `imap.tunnel`, run as a shell command in place of connecting to the IMAP server
- `imap.host`, the server patches (and any `imap.user` / `imap.pass` credentials) are sent to
- `imap.sslVerify`, which turns off certificate verification when `false`

All of these are blocked unless the specific keys are named in `allowConfig`, or the deprecated
`allowUnsafeSendEmailConfig` option is enabled.

The matching command line options (`--to-cmd`, `--cc-cmd`, `--header-cmd` and `--sendmail-cmd`) are covered by
[`allowUnsafeExec`](#git-executable-path).

```typescript
import { simpleGit } from 'simple-git';

// throws — runs an arbitrary command to build the recipient list
await simpleGit()
   .raw('-c', 'sendemail.toCmd=malicious-binary', 'send-email', '--dry-run', 'HEAD^');

// preferred - permit only the keys used
await simpleGit({ allowConfig: ['sendemail.smtpServer'] })
   .raw('-c', 'sendemail.smtpServer=/usr/sbin/sendmail', 'send-email', 'HEAD^');

// deprecated - opt in to every unsafe sendemail key
await simpleGit({ unsafe: { allowUnsafeSendEmailConfig: true } })
   .raw('-c', 'sendemail.toCmd=./scripts/get-maintainers', 'send-email', 'HEAD^');
```

### Web server

`git instaweb` starts the web server named in `instaweb.httpd`, loads apache modules from
`instaweb.modulePath` and runs the gitweb CGI script from `instaweb.gitwebDir`. Controlling any of these
allows an attacker to run arbitrary code. They are blocked unless named in `allowConfig`, or the deprecated
`allowUnsafeWebServerConfig` option is enabled.

```typescript
import { simpleGit } from 'simple-git';

// throws — custom web server binary
await simpleGit()
   .raw('-c', 'instaweb.httpd=malicious-binary', 'instaweb', '--start');

// preferred - permit only the keys used
await simpleGit({ allowConfig: ['instaweb.httpd'] })
   .raw('-c', 'instaweb.httpd=apache2', 'instaweb', '--start');

// deprecated - opt in to every unsafe instaweb key
await simpleGit({ unsafe: { allowUnsafeWebServerConfig: true } })
   .raw('-c', 'instaweb.httpd=apache2', '-c', 'instaweb.modulePath=/usr/lib/apache2/modules', 'instaweb', '--start');
```

### Browser and man page viewer

`git help --web` and `git instaweb` open a web browser, and `git help --man` opens a man page viewer. For a
known tool name, `browser.<tool>.path` and `man.<tool>.path` replace the program that is run. For a custom
tool name, `browser.<tool>.cmd` and `man.<tool>.cmd` set the shell command that is run. Controlling any of
these allows an attacker to run arbitrary code. They are blocked unless named in `allowConfig`, or the
deprecated `allowUnsafeBrowser` option is enabled.

Choosing which tool to use (`web.browser`, `help.browser`, `instaweb.browser` and `man.viewer`) is not blocked.

```typescript
import { simpleGit } from 'simple-git';

// throws — replaces the program run as firefox
await simpleGit()
   .raw('-c', 'browser.firefox.path=malicious-binary', 'help', '--web', 'log');

// preferred - permit only the keys used
await simpleGit({ allowConfig: ['browser.firefox.path'] })
   .raw('-c', 'browser.firefox.path=/opt/firefox/firefox', 'help', '--web', 'log');

// deprecated - opt in to every browser and man page viewer key
await simpleGit({ unsafe: { allowUnsafeBrowser: true } })
   .raw('-c', 'man.custom.cmd=custom-viewer', '-c', 'man.viewer=custom', 'help', '--man', 'log');
```
