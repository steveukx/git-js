---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`git bisect run <cmd>`, `git submodule foreach <cmd>` and `git submodule--helper foreach <cmd>` run the command named in
their arguments, so they now need `unsafe.allowUnsafeExec`, in `git.raw` and `git.cmd` alike.

`git bisect view <cmd>` and `git bisect visualize <cmd>` run a git command in place of `git log`, so need it as well.
