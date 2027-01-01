# @simple-git/argv-parser

## 3.1.4

### Patch Changes

- 7603624: Arguments starting with `-` after a `--` that is written straight after an option are blocked unless
  `unsafe.allowAmbiguousDoubleDash` is enabled, as the option may take the `--` as its value and `git` would then read
  them as options. For example `git.raw('fetch', '-o', '--', value)`. Options known not to take a value, and options
  with an `=` value, are not affected. The arguments are also checked as options, so they still need any other
  settings they use.
  
  `parseArgv` reports `smells`, patterns that can be a sign of untrusted data: clustered short options (`-qc`),
  arguments starting with `-` after `--`, and more than one `--`. simple-git emits a warning with the code
  `SIMPLE_GIT_ARGUMENT_SMELL` the first time each is seen. In `strict` mode clustered short options are blocked unless
  `unsafe.allowClusteredOptions` is enabled.
  
  `git.cmd` requires the configuration key to be written literally after a clustered `-c` on `clone`
  (``git.cmd`clone -qc ${setting}` `` is rejected as ``git.cmd`clone -c ${setting}` `` already was).
- 773f8cc: `git for-each-repo` now needs the new `unsafe.allowUnsafeForEachRepo` option, as it runs a git command line in
  every repository listed in a configuration key. The command it runs is checked in the same way as a command run
  directly, so it may need other settings too, and `parseArgv` reports its configuration, vulnerabilities and smells
  as part of the result.
  
  The new `git.forEachRepo(key, args)` runs `git for-each-repo --config=<key> -- <args>`. `git.cmd` no longer accepts
  interpolated values with `for-each-repo`, use `git.forEachRepo` to build the command from values.
- 1408b09: `git.cmd` treats more templates as possibly ending with an option that takes the literal `--` as its value, and
  rejects a value starting with `-` after that `--`:
  
  - an option written after another option, for example ``git.cmd`fetch --prune -o -- ${value}` ``
  - an option followed by an empty array, which adds no argument, for example ``git.cmd`fetch -o ${[]} -- ${value}` ``
  
  `remote update`, `subtree add` and `subtree pull` are recognised with options before the sub-command word, for
  example ``git.cmd`remote --verbose update -- ${value}` `` and ``git.cmd`subtree -P vendor add -- ${value} main` ``,
  so a value after the `--` that `git fetch` would read as an option is rejected.
  
  `subtree push` passes the arguments after `--` to `git push`, so a value there that starts with `-` is rejected in the
  same way, for example ``git.cmd`subtree push --prefix=vendor -- ${value} main` ``.
  
  `forwardsPathsTo` is exported from `@simple-git/argv-parser`, it returns the name of the `git` command that receives the
  arguments after `--`.
- 6050677: `pathspec()` values are analysed where `git` receives them, after the `--`, rather than where they were written:
  
  - `parseArgv` reads the options that follow a `pathspec()` as options, and an option written before a `pathspec()`
    as taking the `--` that is placed in front of it. `paths` lists what `git` reads as paths.
  - `git.cmd` treats an option written before a `pathspec()` value as possibly taking the `--` that follows, as
    it already did when nothing came between them.
  - The new `suffixPaths(tokens)` export returns the argument list as `git` receives it. simple-git uses it to move
    `pathspec()` values.
  - Arguments that aren't strings, such as numbers, are converted to strings.
- 1b32fa0: `git.cmd` detects arrays that aren't after a literal `--` that ends the options, and empty values: an empty string, an
  empty array or an array containing an empty string. The first time each is seen it emits a warning with the code
  `SIMPLE_GIT_ARGUMENT_SMELL`. With `strict: true` they are rejected.
  
  `parseTemplate` is exported from `@simple-git/argv-parser`, it returns the same `argv` as `templateArgv` with a list of
  the `smells` found in the template.
- 18ba1ff: `git bisect run <cmd>` and `git submodule foreach <cmd>` run the command named in their arguments, so they now
  should trigger the `unsafe.allowUnsafeExec` setting for both `git.raw` and `git.cmd`.
  
  `git bisect view <cmd>` and `git bisect visualize <cmd>` run a git command in place of `git log`, so need it as well.

## 3.1.3

### Patch Changes

- 5cf504f: `git.cmd` now checks for remote helper transports (`ext::...`, `fd::...`) where `git` may read a value as a
  repository, and only there:
  
  - Values that literal text joins into a transport are rejected, for example ``git.cmd`ls-remote ${host}:${path}` ``
    with `host = 'fd'` and `path = ':0'`. Each value was already checked on its own.
  - Sub-commands that only work with the local repository (`commit`, `log`, `grep`, `show`, `add`, `tag` and others)
    now accept values containing `::`, so a commit message, grep pattern or file name such as `Parser::parse` no
    longer needs `git.raw()`. Sub-commands that can read a repository (`clone`, `fetch`, `push`, `remote`,
    `submodule`, `config`, ...), global options, and any sub-command not known to be local are still checked.
  
  A remote helper written entirely in the template's literal text is still permitted.
  
  Thanks to @0xE2E for reporting this.

