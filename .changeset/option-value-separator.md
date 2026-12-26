---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`git.cmd` treats more templates as possibly ending with an option that takes the literal `--` as its value, and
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
