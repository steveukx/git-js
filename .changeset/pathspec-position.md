---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`pathspec()` values are analysed where `git` receives them, after the `--`, rather than where they were written:

- `parseArgv` reads the options that follow a `pathspec()` as options, and an option written before a `pathspec()`
  as taking the `--` that is placed in front of it. `paths` lists what `git` reads as paths.
- `git.cmd` treats an option written before a `pathspec()` value as possibly taking the `--` that follows, as
  it already did when nothing came between them.
- The new `suffixPaths(tokens)` export returns the argument list as `git` receives it. simple-git uses it to move
  `pathspec()` values.
- Arguments that aren't strings, such as numbers, are converted to strings.