## 3.1.2

### Patch Changes

- ace2e96: `git subtree add` and `git subtree pull` run `git fetch` with their `<repository>` argument, in the
  same way as `git pull` and `git remote update`. Values after `--`, and `pathspec()` values, that start
  with `-` are now rejected for these sub-commands, and when passed through trusted inputs such as
  `git.raw()` they are analysed by the unsafe actions checks as the options `git fetch` would read them as.

## 3.1.1

### Patch Changes

- 4bbbf1b: `git.cmd` and `pathspec()` values can no longer be read by `git` as options in two cases:

  - `git pull` and `git remote update` pass the arguments after `--` to the `git fetch` they run without a `--` of their
    own. Values starting with `-` after `--`, and `pathspec()` values starting with `-`, are now rejected for these
    commands, and when used through trusted inputs such as `git.raw()` they are analysed by the unsafe actions checks
    as options.
  - A literal `--` in a `git.cmd` template only ends the options when `git` can't read it as the value of the option
    before it (for example `commit -m -- ${value}` uses `--` as the commit message). Otherwise values starting with `-`
    are rejected after it.

  `forwardsPathsAsOptions` is exported from `@simple-git/argv-parser`.

## 3.1.0

### Minor Changes

- e29548c: The unsafe actions checks now cover more of the options and configuration that make `git` run another program,
  each requiring `allowUnsafeExec`:

  - the `--to-cmd`, `--cc-cmd`, `--header-cmd` and `--sendmail-cmd` options of `git send-email`
  - the `-x` / `--extcmd` options of `git difftool`
  - the `gc.recentObjectsHook` configuration key

  Abbreviated forms of the `send-email` options (for example `--to-cm`) are covered in the same way, as `git send-email`
  reads its options with Perl's `Getopt::Long` and so isn't covered by the abbreviated options protection. When the recommended checks are enabled
  (`unsafe.recommended: true` or `strict: true`), configuration keys ending in `hook` are also caught by the
  catch-all rules under `allowUnsafeCommandBinaries`, alongside keys ending in `.cmd` or `command`.

- 9688ea1: `-c` is now parsed per sub-command. It takes a `key=value` configuration value in the global position and takes
  a value for the sub-commands that define it that way (`clone`, `commit`, `switch` and `notes`). For every other
  sub-command it is a plain switch, matching `git`: `grep -c` is `--count`, `log -c` / `diff -c` / `show -c`
  select the combined diff format and `ls-files -c` is `--cached`.

  The token after a switch `-c` keeps its own meaning, so an option that follows it is analysed by the unsafe
  actions checks in the same way as anywhere else in the command. When that token reads as `key=value` it is
  also still reported as an inline configuration write.

- 1476c27: When the recommended checks are enabled (`unsafe.recommended: true` or `strict: true`), options that write their
  output to a path named in the command require the new `unsafe.allowUnsafeOutputPath` option: `--output=<file>` on
  `diff`-family commands, `format-patch` and `archive`, `format-patch -o` / `--output-directory` and `archive -o`.
  With the default settings these options work as before, and calls that don't name an output path are unaffected.

  `preventFlagBuilder` rules in `@simple-git/argv-parser` can now report at the `recommended` level.

## 3.0.0

### Major Changes

- df13aeb: Remove the `vulnerabilityCheck` export, use `parseArgv(...tokens).vulnerabilities` and `parseEnv(env).vulnerabilities`
  instead. Each vulnerability now also carries the `configKey` or `envKey` that triggered it.

### Minor Changes

- df13aeb: Add the `allowConfig` and `strict` options. Configuration keys outside the built-in list of known-safe keys
  (`SAFE_CONFIG_KEYS`) and the keys named in `allowConfig` now emit a one-off `SIMPLE_GIT_UNLISTED_CONFIG` warning,
  or are rejected when `strict: true` is set. Known-unsafe keys can now be permitted individually through
  `allowConfig`, and environment variables through `allowEnvironment`, deprecating the `unsafe.allowUnsafe*` options
  that only covered configuration keys or environment variables (they continue to work as before).
