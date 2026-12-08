---
'simple-git': minor
---

`git.pull` now rejects with a `GitResponseError<MergeResult>` when the merge phase of the pull fails with conflicts,
giving the same conflict detail that `git.merge` provides.
