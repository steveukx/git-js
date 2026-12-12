import type { Vulnerability } from './vulnerability.types';

/**
 * `git for-each-repo` runs a git command in every repository listed in a configuration key, so is only
 * permitted with `allowUnsafeForEachRepo`. The command it runs is analysed as well, see `parseArgv`.
 *
 * Sub-command words that run a shell command named in the arguments:
 *
 * - `git bisect run <cmd>` runs the command on each commit tested
 * - `git submodule foreach <cmd>` runs the command in each submodule, as does `git submodule--helper foreach <cmd>`,
 *   the internal command it uses
 *
 * Words are matched at any position, as an earlier argument may be the value of an option.
 */
const EXEC_SUBCOMMANDS: Record<string, readonly string[]> = {
   bisect: ['run'],
   submodule: ['foreach'],
   'submodule--helper': ['foreach'],
};

/**
 * `git bisect view` (or `visualize`) shows the `git log` of the commits left to test, unless its first argument isn't
 * an option, when it runs the arguments as a git command, for example `git bisect view submodule foreach <cmd>`.
 */
const BISECT_VIEW = ['view', 'visualize'];

export function* detectVulnerableSubcommands(
   task: null | string,
   positionals: readonly string[],
   tokens: readonly string[]
): Generator<Vulnerability> {
   if (task === 'for-each-repo') {
      yield {
         category: 'allowUnsafeForEachRepo',
         level: 'default',
         message: `Use of for-each-repo is not permitted without enabling allowUnsafeForEachRepo`,
      };
   }

   for (const word of (task && EXEC_SUBCOMMANDS[task]) || []) {
      if (positionals.includes(word)) {
         yield {
            category: 'allowUnsafeExec',
            level: 'default',
            message: `Use of ${task} ${word} is not permitted without enabling allowUnsafeExec`,
         };
      }
   }

   const [word, command] = tokens;
   if (task === 'bisect' && BISECT_VIEW.includes(word) && command && !command.startsWith('-')) {
      yield {
         category: 'allowUnsafeExec',
         level: 'default',
         message: `Use of bisect ${word} with a command is not permitted without enabling allowUnsafeExec`,
      };
   }
}
