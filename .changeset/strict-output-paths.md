---
"@simple-git/argv-parser": minor
"simple-git": minor
---

When the recommended checks are enabled (`unsafe.recommended: true` or `strict: true`), options that write their
output to a path named in the command require the new `unsafe.allowUnsafeOutputPath` option: `--output=<file>` on
`diff`-family commands, `format-patch` and `archive`, `format-patch -o` / `--output-directory` and `archive -o`.
With the default settings these options work as before, and calls that don't name an output path are unaffected.

`preventFlagBuilder` rules in `@simple-git/argv-parser` can now report at the `recommended` level.
