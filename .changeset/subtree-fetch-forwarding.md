---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`git subtree add` and `git subtree pull` run `git fetch` with their `<repository>` argument, in the
same way as `git pull` and `git remote update`. Values after `--`, and `pathspec()` values, that start
with `-` are now rejected for these sub-commands, and when passed through trusted inputs such as
`git.raw()` they are analysed by the unsafe actions checks as the options `git fetch` would read them as.
