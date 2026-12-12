---
'@simple-git/argv-parser': patch
'simple-git': patch
---

With `strict: true`, `git.cmd` only accepts arrays after a literal `--` that ends the options, and rejects empty
values: an empty string, an empty array or an array containing an empty string. Default settings are unchanged.
`templateArgv` takes the same rules with a new `{ strict: true }` option.
