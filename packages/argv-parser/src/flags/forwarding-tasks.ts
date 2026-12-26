import { suffixPaths } from '../args/suffix-paths';
import { parseGlobalFlags } from './parse-global-flags';

/**
 * Sub-commands that run another `git` command with their remaining arguments appended without a `--`, and the
 * command they run. An argument after `--` (or a `pathspec()` that is moved there) is read by that command as
 * an option:
 *
 * - `git pull <remote> -- <args>` runs `git fetch <remote> <args>`
 * - `git remote update -- <args>` runs `git fetch ... <args>`
 * - `git subtree add|pull -- <repository> <ref>` runs `git fetch <repository> <ref>`
 * - `git subtree push -- <repository> <ref>` runs `git push <repository> <commit>:refs/heads/<ref>`
 *
 * A sub-command word is matched at any position, not just as the first positional, as an earlier
 * argument may be the value of an option (`git subtree -P vendor add`, `git remote --verbose update`).
 */
const FORWARDING_TASKS = new Map([
   ['pull', 'fetch'],
   ['remote update', 'fetch'],
   ['subtree add', 'fetch'],
   ['subtree pull', 'fetch'],
   ['subtree push', 'push'],
]);

/** The `git` command that `task` forwards its arguments to, if any */
export function forwardsArgumentsTo(
   task: string | null | undefined,
   positionals: readonly string[]
): string | undefined {
   if (!task) {
      return;
   }

   return [task, ...positionals.map((word) => `${task} ${word}`)]
      .map((name) => FORWARDING_TASKS.get(name))
      .find(Boolean);
}

/**
 * The `git` command (for example `fetch`) that the arguments after `--` are forwarded to, where any that
 * start with `-` are read as options. `undefined` when they aren't forwarded.
 */
export function forwardsPathsTo(...args: readonly unknown[]): string | undefined {
   const tokens = suffixPaths(args);
   const { taskIndex } = parseGlobalFlags(tokens);
   if (taskIndex >= tokens.length) {
      return;
   }

   const task = tokens[taskIndex].toLowerCase();
   const end = tokens.indexOf('--', taskIndex + 1);
   const positionals = tokens
      .slice(taskIndex + 1, end < 0 ? undefined : end)
      .filter((token) => !token.startsWith('-'));

   return forwardsArgumentsTo(task, positionals);
}

/** Whether the arguments after `--` are forwarded to another `git` command, see `forwardsPathsTo` */
export function forwardsPathsAsOptions(...args: readonly unknown[]): boolean {
   return !!forwardsPathsTo(...args);
}
