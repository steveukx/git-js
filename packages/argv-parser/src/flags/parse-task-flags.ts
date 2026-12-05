import { isPathSpec, toPaths } from '@simple-git/args-pathspec';

import { getFlagSpecForTask } from '../tokens/flag-specs';
import { expandToken } from '../tokens/token-expander';
import type { Flag } from './flags.helpers';
import { forwardsArgumentsToFetch } from './forwarding-tasks';

type TaskFlags = {
   flags: Flag[];
   positionals: string[];
   pathspecs: string[];
};

export function parseTaskFlags(
   tokens: readonly unknown[],
   task: string | null,
   flags: Flag[] = []
): TaskFlags {
   const spec = getFlagSpecForTask(task);
   const positionals: string[] = [];
   const pathspecs: string[] = [];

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
         break;
      }

      if (!raw.startsWith('-') || raw.length < 2) {
         positionals.push(raw);
         i++;
         continue;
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

      i = next;
   }

   // `git pull` / `git remote update` append these to the `git fetch` they run without a `--`, so
   // any that start with `-` are options as far as `git` is concerned and are analysed as such
   if (forwardsArgumentsToFetch(task, positionals)) {
      for (const path of pathspecs) {
         if (path.startsWith('-') && path.length > 1) {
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

   return { flags, positionals, pathspecs };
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
