---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`git for-each-repo` now needs the new `unsafe.allowUnsafeForEachRepo` option, as it runs a git command line in
every repository listed in a configuration key. The command it runs is checked in the same way as a command run
directly, so it may need other settings too, and `parseArgv` reports its configuration, vulnerabilities and smells
as part of the result.

The new `git.forEachRepo(key, args)` runs `git for-each-repo --config=<key> -- <args>`. `git.cmd` no longer accepts
interpolated values with `for-each-repo`, use `git.forEachRepo` to build the command from values.
