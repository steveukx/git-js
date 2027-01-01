---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`git request-pull` passes its url to `git ls-remote`, so a url that starts with `-` is now checked as an option of
`git ls-remote`: `git.raw` needs the matching `unsafe` setting (`unsafe.allowUnsafePack` for `--upload-pack`), and
`git.cmd` rejects it, for example ``git.cmd`request-pull -- v1.0 ${url}` ``.
