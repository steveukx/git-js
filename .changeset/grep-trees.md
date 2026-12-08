---
'simple-git': minor
---

`grepQueryBuilder().tree(...)` searches a branch, tag or commit without checking it out. The trees are placed after
the search terms, and each match in the result has the `tree` it was found in, with the `<tree>:` prefix removed from
its `path`.
