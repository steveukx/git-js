import type { TagResult } from '../../typings';
import { parseTagList } from '../responses/TagList';
import type { StringTask } from '../types';

/**
 * Task used by `git.tags`
 */
export function tagListTask(customArgs: string[] = []): StringTask<TagResult> {
   const hasCustomSort = customArgs.some((option) => /^--sort=/.test(option));

   return {
      format: 'utf-8',
      commands: ['tag', '-l', ...customArgs],
      parser(text: string) {
         return parseTagList(text, hasCustomSort);
      },
   };
}

/**
 * Task used by `git.addTag`
 */
export function addTagTask(name: string, commit?: string): StringTask<{ name: string }> {
   return {
      format: 'utf-8',
      commands: commit === undefined ? ['tag', name] : ['tag', '--', name, commit],
      parser() {
         return { name };
      },
   };
}

/**
 * Task used by `git.addTag`
 */
export function addAnnotatedTagTask(
   name: string,
   tagMessage: string
): StringTask<{ name: string }> {
   return {
      format: 'utf-8',
      commands: ['tag', '-a', '-m', tagMessage, name],
      parser() {
         return { name };
      },
   };
}
