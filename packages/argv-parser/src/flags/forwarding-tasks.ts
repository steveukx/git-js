import { suffixPaths } from '../args/suffix-paths';
import { parseGlobalFlags } from './parse-global-flags';

/**
 * Sub-commands that run another `git` command with their remaining arguments appended without a `--`, and the
 * command they run. An argument after `--` (or a `pathspec()` that is moved there) is read by that command as
 * an option:
 *
 * - `git pull <remote> -- <args>` runs `git fetch <remote> <args>`
 * - `git remote add -f -- <name> <url>` runs `git fetch <name>`, as does a later `git fetch --all` without `-f`
 * - `git remote rename -- <old> <new>` stores the name for a later `git fetch --all` to run `git fetch <new>`
 * - `git remote update -- <args>` runs `git fetch ... <args>`
 * - `git request-pull -- <start> <url>` runs `git ls-remote <url>`
 * - `git subtree add|pull -- <repository> <ref>` runs `git fetch <repository> <ref>`
 * - `git subtree push -- <repository> <ref>` runs `git push <repository> <commit>:refs/heads/<ref>`
 *
 * A sub-command word is matched at any position, not just as the first positional, as an earlier
 * argument may be the value of an option (`git subtree -P vendor add`, `git remote --verbose update`).
 */
const FORWARDING_TASKS = new Map([
   ['pull', 'fetch'],
   ['remote add', 'fetch'],
   ['remote rename', 'fetch'],
   ['remote update', 'fetch'],
   ['request-pull', 'ls-remote'],
   ['subtree add', 'fetch'],
   ['subtree pull', 'fetch'],
   ['subtree push', 'push'],
]);

/** The `task`, then the `task` with each of the words that may be its sub-command */
function* taskNames(task: string, positionals: readonly string[]) {
   yield task;
   for (const word of positionals) {
      yield `${task} ${word}`;
   }
}

/** The `git` command that `task` forwards its arguments to, if any */
export function forwardsArgumentsTo(
   task: string | null | undefined,
   positionals: readonly string[]
): string | undefined {
   if (!task) {
      return;
   }

   for (const name of taskNames(task, positionals)) {
      const forwardsTo = FORWARDING_TASKS.get(name);
      if (forwardsTo) {
         return forwardsTo;
      }
   }

   return;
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
