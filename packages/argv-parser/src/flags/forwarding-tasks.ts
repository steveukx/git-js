import { suffixPaths } from '../args/suffix-paths';
import { parseGlobalFlags } from './parse-global-flags';

/**
 * Sub-commands that run `git fetch` with their remaining arguments appended without a `--`, so an
 * argument after `--` (or a `pathspec()` that is moved there) is read by `git fetch` as an option.
 * Each maps to the sub-command words it applies to, or an empty set for every invocation of the task:
 *
 * - `git pull <remote> -- <args>` runs `git fetch <remote> <args>`
 * - `git remote update -- <args>` runs `git fetch ... <args>`
 * - `git subtree add` / `git subtree pull` run `git fetch <args>`, so the `<repository>` argument
 *   (and anything after it) is passed to `git fetch` positionally
 *
 * A sub-command word is matched at any position, not just as the first positional, as an earlier
 * argument may be the value of an option (`git subtree -P vendor add`, `git remote --verbose update`).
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
   const words = task ? FORWARD_FETCHES[task] : undefined;
   return !!words && (words.size === 0 || positionals.some((positional) => words.has(positional)));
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

   const task = tokens[taskIndex].toLowerCase();
   const end = tokens.indexOf('--', taskIndex + 1);
   const positionals = tokens
      .slice(taskIndex + 1, end < 0 ? undefined : end)
      .filter((token) => !token.startsWith('-'));

   return forwardsArgumentsToFetch(task, positionals);
}
