import { isPathSpec, toPaths } from '@simple-git/args-pathspec';

import { forwardsArgumentsTo } from '../flags/forwarding-tasks';
import { GLOBAL } from '../tokens/flag-specs';
import { mayTakeNextToken } from '../tokens/may-take-next-token';
import { lazyText } from '../utils/lazy-text';
import { TemplateValue } from './template-values';

/**
 * Thrown by `templateArgv` when the template can't be safely converted to an argv.
 */
export class GitTemplateError extends Error {}

interface TokenPart {
   text: string;
   value?: unknown;
}

/** Whether the part is an interpolated value, which may be `undefined`, rather than literal text */
function isInterpolated(part: TokenPart) {
   return Object.hasOwn(part, 'value');
}

// biome-ignore lint/suspicious/noControlCharactersInRegex: matching control characters is the intent
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const TRANSPORT_HELPER = /^[a-z][a-z0-9+.-]*::/i;

/**
 * Sub-commands that only work with the local repository, git never reads their arguments as the
 * address of a repository so a value like `Parser::parse` (in a commit message, a grep pattern or a
 * file name) can't select a remote helper transport. Every other sub-command, and the global options
 * before the sub-command (where `-c remote.<name>.url=${value}` is written), are checked.
 */
const LOCAL_TASKS = new Set([
   'add',
   'am',
   'annotate',
   'apply',
   'bisect',
   'blame',
   'branch',
   'cat-file',
   'check-attr',
   'check-ignore',
   'checkout',
   'cherry',
   'cherry-pick',
   'clean',
   'commit',
   'commit-tree',
   'count-objects',
   'describe',
   'diff',
   'diff-files',
   'diff-index',
   'diff-tree',
   'difftool',
   'for-each-ref',
   'format-patch',
   'fsck',
   'gc',
   'grep',
   'hash-object',
   'init',
   'interpret-trailers',
   'log',
   'ls-files',
   'ls-tree',
   'merge',
   'merge-base',
   'mktree',
   'mv',
   'name-rev',
   'notes',
   'range-diff',
   'rebase',
   'reflog',
   'replace',
   'reset',
   'restore',
   'rev-list',
   'rev-parse',
   'revert',
   'rm',
   'shortlog',
   'show',
   'show-ref',
   'sparse-checkout',
   'stash',
   'status',
   'switch',
   'symbolic-ref',
   'tag',
   'update-index',
   'update-ref',
   'verify-commit',
   'verify-tag',
   'whatchanged',
   'worktree',
   'write-tree',
]);

/** Whether git may read an argument of `task` (or a global option when there is no task yet) as a repository. */
function mayNameRepository(task: string | undefined): boolean {
   return task === undefined || !LOCAL_TASKS.has(task);
}

function rejectTransport(text: string) {
   if (TRANSPORT_HELPER.test(text)) {
      fail(`interpolated value ${describe(text)} would select a git remote helper transport`);
   }
}

const CONFIG_FLAGS = new Set(['-c', '--config', '--config-env']);

/**
 * Whether `literal` takes the next argument as a `key=value` configuration setting: `-c` and `--config` (and
 * `--config-env`) as global options or on `clone`, or a cluster of short options ending in `c` on `clone`
 * (for example `clone -qc`).
 */
function isConfigFlag(literal: string | undefined, task: string | undefined) {
   return (
      literal !== undefined &&
      (CONFIG_FLAGS.has(literal) || (task === 'clone' && /^-[a-z]+c$/i.test(literal)))
   );
}

/** Global options that consume the next token as their value. */
const GLOBAL_VALUE_FLAGS = new Set([
   ...[...GLOBAL.short].filter(([, consumesNext]) => consumesNext).map(([char]) => `-${char}`),
   ...[...GLOBAL.long].map((stem) => `--${stem}`),
]);

/**
 * - `array-before-double-dash` an array interpolated anywhere other than after a literal `--` that ends the
 *   options, so the number of arguments there depends on the data
 * - `empty-value` an empty string, an empty array or an array containing an empty string
 */
export type TemplateSmellType = 'array-before-double-dash' | 'empty-value';

