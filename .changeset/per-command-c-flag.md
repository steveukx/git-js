---
"@simple-git/argv-parser": minor
"simple-git": minor
---

`-c` is now parsed per sub-command. It takes a `key=value` configuration value in the global position and takes
a value for the sub-commands that define it that way (`clone`, `commit`, `switch` and `notes`). For every other
sub-command it is a plain switch, matching `git`: `grep -c` is `--count`, `log -c` / `diff -c` / `show -c`
select the combined diff format and `ls-files -c` is `--cached`.

The token after a switch `-c` keeps its own meaning, so an option that follows it is analysed by the unsafe
actions checks in the same way as anywhere else in the command. When that token reads as `key=value` it is
also still reported as an inline configuration write.