- a996f0f: Thanks to @manus-pi and @eliteaja11-dev for submitting CVE proposals that contributed to these changes.

  When the recommended checks are enabled (with `unsafe.recommended: true` or `strict: true`), `HOME` and `XDG_CONFIG_HOME`
  supplied through `.env()` with a value other than the one in `process.env` require `allowUnsafeConfigPaths`
  (or naming them in `allowEnvironment`), as `git` reads the global configuration from `$HOME/.gitconfig` and
  `$XDG_CONFIG_HOME/git/config` in the same way as `GIT_CONFIG_GLOBAL`. Passing the inherited value through is unaffected,
  and neither is removed from the inherited environment.

  `parseEnv` accepts the inherited environment as an optional second argument, used to compare `HOME` and
  `XDG_CONFIG_HOME` against.

  `isGuardedEnvKey` is now exported from `@simple-git/argv-parser`, identifying the environment variables
  (`GIT_*` and the others `git` reads, such as `EDITOR` and `PAGER`) that `simple-git` removes from an inherited
  environment.

- c8ee6bb: Vulnerability reports:

  With thanks to @manus-pi, @manus-use, @ba-am, @mspiq, @hoseinenddev, @freyesperales, @dalberrt,
  @zer0d4y5, @gamster01, @humaneBicycle, @Hama1cco, @eliteaja11-dev, @Cone-Tester, @Figo5, @MalwareEZ,
  @zachariah-mithani, @shaswata56, @Akokonunes for submitting CVE proposals that contributed to these changes.

  - closing the loop on any configuration setting ending with `.cmd` or `command` under the catch-all
    `allowUnsafeCommandBinaries` setting (only enforced with the new `unsafe.recommended` option, or
    `strict`), and blocking `gpg.ssh.defaultKeyCommand` under `allowUnsafeGpgProgram`.
  - `allowUnsafePager` will now catch setting a custom binary in `git grep --open-files-in-pager`.
  - `allowUnsafePager` now also covers `interactive.diffFilter`, the shell command that `git add -p` and the other `--patch` commands pipe their diff through.
  - new (deprecated on arrival, prefer `allowConfig`) `allowUnsafeSendEmailConfig` option covering the `sendemail.*` keys that `git send-email` runs as commands, reads as files or uses to turn off certificate verification (`sendmailCmd`, `toCmd`, `ccCmd`, `headerCmd`, `smtpServer`, `smtpServerOption`, `smtpSSLCertPath`, `smtpSSLClientCert`, `smtpSSLClientKey`, `aliasesFile` and `mailmap.file`, including their per-identity `sendemail.<identity>.*` variants), and the `imap.tunnel`, `imap.host` and `imap.sslVerify` keys used by `git imap-send`.
  - new (deprecated on arrival, prefer `allowConfig`) `allowUnsafeWebServerConfig` option covering the `instaweb.httpd`, `instaweb.modulePath` and `instaweb.gitwebDir` keys used by `git instaweb`.
  - new (deprecated on arrival, prefer `allowConfig`) `allowUnsafeBrowser` option covering the `browser.<tool>.path`, `browser.<tool>.cmd`, `man.<tool>.path` and `man.<tool>.cmd` keys used by `git help` and `git instaweb` to open a browser or man page viewer. `browser.<tool>.cmd` and `man.<tool>.cmd` were previously covered by `allowUnsafeCommandBinaries`.
  - new (deprecated on arrival, prefer `allowConfig`) `allowUnsafeSignatureTrust` option covering `gpg.ssh.allowedSignersFile`, `gpg.ssh.revocationFile` and `gpg.minTrustLevel`, which decide which signatures pass verification.
  - `allowUnsafePack` now blocks `--exec` for every command other than `rebase`, as it names the remote program for `push`, `send-pack`, `fetch-pack`, `archive --remote` and `ls-remote` (previously only `push`).
  - new `allowUnsafeConfigRename` option blocking `git config --rename-section` / `git config rename-section`, which could move keys written under a harmless section name (eg: `foo.fsmonitor`) into one that runs commands (`core.fsmonitor`).
  - `allowUnsafeExec` now also covers the `git filter-branch` options that run a shell command: `--setup`, `--env-filter`, `--tree-filter`, `--index-filter`, `--parent-filter`, `--msg-filter`, `--commit-filter` and `--tag-name-filter`.
  - `allowUnsafeDiffExternal` now also covers `difftool.<tool>.path`, matching `mergetool.<tool>.path` under `allowUnsafeMergeDriver`.

- df13aeb: Add `templateArgv`, `isTemplateStringsArray`, `remoteUrl` and `refName` for building a `git` argv from a tagged
  template literal, where every interpolated value is treated as untrusted data. `simple-git` uses these for `git.cmd`.
