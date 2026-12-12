import { isPathSpec, toPaths } from '@simple-git/args-pathspec';

/**
 * The argument list as `git` receives it: `pathspec()` values are moved after a `--` (one is added when
 * there isn't one already) and every later argument follows them in its original order.
 */
export function suffixPaths(tokens: readonly unknown[]): string[] {
   const prefix: string[] = [];
   let suffix: string[] | undefined;

   for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];

      if (isPathSpec(token)) {
         (suffix ??= []).push(...toPaths(token));
         continue;
      }

      if (token === '--') {
         (suffix ??= []).push(
            ...tokens
               .slice(i + 1)
               .flatMap((item) => (isPathSpec(item) ? toPaths(item) : String(item)))
         );
         break;
      }

      prefix.push(token as string);
   }

   return suffix ? [...prefix, '--', ...suffix.map(String)] : prefix;
}
