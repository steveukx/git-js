---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`git remote add` passes the name of the remote to `git fetch`, so a name that starts with `-` is now checked as an
option of `git fetch`: `git.raw` needs the matching `unsafe` setting (`unsafe.allowUnsafePack` for `--upload-pack`), and
`git.cmd` rejects it, for example ``git.cmd`remote add -f -m main -- ${name} ${url}` ``.
