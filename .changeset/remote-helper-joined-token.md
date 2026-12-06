---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`git.cmd` now checks for remote helper transports (`ext::...`, `fd::...`) where `git` may read a value as a
repository, and only there:

- Values that literal text joins into a transport are rejected, for example ``git.cmd`ls-remote ${host}:${path}` ``
  with `host = 'fd'` and `path = ':0'`. Each value was already checked on its own.
- Sub-commands that only work with the local repository (`commit`, `log`, `grep`, `show`, `add`, `tag` and others)
  now accept values containing `::`, so a commit message, grep pattern or file name such as `Parser::parse` no
  longer needs `git.raw()`. Sub-commands that can read a repository (`clone`, `fetch`, `push`, `remote`,
  `submodule`, `config`, ...), global options, and any sub-command not known to be local are still checked.

A remote helper written entirely in the template's literal text is still permitted.

Thanks to @0xE2E for reporting this.
