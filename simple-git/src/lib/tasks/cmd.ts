import {
   GitTemplateError,
   isTemplateStringsArray,
   parseTemplate,
   type TemplateSmellType,
} from '@simple-git/argv-parser';

import type { StringTask } from '../types';
import { warnSmell } from '../utils/warn-smell';
import { configurationErrorTask, type EmptyTask, straightThroughStringTask } from './task';

const STRICT_ERRORS: Record<TemplateSmellType, string> = {
   'array-before-double-dash':
      'arrays can only be interpolated after a literal "--" in strict mode, list each argument in the template or use git.raw',
   'empty-value': `empty values can't be interpolated in strict mode`,
};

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
      const { argv, smells } = parseTemplate(strings, values);

      for (const smell of smells) {
         if (strict) {
            return configurationErrorTask(`git.cmd: ${STRICT_ERRORS[smell.type]}`);
         }
         warnSmell(smell.type, () => `git.cmd\`${smell.template}\``);
      }

      return straightThroughStringTask(argv, trimmed);
   } catch (err) {
      if (err instanceof GitTemplateError) {
         return configurationErrorTask(`git.cmd: ${err.message}`);
      }
      throw err;
   }
}
