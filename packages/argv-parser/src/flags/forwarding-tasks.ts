import { suffixPaths } from '../args/suffix-paths';
import { parseGlobalFlags } from './parse-global-flags';

/**
 * Sub-commands that run `git fetch` with their remaining arguments appended without a `--`, so an
 * argument after `--` (or a `pathspec()` that is moved there) is read by `git fetch` as an option.
 * Each maps to the first positionals it applies to, or an empty set for every invocation of the task:
 *
 * - `git pull <remote> -- <args>` runs `git fetch <remote> <args>`
 * - `git remote update -- <args>` runs `git fetch ... <args>`
 * - `git subtree add` / `git subtree pull` run `git fetch <args>`, so the `<repository>` argument
 *   (and anything after it) is passed to `git fetch` positionally
 */
const FORWARD_FETCHES: Record<string, ReadonlySet<string>> = {
   pull: new Set(),
   remote: new Set(['update']),
   subtree: new Set(['add', 'pull']),
};

export function forwardsArgumentsToFetch(
   task: string | null | undefined,
   positionals: readonly string[]
): boolean {
   const firstPositionals = task ? FORWARD_FETCHES[task] : undefined;
   return (
      !!firstPositionals && (firstPositionals.size === 0 || firstPositionals.has(positionals[0]))
   );
}

/**
 * Whether the `git` command built from `tokens` forwards the arguments after `--` to `git fetch`,
 * where any that start with `-` are read as options.
 */
export function forwardsPathsAsOptions(...args: readonly unknown[]): boolean {
   const tokens = suffixPaths(args);
   const { taskIndex } = parseGlobalFlags(tokens);
   if (taskIndex >= tokens.length) {
      return false;
   }

   const task = String(tokens[taskIndex]).toLowerCase();
   const end = tokens.indexOf('--', taskIndex + 1);
   const firstPositional = tokens
      .slice(taskIndex + 1, end < 0 ? undefined : end)
      .find((token) => !token.startsWith('-'));

   return forwardsArgumentsToFetch(
      task,
      firstPositional === undefined ? [] : [String(firstPositional)]
   );
}
