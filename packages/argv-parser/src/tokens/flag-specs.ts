// ── Option tables ─────────────────────────────────────────────────────────────
//
// Each scope has:
//   short  – Map<char, consumesNext>  (known single-letter switches; true = takes next token)
//   long   – Set<stem>                (long switch stems, without --, that take the next token)
//
// Only switches listed here are "known". An unknown char anywhere in a combined
// cluster causes the entire cluster to be kept as one opaque token.

export interface FlagSpec {
   readonly short: ReadonlyMap<string, boolean>;
   readonly long: ReadonlySet<string>;
}

export const GLOBAL: FlagSpec = {
   short: new Map([
      ['C', true], //  -C <path>   change working directory
      ['P', false], // -P          no pager (alias for --no-pager)
      ['h', false], // -h          help
      ['p', false], // -p          paginate
      ['v', false], // -v          version
      ['c', true], //  -c <k=v>    set config key for this invocation
   ]),
   long: new Set([
      'attr-source',
      'config-env',
      'exec-path',
      'git-dir',
      'list-cmds',
      'namespace',
      'super-prefix',
      'work-tree',
   ]),
};

// After the sub-command, `-c` is a plain switch unless the sub-command defines it as taking a value
// (for example `clone -c <k=v>`, `commit -c <commit>`, `switch -c <branch>`). Elsewhere git reads it
// as a switch: `grep -c` is `--count`, `log -c` / `diff -c` / `show -c` select the combined diff
// format, `ls-files -c` is `--cached`. Reading it as value-taking there would hide the next token.
const COMMANDS: Record<string, FlagSpec> = {
   archive: {
      short: new Map([
         ['c', false], // no `-c` of its own, with `--remote` unknown options are sent to the remote
      ]),
      long: new Set(),
   },
   clone: {
      short: new Map([
         ['b', true], // -b <branch>
         ['c', true], // -c <k=v>        set config key in the new repository
         ['j', true], // -j <n>          parallel jobs
         ['l', false], // -l local
         ['n', false], // -n no-checkout
         ['o', true], // -o <name>       remote name
         ['q', false], // -q quiet
         ['s', false], // -s shared
         ['u', true], // -u <upload-pack>
      ]),
      long: new Set(['branch', 'config', 'jobs', 'origin', 'upload-pack', 'u', 'template']),
   },
   commit: {
      short: new Map([
         ['C', true], // -C <commit>  reuse message
         ['F', true], // -F <file>    read message from file
         ['c', true], // -c <commit>  reedit message
         ['m', true], // -m <msg>
         ['t', true], // -t <template>
      ]),
      long: new Set(['file', 'message', 'reedit-message', 'reuse-message', 'template']),
   },
   config: {
      short: new Map([
         ['e', false], // -e  open editor
         ['f', true], //  -f <file>
         ['l', false], // -l  list
      ]),
      long: new Set(['blob', 'comment', 'default', 'file', 'type', 'value']),
   },
   difftool: {
      short: new Map([
         ['d', false], // -d dir-diff
         ['g', false], // -g gui
         ['h', false], // -h help
         ['t', true], // -t <tool>
         ['x', true], // -x <command>
         ['y', false], // -y no-prompt
      ]),
      long: new Set(['extcmd', 'tool']),
   },
   'for-each-repo': {
      short: new Map(),
      long: new Set(['config']),
   },
   fetch: {
      short: new Map(),
      long: new Set(['upload-pack']),
   },
   grep: {
      short: new Map([
         ['c', false], // -c  count
      ]),
      long: new Set(),
   },
   init: {
      short: new Map(),
      long: new Set(['template']),
   },
   notes: {
      short: new Map([
         ['C', true], // -C <object>  reuse message
         ['F', true], // -F <file>    read message from file
         ['c', true], // -c <object>  reedit message
         ['m', true], // -m <msg>
      ]),
      long: new Set(['file', 'message', 'reedit-message', 'reuse-message']),
   },
   pull: {
      short: new Map(),
      long: new Set(['upload-pack']),
   },
   push: {
      short: new Map(),
      long: new Set(['exec', 'receive-pack']),
   },
   rebase: {
      short: new Map([
         ['X', true], // -X <option>   strategy option
         ['f', false], // -f force-rebase
         ['i', false], // -i interactive
         ['k', false], // -k keep-base
         ['m', false], // -m merge
         ['n', false], // -n no-stat
         ['q', false], // -q quiet
         ['r', false], // -r rebase-merges
         ['s', true], // -s <strategy>
         ['v', false], // -v verbose
         ['x', true], // -x <cmd>      exec
      ]),
      long: new Set(['exec', 'onto', 'strategy', 'strategy-option']),
   },
   'send-email': {
      short: new Map(),
      long: new Set(['cc-cmd', 'header-cmd', 'sendmail-cmd', 'to-cmd']),
   },
   switch: {
      short: new Map([
         ['C', true], // -C <branch>  force create
         ['c', true], // -c <branch>  create
      ]),
      long: new Set(['create', 'force-create', 'orphan']),
   },
};

const EMPTY: FlagSpec = { short: new Map(), long: new Set() };

export function getFlagSpecForTask(task?: string | null) {
   const spec = COMMANDS[task ?? ''] ?? EMPTY;

   return {
      short: new Map([['c', false], ...spec.short.entries()]),
      long: spec.long,
   };
}