- ddb5b6b: Add the `unsafe.recommended` option, enabling the checks that use broader catch-all rules (such as any configuration
  key ending in `.cmd` or `command` under `allowUnsafeCommandBinaries`). Defaults to `false`, and is implied by
  `strict: true`. It will default to `true` in the next major version.

  Each `Vulnerability` reported by `@simple-git/argv-parser` now carries a `level` of `default` for explicitly
  identified risks, or `recommended` for those caught by a catch-all rule. The `VulnerabilityLevel` type is exported.

## 2.0.1

### Patch Changes

- 68874c2: Add `VISUAL` environment variable to set of `allowUnsafeEditor` environment variables.

  Thanks to @oss-security-shopify for identifying the vulnerability.

## 2.0.0

### Major Changes

- 98864c6: Updates ahead of the v4 release for `simple-git`.

  - Adds support for TypeScript declaration maps
  - Exports the `isGitEnvKey` helper to detect whether an environment variable can be used to configure a `git` operation

  - Adds detection for `includeIf.<condition>.path`, thanks to @bhaswanthc, @NotAFlightRisk, @oss-security-shopify for identifying the vulnerability

### Patch Changes

- c427fba: Additional argument parser vulnerability checks:

  - Thanks to @bhaswanthc, @mrillicit, @avrlab233, @avrlab233 for identifying `include.path`, `filter.*.process`
  - Thanks to @tejas619 for identifying `url.*.insteadOf`

- 1bb14df: Vulnerability detection expanded to include `pager.*`, `uploadpack.packObjectsHook`, `difftool.*.cmd` and use of the `GIT_CONFIG_PARAMETERS` environment variable

  Thanks to @threalwinky and @nuc13us for identifying.

- dfeb116: Vulnerability detection expanded to cover configuration delivered through path-taking global options, where
  the dangerous value is a file on disk rather than a token `simple-git` can inspect:

  - `--exec-path` names the directory `git` loads built-in commands and remote helpers from, and is blocked
    under the new `allowUnsafeExec` category along with the `GIT_EXEC_PATH` environment variable (previously
    grouped under `allowUnsafeConfigPaths`)
  - `--git-dir`, `--work-tree` and `-C` cause `git` to read the configuration of the repository they name, and
    are blocked under `allowUnsafeConfigPaths`

  These options are only detected when supplied before the git sub-command and with a value - used as getters
  (`git.raw('rev-parse', '--git-dir')`) or as task options (`git.raw('commit', '-C', 'HEAD~1')`) they are
  unaffected.

- d762810: Add `allowUnsafeExec` detection to `rebase -x` and `rebase --exec`.

  Thanks to @gdegrange for the vulnerability report.

- d762810: Add `allowUnsafeCommandBinaries` detection to configuring `trailer.<token>.cmd` and `trailer.<token>.command`.

  Thanks to @sec-reex for the vulnerability report.

- Updated dependencies [98864c6]
  - @simple-git/args-pathspec@1.0.4

## 1.1.1

### Patch Changes

- c38a674: Add backward compatible API, resolves issue caused by using simple-git@3.35.2 with @simple-git/argv-parser@1.1.0

## 1.1.0

### Minor Changes

- 89a2294: Extend known exploitable configuration keys and per-task environment variables.

  Note - `ParsedVulnerabilities` from `argv-parser` is removed in favour of a readonly array of `Vulnerability` to match usage in `simple-git`, rolled into the new `vulnerabilityCheck` for simpler access to the identified issues.

  Thanks to @zebbern for identifying the need to block `core.fsmonitor`.
  Thanks to @kodareef5 for identifying the need to block `GIT_CONFIG_COUNT` environment variables and `--template` / `merge` related config.

### Patch Changes

- 675570a: Update devDependencies
- Updated dependencies [675570a]
  - @simple-git/args-pathspec@1.0.3

## 1.0.3

### Patch Changes

- 0cf9d8c: Improvements for mono-repo publishing pipeline
- Updated dependencies [0cf9d8c]
  - @simple-git/args-pathspec@1.0.2

## 1.0.2

### Patch Changes

- 0de400e: Update monorepo version handling during publish

## 1.0.1

### Patch Changes

- 3d8708b: Updating publish config
- Updated dependencies [3d8708b]
  - @simple-git/args-pathspec@1.0.1

## 1.0.0

### Major Changes

- 2e1f51c: Enhances scanning of arguments before passing on to the spawned `child_process`.

  Caters for `-c` flags prefixing the `git` task (used when setting global inline config) and suffixing with either `-c`, `--config` or `--config-env`. Detects `git config` operations that write to the configuration.

### Patch Changes

- Updated dependencies [2e1f51c]
  - @simple-git/args-pathspec@1.0.0
