import { GitTemplateError, isTemplateStringsArray, templateArgv } from '@simple-git/argv-parser';

import type { StringTask } from '../types';
import { configurationErrorTask, type EmptyTask, straightThroughStringTask } from './task';

export function cmdTask(
   strings: unknown,
   values: readonly unknown[],
   trimmed = false,
   strict = false
): StringTask<string> | EmptyTask {
   if (!isTemplateStringsArray(strings)) {
      return configurationErrorTask(
         'git.cmd must be used as a tagged template literal, for example git.cmd`status`, use git.raw to supply an array of arguments'
      );
   }

   try {
      return straightThroughStringTask(templateArgv(strings, values, { strict }), trimmed);
   } catch (err) {
      if (err instanceof GitTemplateError) {
         return configurationErrorTask(`git.cmd: ${err.message}`);
      }
      throw err;
   }
}
