---
'simple-git': patch
---

`git.getRemotes(true)` returns the fetch and push url of remotes with a space in their url, these were empty strings.
