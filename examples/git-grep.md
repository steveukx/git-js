## Git Grep

The official documentation for [git grep](https://git-scm.com/docs/git-grep) gives the full set of options that can be passed to the `simple-git` `git.grep` method as [options](https://github.com/steveukx/git-js/blob/main/readme.md#how-to-specify-options) (note that `-h` to hide the file name is disallowed).

The simplest version is to search with a single search token:

```typescript
import { simpleGit } from 'simple-git';

console.log(await simpleGit().grep('search-term'));
```

To search with multiple terms, use the `grepQueryBuilder` helper to construct the remaining arguments:

```typescript
import { simpleGit, grepQueryBuilder } from 'simple-git';

// logs all files that contain `aaa` AND either `bbb` or `ccc`
console.log(
    await simpleGit().grep(grepQueryBuilder('aaa').and('bbb', 'ccc'))
);
```

The builder interface is purely there to simplify the many `-e` flags needed to instruct `git` to treat an argument as a search term - the code above translates to:

```typescript
console.log(Array.from(grepQueryBuilder('aaa').and('bbb', 'ccc')))
    // [ '-e', 'aaa', '--and', '(', '-e', 'bbb', '-e', 'ccc', ')' ]
```

To build your own query instead of using the `grepQueryBuilder`, use the array form of [options](https://github.com/steveukx/git-js/blob/main/readme.md#how-to-specify-options):

```typescript
import { simpleGit } from 'simple-git';

console.log(await simpleGit().grep('search-term', ['-e', 'another search term']));
```

To limit the search to a set of paths, wrap them with `pathspec` - they are always placed after all other arguments:

```typescript
import { simpleGit, grepQueryBuilder, pathspec } from 'simple-git';

// git grep -e components -e utils -- '*.tsx'
console.log(
    await simpleGit().grep(grepQueryBuilder('components', 'utils'), [pathspec('*.tsx')])
);
```

To search a branch, tag or commit without checking it out, add it to the query with `tree` (the name used for these
arguments in the [git grep](https://git-scm.com/docs/git-grep) documentation). The trees are always placed after the
search terms. Each match then includes the `tree` it was found in, and its `path` is relative to that tree:

```typescript
import { simpleGit, grepQueryBuilder, pathspec } from 'simple-git';

// git grep -e components -e utils origin/main -- '*.tsx'
const result = await simpleGit().grep(
    grepQueryBuilder('components', 'utils').tree('origin/main'),
    [pathspec('*.tsx')]
);

// { line: 1, path: 'src/app.tsx', preview: '...', tree: 'origin/main' }
console.log(result.results['src/app.tsx']);
```

`git.grep` will include previews around the matched term in the resulting data, to disable this use options such as `-l` to only show the file name or `-c` to show the number of instances of a match in the file rather than the text that was matched.

