import { isPathSpec, toPaths } from '@simple-git/args-pathspec';
import { forwardsPathsTo, parseArgv, suffixPaths } from '@simple-git/argv-parser';

import { GitPluginError } from '../errors/git-plugin-error';
import type { SimpleGitPlugin } from './simple-git-plugin';

export function suffixPathsPlugin(): SimpleGitPlugin<'spawn.args'> {
   return {
      type: 'spawn.args',
      action(data) {
         const forwardsTo = hasOptionLikePathSpec(data) && forwardsPathsTo(...data);
         if (forwardsTo) {
            const { task } = parseArgv(...data);
            throw new GitPluginError(
               undefined,
               'unsafe',
               `pathspec values starting with "-" can't be used with "git ${task}", it passes the arguments after "--" to "git ${forwardsTo}" where they would be read as options`
            );
         }

         return suffixPaths(data);
      },
   };
}

function hasOptionLikePathSpec(data: readonly unknown[]) {
   return data.some(
      (item) => isPathSpec(item) && toPaths(item).some((path) => String(path).startsWith('-'))
   );
}
