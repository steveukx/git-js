---
'simple-git': minor
---

Add the `encoding` option to configure the character encoding used to read the output of `git`, either the name of an
encoding supported by `TextDecoder` or a function that converts a `Buffer` to a string. Defaults to `utf-8`.

`git.log` and `git.stashList` now separate fields with ASCII control characters, so that they can be parsed in any
of these encodings.
