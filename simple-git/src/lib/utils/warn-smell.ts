import { type ArgvSmellType, lazyText, type TemplateSmellType } from '@simple-git/argv-parser';

import { createLogger } from '../git-logger';

const logger = createLogger('', 'smells');

type SmellType = ArgvSmellType | TemplateSmellType;

const READ_AS_OPTION =
   'This can be a sign of untrusted data being read by git as an option, check that it is intended.';

const SMELLS: Record<SmellType, { description: string; advice: string }> = {
   'clustered-short-option': {
      description: 'clustered short options',
      advice: READ_AS_OPTION,
   },
   'option-after-double-dash': {
      description: 'arguments starting with "-" after "--"',
      advice: READ_AS_OPTION,
   },
   'repeated-double-dash': {
      description: 'more than one "--"',
      advice: READ_AS_OPTION,
   },
   'array-before-double-dash': {
      description: 'an array before "--"',
      advice:
         'The number of arguments depends on its length, list each argument in the template. It is rejected in strict mode.',
   },
   'empty-value': {
      description: 'an empty value',
      advice:
         'This can change what the command does, check that a value is always supplied. It is rejected in strict mode.',
   },
};

/** Smells already warned about in this process, warnings are only emitted once per type. */
const warned = new Set<SmellType>();

/** `describe` is only called when there is a warning or a debug log to write. */
export function warnSmell(type: SmellType, describe: () => string) {
   const found = lazyText(describe);
   logger(`argument smell %s: %s`, type, found);
   if (warned.has(type)) {
      return;
   }

   warned.add(type);
   const { description, advice } = SMELLS[type];
   process.emitWarning(`simple-git: the arguments include ${description} (${found}). ${advice}`, {
      code: 'SIMPLE_GIT_ARGUMENT_SMELL',
   });
}
