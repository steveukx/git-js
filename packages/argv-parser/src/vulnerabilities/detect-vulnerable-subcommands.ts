import type { Vulnerability } from './vulnerability.types';

/**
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

export function* detectVulnerableSubcommands(
   task: null | string,
   positionals: readonly string[]
): Generator<Vulnerability> {
   for (const word of (task && EXEC_SUBCOMMANDS[task]) || []) {
      if (positionals.includes(word)) {
         yield {
            category: 'allowUnsafeExec',
            level: 'default',
            message: `Use of ${task} ${word} is not permitted without enabling allowUnsafeExec`,
         };
      }
   }
}
