---
"@simple-git/argv-parser": minor
"simple-git": minor
---

The unsafe actions checks now cover more of the options and configuration that make `git` run another program,
each requiring `allowUnsafeExec`:

- the `--to-cmd`, `--cc-cmd`, `--header-cmd` and `--sendmail-cmd` options of `git send-email`
- the `-x` / `--extcmd` options of `git difftool`
- the `gc.recentObjectsHook` configuration key

Abbreviated forms of the `send-email` options (for example `--to-cm`) are covered in the same way, as `git send-email`
reads its options with Perl's `Getopt::Long` and so isn't covered by the abbreviated options protection. When the recommended checks are enabled
(`unsafe.recommended: true` or `strict: true`), configuration keys ending in `hook` are also caught by the
catch-all rules under `allowUnsafeCommandBinaries`, alongside keys ending in `.cmd` or `command`.
