import { isPathSpec } from '@simple-git/args-pathspec';

import { parseGlobalFlags } from './parse-global-flags';

/** `git subtree` sub-commands that run `git fetch` with their `<repository>` argument. */
const SUBTREE_FETCHES = new Set(['add', 'pull']);

/**
 * Sub-commands that run `git fetch` with their remaining arguments appended without a `--`, so an
 * argument after `--` (or a `pathspec()` that is moved there) is read by `git fetch` as an option:
 *
 * - `git pull <remote> -- <args>` runs `git fetch <remote> <args>`
 * - `git remote update -- <args>` runs `git fetch ... <args>`
 * - `git subtree add` / `git subtree pull` run `git fetch <args>`, so the `<repository>` argument
 *   (and anything after it) is passed to `git fetch` positionally
 */
export function forwardsArgumentsToFetch(
   task: string | null | undefined,
   positionals: readonly string[]
): boolean {
   return (
      task === 'pull' ||
      (task === 'remote' && positionals[0] === 'update') ||
      (task === 'subtree' && SUBTREE_FETCHES.has(positionals[0]))
   );
}

/**
 * Whether the `git` command built from `tokens` forwards the arguments after `--` to `git fetch`,
 * where any that start with `-` are read as options.
 */
export function forwardsPathsAsOptions(...tokens: readonly unknown[]): boolean {
   const { taskIndex } = parseGlobalFlags(tokens);
   if (taskIndex >= tokens.length) {
      return false;
   }

   const task = String(tokens[taskIndex]).toLowerCase();
   const firstPositional = tokens
      .slice(taskIndex + 1)
      .find((token) => !isPathSpec(token) && !String(token).startsWith('-'));

   return forwardsArgumentsToFetch(
      task,
      firstPositional === undefined ? [] : [String(firstPositional)]
   );
}
