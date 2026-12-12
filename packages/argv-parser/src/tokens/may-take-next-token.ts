import { getFlagSpecForTask } from './flag-specs';
import { expandToken } from './token-expander';

/**
 * Whether a literal option written after the sub-command may take the next token as its value. Options with
 * an `=` value, and short switches the sub-command's flag spec knows don't take a value, are the only ones
 * that can't, any other option may (for example `commit -m --` uses `--` as the message).
 */
export function mayTakeNextToken(token: string, task: string | null): boolean {
   if (!token.startsWith('-') || token === '--' || token.length < 2 || token.includes('=')) {
      return false;
   }

   if (token.startsWith('--')) {
      return true;
   }

   const spec = getFlagSpecForTask(task);
   const parsed = expandToken(token, spec);
   const last = parsed[parsed.length - 1];

   if (parsed.length === 1 && last.name === token && token.length > 2) {
      // a cluster with characters the flag spec doesn't know, git may read part of it as taking a value
      return true;
   }

   return [...token.slice(1)].some((char) => !spec.short.has(char)) || last.needsNext;
}
