Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) before making changes.

When working on an `unsafe` setting or a security fix:

- add or update the affected commands in `simple-git/test/unit/unsafe-reference.spec.ts`
- add a test in `simple-git/test/integration/advisories` that runs real git, and check which error is thrown with
  `assertGitError`
- use `describe.each` and `it.each`, so each case can be run from an IDE
- when a test only applies to `git.cmd`, include `git.cmd` in its `describe` or `it` name, otherwise it is assumed to
  apply to `git.raw`
