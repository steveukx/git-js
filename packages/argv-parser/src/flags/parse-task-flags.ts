import { isPathSpec, toPaths } from '@simple-git/args-pathspec';

import type { ArgvSmell, ArgvSmellType } from '../args/parse-argv.types';
import { getFlagSpecForTask } from '../tokens/flag-specs';
import { mayTakeNextToken } from '../tokens/may-take-next-token';
import { expandToken } from '../tokens/token-expander';
import type { Flag } from './flags.helpers';
import { forwardsArgumentsToFetch } from './forwarding-tasks';

/**
 * A `--` written straight after an option that may take it as its value, so `git` may read the
 * arguments after it as options.
 */
export interface AmbiguousDoubleDash {
   option: string;
   tokens: string[];
}

type TaskFlags = {
   flags: Flag[];
   positionals: string[];
   pathspecs: string[];
   smells: ArgvSmell[];
   ambiguousDoubleDash?: AmbiguousDoubleDash;
};

/** Two or more letters after a single `-`, for example `-qc` (and not `-n5` or `-U3`) */
const CLUSTERED_SHORT_OPTION = /^-[a-z]{2}/i;

export function parseTaskFlags(
   tokens: readonly unknown[],
   task: string | null,
   flags: Flag[] = []
): TaskFlags {
   const spec = getFlagSpecForTask(task);
   const positionals: string[] = [];
   const pathspecs: string[] = [];
   const smells = new Map<ArgvSmellType, string[]>();
   const smell = (type: ArgvSmellType, token: string) =>
      smells.set(type, [...(smells.get(type) ?? []), token]);

   /** the option before the current token may take it as its value */
   let optionBefore: string | undefined;
   let ambiguousDoubleDash: AmbiguousDoubleDash | undefined;

   let i = 0;
   while (i < tokens.length) {
      const current = tokens[i];

      if (isPathSpec(current)) {
         pathspecs.push(...toPaths(current as string));
         i++;
         continue;
      }

      const raw = String(current);

      if (raw === '--') {
         for (let j = i + 1; j < tokens.length; j++) {
            const t = tokens[j];
            isPathSpec(t) ? pathspecs.push(...toPaths(t as string)) : pathspecs.push(String(t));
         }
         for (const path of pathspecs) {
            if (path === '--') {
               smell('repeated-double-dash', path);
            } else if (isOptionLike(path)) {
               smell('option-after-double-dash', path);
            }
         }
         if (optionBefore !== undefined) {
            const options = pathspecs.filter(isOptionLike);
            if (options.length) {
               ambiguousDoubleDash = { option: optionBefore, tokens: options };
            }
         }
         break;
      }

      if (!raw.startsWith('-') || raw.length < 2) {
         positionals.push(raw);
         optionBefore = undefined;
         i++;
         continue;
      }

      if (CLUSTERED_SHORT_OPTION.test(raw)) {
         smell('clustered-short-option', raw);
      }

      const parsed = expandToken(raw, spec);
      let next = i + 1;

      for (const token of parsed) {
         const flag: Flag = {
            name: token.name,
            value: token.value,
            absorbedNext: false,
            isGlobal: false,
         };
         if (
            token.needsNext &&
            flag.value === undefined &&
            next < tokens.length &&
            !isPathSpec(tokens[next])
         ) {
            flag.value = String(tokens[next]);
            flag.absorbedNext = true;
            next++;
         } else if (isConfigShadow(token, flag, tokens[next])) {
            flag.value = String(tokens[next]);
         }
         flags.push(flag);
      }

      optionBefore = next === i + 1 && mayTakeNextToken(raw, task) ? raw : undefined;
      i = next;
   }

   // `git pull` / `git remote update` append these to the `git fetch` they run without a `--`, and
   // a `--` that may be an option's value may not end the options, so any that start with `-` are
   // (or may be) options as far as `git` is concerned and are analysed as such
   if (ambiguousDoubleDash || forwardsArgumentsToFetch(task, positionals)) {
      for (const path of pathspecs) {
         if (isOptionLike(path)) {
            for (const token of expandToken(path, spec)) {
               flags.push({
                  name: token.name,
                  value: token.value,
                  absorbedNext: false,
                  isGlobal: false,
               });
            }
         }
      }
   }

   return {
      flags,
      positionals,
      pathspecs,
      smells: [...smells].map(([type, tokens]) => ({ type, tokens })),
      ambiguousDoubleDash,
   };
}

function isOptionLike(token: string) {
   return token.startsWith('-') && token.length > 1 && token !== '--';
}

/**
 * Whether `token` is a `-c` switch (one that doesn't take a value for this sub-command) followed by a
 * `key=value` token. The next token isn't absorbed, so it stays where git puts it (a positional or another
 * option), but it is also recorded as the value of the `-c` flag so it is reported as an inline config write
 * and configuration checks still see it.
 */
function isConfigShadow(
   token: { name: string; needsNext: boolean },
   flag: Flag,
   next: unknown
): boolean {
   return (
      token.name === '-c' &&
      !token.needsNext &&
      flag.value === undefined &&
      typeof next === 'string' &&
      !next.startsWith('-') &&
      next.includes('=')
   );
}