/** A pattern in the interpolated values that isn't necessarily wrong, but may not be what was intended. */
export interface TemplateSmell {
   type: TemplateSmellType;
   /** The template, with a placeholder for each of the values. Created when it is first read */
   readonly template: string;
}

export interface ParsedTemplate {
   argv: string[];
   /** One entry per type found */
   smells: TemplateSmell[];
}

function isEmptyValue(value: unknown) {
   return value === '' || (value instanceof TemplateValue && value.value === '');
}

function* smellTypes(parts: TokenPart[], afterDoubleDash: boolean): Generator<TemplateSmellType> {
   for (const part of parts) {
      if (!isInterpolated(part) || isPathSpec(part.value)) {
         continue;
      }

      const { value } = part;
      if (Array.isArray(value) && !afterDoubleDash) {
         yield 'array-before-double-dash';
      }
      if (Array.isArray(value) ? !value.length || value.some(isEmptyValue) : isEmptyValue(value)) {
         yield 'empty-value';
      }
   }
}

/** The text of the template on one line, without any of the values as they may be private (or very long) */
function describeTemplate(strings: TemplateStringsArray, values: readonly unknown[]) {
   const placeholder = (value: unknown) => {
      if (Array.isArray(value)) {
         return value.length ? '[…]' : '[]';
      }
      return isEmptyValue(value) ? `''` : '…';
   };

   return strings
      .map((text, i) => (i < values.length ? `${text}\${${placeholder(values[i])}}` : text))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
}

function fail(message: string): never {
   throw new GitTemplateError(message);
}

/**
 * Whether the supplied `strings` were created by the JavaScript runtime for a tagged template
 * literal, rather than (for example) an array read from untrusted data.
 */
export function isTemplateStringsArray(strings: unknown): strings is TemplateStringsArray {
   return (
      Array.isArray(strings) &&
      Array.isArray((strings as { raw?: unknown }).raw) &&
      Object.isFrozen(strings)
   );
}

function describe(value: unknown) {
   return JSON.stringify(String(value));
}

function* valuesToString(value: unknown | unknown[]) {
   for (const item of Array.isArray(value) ? value : [value]) {
      yield valueToString(item);
   }
}

/**
 * Converts a single interpolated value into the string that will be passed to `git`,
 * applying the validation that is common to all values.
 */
function valueToString(value: unknown): string {
   let text: string;

   if (value instanceof TemplateValue) {
      text = value.value;
      const problem = value.validate(text);
      if (problem) {
         fail(`interpolated value ${describe(text)} is rejected: ${problem}`);
      }
   } else if (typeof value === 'string') {
      text = value;
   } else if (typeof value === 'number' && Number.isFinite(value)) {
      text = String(value);
   } else {
      fail(
         `interpolated values must be strings, finite numbers or arrays of them, received ${typeof value}`
      );
   }

   if (CONTROL_CHARACTERS.test(text)) {
      fail(`interpolated value ${describe(text)} contains control characters`);
   }

   return text;
}

/**
 * Split the template into tokens, each token is the list of literal and interpolated parts that
 * are joined together without whitespace between them.
 */
function tokenise(strings: TemplateStringsArray, values: readonly unknown[]): TokenPart[][] {
   const tokens: TokenPart[][] = [];
   let current: TokenPart[] = [];

   const flush = () => {
      if (current.length) {
         tokens.push(current);
         current = [];
      }
   };

   strings.forEach((literal, index) => {
      for (const piece of literal.split(/(\s+)/)) {
         if (/^\s+$/.test(piece)) {
            flush();
         } else if (piece) {
            current.push({ text: piece });
         }
      }

      if (index < values.length) {
         current.push({ text: '', value: values[index] });
      }
   });

   flush();
   return tokens;
}

