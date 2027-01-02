## Reading output in other character encodings

By default `simple-git` reads the output of `git` as `utf-8`. When your repository has content in another character
set, use the `encoding` option to name the encoding to use instead:

```typescript
import { simpleGit, type SimpleGit } from 'simple-git';

const git: SimpleGit = simpleGit({
   baseDir: '/some/path',
   encoding: 'iso-8859-2',
});

const diff = await git.diff();
```

Any encoding [supported by `TextDecoder`](https://nodejs.org/api/util.html#whatwg-supported-encodings) in your version
of node can be used, an unknown encoding throws a `GitPluginError` when creating the `simple-git` instance. Note that
`TextDecoder` treats `iso-8859-1` and `latin1` as names for `windows-1252`.

The encoding is used for the response of every task that returns a string or a parsed object, and for the messages of
errors thrown when a task fails. It is not used for:

- tasks that return a `Buffer`, such as `git.showBuffer` and `git.binaryCatFile`
- values sent to `git`, such as the arguments of a task or the content from the [input](./PLUGIN-INPUT.md) plugin
- the streams supplied to an `outputHandler`

Only the character set is converted, `simple-git` still needs the messages from `git` to be in English, see
[non-English locales](./NON_ENGLISH_LOCALE.md).

## Commit messages

File content is output by `git` exactly as it was stored, but commit messages and author names are converted to `utf-8`
by commands such as `git log` irrespective of the encoding used in the commit. To read both with the same `encoding`,
configure `git` to write its log output in that encoding as well:

```typescript
const git: SimpleGit = simpleGit({
   encoding: 'iso-8859-2',
   config: ['i18n.logOutputEncoding=ISO-8859-2'],
});
```

## Choosing an encoding for each command

Supply a function to convert the output yourself, either to choose an encoding based on the command or its content, or
to use a library that supports other encodings. The function is called with a `Buffer` and the array of arguments
passed to `git`, and returns a string. It can be called more than once for a task, as `stdout` and `stderr` are
converted separately, and is not called when there is no output to convert.

```typescript
const latin = new TextDecoder('iso-8859-2');

const git: SimpleGit = simpleGit({
   encoding(data, commands) {
      return commands.includes('diff') ? latin.decode(data) : data.toString('utf-8');
   },
});
```
