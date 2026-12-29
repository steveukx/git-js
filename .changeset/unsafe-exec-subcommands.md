---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`git bisect run <cmd>` and `git submodule foreach <cmd>` run the command named in their arguments, so they now
should trigger the `unsafe.allowUnsafeExec` setting for both `git.raw` and `git.cmd`.

`git bisect view <cmd>` and `git bisect visualize <cmd>` run a git command in place of `git log`, so need it as well.
