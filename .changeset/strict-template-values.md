---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`git.cmd` detects arrays that aren't after a literal `--` that ends the options, and empty values: an empty string, an
empty array or an array containing an empty string. The first time each is seen it emits a warning with the code
`SIMPLE_GIT_ARGUMENT_SMELL`. With `strict: true` they are rejected.

`parseTemplate` is exported from `@simple-git/argv-parser`, it returns the same `argv` as `templateArgv` with a list of
the `smells` found in the template.
