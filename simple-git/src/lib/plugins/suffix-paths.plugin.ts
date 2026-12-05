import { isPathSpec, toPaths } from '@simple-git/args-pathspec';
import { forwardsPathsAsOptions } from '@simple-git/argv-parser';

import { GitPluginError } from '../errors/git-plugin-error';
import type { SimpleGitPlugin } from './simple-git-plugin';

export function suffixPathsPlugin(): SimpleGitPlugin<'spawn.args'> {
   return {
      type: 'spawn.args',
      action(data) {
         const prefix: string[] = [];
         let suffix: undefined | string[];
         function append(args: string[]) {
            (suffix = suffix || []).push(...args);
         }

         for (let i = 0; i < data.length; i++) {
            const param = data[i];

            if (isPathSpec(param)) {
               append(toPaths(param));
               continue;
            }

            if (param === '--') {
               append(
                  data.slice(i + 1).flatMap((item) => (isPathSpec(item) && toPaths(item)) || item)
               );
               break;
            }

            prefix.push(param);
         }

         if (suffix && hasOptionLikePathSpec(data) && forwardsPathsAsOptions(...data)) {
            throw new GitPluginError(
               undefined,
               'unsafe',
               `pathspec values starting with "-" can't be used with "git ${prefix.find((arg) => !arg.startsWith('-'))}", it passes the arguments after "--" to "git fetch" where they would be read as options`
            );
         }

         return !suffix ? prefix : [...prefix, '--', ...suffix.map(String)];
      },
   };
}

function hasOptionLikePathSpec(data: readonly unknown[]) {
   return data.some(
      (item) => isPathSpec(item) && toPaths(item).some((path) => path.startsWith('-'))
   );
}
