# Contributing

## Adding or changing a git command or an `unsafe` setting

When you add support for a `git` command, change how one behaves, or add or change an `unsafe` check, include the
commands it affects in the list in [`unsafe-reference.spec.ts`](./simple-git/test/unit/unsafe-reference.spec.ts).

Each row has the arguments passed to `git` and the `unsafe`, `allowConfig` and `allowEnvironment` settings needed to
run them in the default, recommended and strict modes. Leave the settings out when the command needs none.
