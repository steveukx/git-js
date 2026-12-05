---
"simple-git": minor
---

Create new interface `git.emptyTreeCommit` to obtain the hash of the empty tree for the repo, the state prior to the
first commit. Useful as the base when diffing the first commit, for example with `git.diffSummary`.
