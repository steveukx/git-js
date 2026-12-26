---
'@simple-git/argv-parser': patch
'simple-git': patch
---

Arguments starting with `-` after a `--` that is written straight after an option are blocked unless
`unsafe.allowAmbiguousDoubleDash` is enabled, as the option may take the `--` as its value and `git` would then read
them as options. For example `git.raw('fetch', '-o', '--', value)`. Options known not to take a value, and options
with an `=` value, are not affected. The arguments are also checked as options, so they still need any other
settings they use.

`parseArgv` reports `smells`, patterns that are often a sign of untrusted data: clustered short options (`-qc`),
arguments starting with `-` after `--`, and more than one `--`. simple-git emits a warning with the code
`SIMPLE_GIT_ARGUMENT_SMELL` the first time each is seen. In `strict` mode clustered short options are blocked unless
`unsafe.allowClusteredOptions` is enabled.

`git.cmd` requires the configuration key to be written literally after a clustered `-c` on `clone`
(``git.cmd`clone -qc ${setting}` `` is rejected as ``git.cmd`clone -c ${setting}` `` already was).
