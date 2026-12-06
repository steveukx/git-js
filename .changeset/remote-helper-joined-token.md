---
'@simple-git/argv-parser': patch
'simple-git': patch
---

`git.cmd` now also rejects a remote helper transport (`ext::...`, `fd::...`) formed when literal text joins
interpolated values into one argument, for example ``git.cmd`ls-remote ${host}:${path}` `` with `host = 'fd'` and
`path = ':0'`. Each value was already checked on its own. A remote helper written entirely in the template's literal
text is still permitted.

Thanks to @0xE2E for reporting this.