/**
 * Build the argv for a tagged template literal. The literal text is trusted and split on
 * whitespace, every interpolated value is treated as untrusted data:
 *
 * - each value becomes exactly one argument (arrays become one argument per item)
 * - the git sub-command must be written literally
 * - a value can't start an argument with `-` unless it follows a literal `--` or is a pathspec
 * - configuration keys must be written literally (`-c key=${value}`, not `-c ${setting}`)
 * - values selecting a remote helper transport (`ext::...`), alone or joined by literal text, are
 *   rejected wherever git may read them as a repository (any sub-command other than `LOCAL_TASKS`)
 *
 * Throws a `GitTemplateError` when any rule is broken. Pathspec values are returned as-is so
 * the caller can move them after `--`.
 */
export function templateArgv(strings: TemplateStringsArray, values: readonly unknown[]): string[] {
   return parseTemplate(strings, values).argv;
}

/** Build the argv in the same way as `templateArgv`, and report any smells in the interpolated values */
export function parseTemplate(
   strings: TemplateStringsArray,
   values: readonly unknown[]
): ParsedTemplate {
   if (!isTemplateStringsArray(strings)) {
      fail(`must be used as a tagged template literal`);
   }

   const argv: string[] = [];
   const smells = new Set<TemplateSmellType>();
   let task: string | undefined;
   let afterDoubleDash = false;
   let previousLiteral: string | undefined;

   /** the previous literal option may take this token as its value */
   let pendingOptionValue = false;

   /** a literal `--` was (or may have been) read by git as the value of an option */
   let doubleDashIsOptionValue = false;

   /** literal arguments after the sub-command, used to detect sub-commands such as `remote update` */
   const taskPositionals: string[] = [];
   const forwardsTo = () => forwardsArgumentsTo(task, taskPositionals);

   for (const parts of tokenise(strings, values)) {
      const literalOnly = parts.every((part) => !isInterpolated(part));

      if (literalOnly) {
         const token = parts.map((part) => part.text).join('');
         argv.push(token);
         previousLiteral = token;
         if (task !== undefined && !afterDoubleDash) {
            if (token === '--') {
               if (pendingOptionValue) {
                  doubleDashIsOptionValue = true;
               } else {
                  afterDoubleDash = true;
               }
               pendingOptionValue = false;
            } else {
               // an option is checked even when it may be the value of the one before it, and every
               // other argument is kept as a possible sub-command word even when it may be a value
               pendingOptionValue = mayTakeNextToken(token, task);
               if (!token.startsWith('-')) {
                  taskPositionals.push(token);
               }
            }
         }
         if (
            task === undefined &&
            !token.startsWith('-') &&
            !GLOBAL_VALUE_FLAGS.has(argv.at(-2) ?? '')
         ) {
            task = token;
         }
         continue;
      }

      // the arguments are a git command line run in every repository, use `git.forEachRepo` to build one
      if (task === 'for-each-repo') {
         fail(
            `interpolated values can't be used with "git for-each-repo", write the command literally`
         );
      }

      for (const type of smellTypes(parts, afterDoubleDash)) {
         smells.add(type);
      }

      const startsWithLiteral = !isInterpolated(parts[0]);
      const followsConfigFlag = isConfigFlag(previousLiteral, task);

      if (followsConfigFlag && !startsWithLiteral) {
         fail(
            `configuration keys must be written literally, use "-c some.key=\${value}" rather than "-c \${value}"`
         );
      }

      const isOptionValue =
         startsWithLiteral &&
         (parts[0].text.startsWith('-') ||
            (previousLiteral !== undefined && GLOBAL_VALUE_FLAGS.has(previousLiteral)));

      if (task === undefined && !isOptionValue) {
         fail(
            `the git sub-command must be written literally, interpolated values before it can only be used as option values, for example "-c user.name=\${name}"`
         );
      }

      // an empty array adds no argument, so it changes nothing about the arguments around it
      if (parts.length === 1 && Array.isArray(parts[0].value) && !parts[0].value.length) {
         continue;
      }

      // a pathspec() is moved after the `--`, so a pending option takes whatever follows it instead
      if (parts.length > 1 || !isPathSpec(parts[0].value)) {
         pendingOptionValue = false;
      }

      // a standalone value: `${value}`
      if (parts.length === 1) {
         const { value } = parts[0];
         const forwardsTask = forwardsTo();

         if (isPathSpec(value)) {
            if (
               (forwardsTask || doubleDashIsOptionValue) &&
               toPaths(value).some((path) => String(path).startsWith('-'))
            ) {
               fail(
                  forwardsTask
                     ? `pathspec value ${describe(value)} would be read as an option, "git ${task}" passes the arguments after "--" to "git ${forwardsTask}"`
                     : `pathspec value ${describe(value)} would be read as an option, an earlier "--" is the value of an option rather than the end of the options`
               );
            }
            if (mayNameRepository(task)) {
               toPaths(value).forEach(rejectTransport);
            }

            argv.push(value);
         } else {
            for (const text of valuesToString(value)) {
               if (mayNameRepository(task)) {
                  rejectTransport(text);
               }

               if (text.startsWith('-')) {
                  if (!afterDoubleDash) {
                     fail(
                        doubleDashIsOptionValue
                           ? `interpolated value ${describe(text)} would be read as an option, the earlier "--" is the value of an option rather than the end of the options, write "--" after a non-option argument or use "--option=\${value}"`
                           : `interpolated value ${describe(text)} would be read as an option, values that may start with "-" must follow "--" or be wrapped with pathspec()`
                     );
                  }
                  if (forwardsTask) {
                     fail(
                        `interpolated value ${describe(text)} would be read as an option, "git ${task}" passes the arguments after "--" to "git ${forwardsTask}"`
                     );
                  }
               }

               argv.push(text);
            }
         }

         previousLiteral = undefined;
         continue;
      }

      // a value joined to literal text: `--message=${value}`, `origin/${branch}`, `${a}..${b}`
      let token = '';
      let firstValueAt = -1;
      for (const part of parts) {
         if (isInterpolated(part)) {
            if (Array.isArray(part.value) || isPathSpec(part.value)) {
               fail(`arrays and pathspecs must be interpolated as a standalone argument`);
            }
            if (firstValueAt < 0) {
               firstValueAt = token.length;
            }
            const text = valueToString(part.value);
            if (mayNameRepository(task)) {
               rejectTransport(text);
            }
            token += text;
         } else {
            token += part.text;
         }
      }

      if (firstValueAt === 0 && token.startsWith('-') && (!afterDoubleDash || forwardsTo())) {
         fail(`interpolated value ${describe(token)} would be read as an option`);
      }

      if (firstValueAt > 0 && token.startsWith('-') && !afterDoubleDash) {
         const assignment = token.indexOf('=');
         if (assignment < 0 || assignment >= firstValueAt) {
            fail(
               `interpolated values in options must follow "=", for example "--message=\${value}"`
            );
         }
      }

      if (isConfigFlag(previousLiteral, task)) {
         const assignment = token.indexOf('=');
         if (assignment < 0 || assignment >= firstValueAt) {
            fail(
               `configuration keys must be written literally, use "-c some.key=\${value}" rather than "-c \${value}"`
            );
         }
      }

      // each value is checked on its own above, but literal text between values can still join them
      // into a remote helper transport (`${host}:${path}` with "fd" and ":0" is "fd::0"), a helper
      // written entirely in the literal text is the application's own choice
      const transport = mayNameRepository(task) ? TRANSPORT_HELPER.exec(token)?.[0] : undefined;
      if (transport && firstValueAt < transport.length) {
         fail(
            `interpolated value in ${describe(token)} would select a git remote helper transport`
         );
      }

      const configPrefix = /^(?:--config(?:-env)?=|-c(?=.))/.exec(token)?.[0];
      if (configPrefix && !afterDoubleDash) {
         const assignment = token.indexOf('=', configPrefix.length);
         if (assignment < 0 || assignment >= firstValueAt) {
            fail(`configuration keys must be written literally, use "--config=some.key=\${value}"`);
         }
      }

      argv.push(token);
      previousLiteral = undefined;
   }

   if (task === undefined) {
      fail(`no git sub-command supplied`);
   }

   const template = lazyText(() => describeTemplate(strings, values));

   return {
      argv,
      smells: [...smells].map((type) => ({
         type,
         get template() {
            return String(template);
         },
      })),
   };
}
